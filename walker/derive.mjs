#!/usr/bin/env node
// Derive the walker's checks from a UJG model, a platform adapter and an app config (host only: it reads
// the model through spec-ujg). The walk (walk.spec.ts, in the container) reads only the output file.
//   node walker/derive.mjs [--app walker/apps/<app>.json (default: the only one there)] [--adapter walker/web-adapter.json]
//                          [--predictions walker/predictions.json] [--out walker/checks.json]
//
// Generic: nothing here names the modeled app. The checks are the plan's laws:
//   K1  ED Operability runner rules: each step is checked; before an ActivationStep the user is at a
//       matching object; the transition is taken (destination ObservationBinding); each activation
//       gesture of the adapter is performed once.
//   K2  Graph CompositeState independence: a materialization aimed at one child Journey must not make a
//       sibling child Journey take a transition (attributed through instance keys).
//   K3  ED Operability runner rule 8: after a transition into an exit of an invoked Journey, the user must be
//       at the resumed source State occurrence (focus inside its Surface instance); after an
//       OutgoingTransition the same check is UX only.
//   K4  ED ShortcutStep "acts on that object without the user reaching it first": a materialization that
//       starts with a ShortcutStep must work from every focus stop inside its source State's Surface (first
//       instance), starting with the initial focus, capped at app.k4Cap stops.
// Coverage (plan2.md, coverage rule): every materialization once; every two-step path that stays on the same page
// (the first step performed once from the initial focus, whatever its own result); every focus stop of a
// shortcut's source (K4).
// Missing details are never filled in: an unsupported move kind, role, feature or hint stops derivation.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, relative, resolve } from 'node:path'
import { loadModel, REPO, defaultApp, specVersion } from './load.mjs'

const arg = (name, dflt) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : dflt }
const paths = {
	app: resolve(REPO, arg('app', defaultApp())),
	adapter: resolve(REPO, arg('adapter', 'walker/web-adapter.json')),
	predictions: resolve(REPO, arg('predictions', 'walker/predictions.json')),
	out: resolve(REPO, arg('out', 'walker/checks.json')),
}
const read = f => JSON.parse(readFileSync(f, 'utf8'))
const app = read(paths.app), adapter = read(paths.adapter), predictions = read(paths.predictions)
const M = await loadModel(join(REPO, app.model))
const S = M.short
const full = x => typeof x === 'string' && x.startsWith('#') ? M.base + x : x
const expand = x => { const m = /^(\w+):(.*)$/.exec(x); return m && M.prefixes.has(m[1]) ? M.prefixes.get(m[1]) + m[2] : full(x) }
const problems = []
const need = (ok, msg) => { if (!ok) problems.push(msg); return !!ok }
const HINT_NS = adapter.shortcut.hintNamespace

// ---- Graph ---------------------------------------------------------------------------------------
const owner = { state: new Map(), entry: new Map(), exit: new Map(), local: new Map() }
for (const j of M.ofType('Journey')) {
	for (const s of j.states ?? []) owner.state.set(s, j.id)
	for (const e of j.entries ?? []) owner.entry.set(e, j.id)
	for (const x of j.exits ?? []) owner.exit.set(x, j.id)
	for (const t of j.transitions ?? []) owner.local.set(t, j.id)
}
const listedBy = new Map()
for (const s of M.ofType('State')) for (const t of s.entryTransitions ?? []) listedBy.set(t, [...(listedBy.get(t) ?? []), s.id])
const memberOf = new Map()
for (const c of M.ofType('StateCollection')) for (const t of c.memberTransitions ?? []) memberOf.set(t, c)
const parentOf = new Map()
for (const c of M.ofType('CompositeState')) for (const j of c.subjourneys ?? []) parentOf.set(j, c.id)

const isEntryT = t => M.is(t, 'OutgoingTransition') || M.is(t, 'InvokingTransition')
const sourceStatesOf = t => isEntryT(t) ? (listedBy.get(t) ?? []) : memberOf.has(t) ? [memberOf.get(t).memberState] : [M.get(t).from]
const journeyOf = t => owner.state.get(sourceStatesOf(t)[0]) ?? owner.local.get(t)
const siblingsOf = j => parentOf.has(j) ? M.get(parentOf.get(j)).subjourneys.filter(x => x !== j) : []
const entryStatesOf = t => {
	const n = M.get(t)
	const entries = n.toEntry ? [n.toEntry]
		: (M.get(n.entrySelector)?.candidateJourneys ?? []).flatMap(j => M.get(j).defaultEntry ? [M.get(j).defaultEntry] : M.get(j).entries)
	return entries.map(e => M.get(e).state)
}

// ---- Surface, Observability, L10n --------------------------------------------------------------------
const EV = Object.fromEntries(Object.entries(app.events).map(([k, v]) => [k, full(v)]))
const surfaceOf = node => M.ofType('Surface').find(s => s.graphNode === node)?.id
const bindingsOf = (surface, event) => M.ofType('ObservationBinding').filter(b => b.observeSurface === surface && b.observationEvent === event)

function message(meta) {
	const msg = M.ofType('Message').find(m => m.messageMeta === meta && m.locale === full(app.locale))
	need(msg, `MessageMeta ${S(meta)} has no Message for ${app.locale}`)
	return { meta: S(meta), template: msg?.messageValue ?? '', args: M.get(meta)?.argumentNames ?? [] }
}

const locators = {}
function locator(id) {
	if (locators[S(id)]) return locators[S(id)]
	const n = M.get(id)
	let L
	if (M.is(id, 'CustomLocator')) {
		const x = n.extensions?.[HINT_NS]
		need(x?.css, `CustomLocator ${S(id)} has no ${HINT_NS} css detail this adapter can use`)
		L = { iri: S(id), custom: { css: x?.css } }
	} else {
		need(M.is(id, 'AccessibleLocator'), `${S(id)} is not a locator`)
		L = { iri: S(id) }
		if (n.role) L.role = n.role
		if (n.accessibleName) L.name = message(n.accessibleName)
		if (n.accessibleFeatures) L.features = n.accessibleFeatures.map(f => {
			const fn = M.get(f)
			need(adapter.features[fn.accessibleFeatureName], `AccessibleFeature ${fn.accessibleFeatureName} on ${S(id)} is not supported by the adapter`)
			return { name: fn.accessibleFeatureName, value: String(fn.accessibleFeatureValue) }
		})
		if (n.contextLocators) L.context = n.contextLocators.map(locator)
		need(L.role, `AccessibleLocator ${S(id)} has no role; this adapter locates objects by role`)
	}
	return (locators[S(id)] = L)
}

const probes = {}
function probe(bindingId) {
	if (probes[S(bindingId)]) return S(bindingId)
	const b = M.get(bindingId)
	const locs = b.locators.map(locator)
	const P = { binding: S(b.id), surface: S(b.observeSurface), node: S(M.get(b.observeSurface).graphNode), event: S(b.observationEvent), locator: locs.length === 1 ? locs[0] : { and: locs } }
	if (b.expectedMatchCount !== undefined) P.expectedMatchCount = Number(b.expectedMatchCount)
	if (b.surfaceInstanceResolver) {
		const f = M.get(M.get(b.surfaceInstanceResolver).instanceKeyFeature)
		const argName = /^\$\{(\w+)\}$/.exec(String(f?.accessibleFeatureValue ?? ''))?.[1]
		need(f?.accessibleFeatureName === 'name' && argName, `resolver of ${S(b.id)}: this adapter reads a key only from a 'name' feature whose value is \${arg}`)
		const named = locs.find(l => l.name?.args.includes(argName))
		need(named, `resolver of ${S(b.id)}: no locator's accessible name has the argument ${argName}`)
		P.key = { arg: argName, locator: named?.iri }
	}
	probes[P.binding] = P
	return P.binding
}
const firstBinding = (node, event) => { const s = surfaceOf(node); const b = s && bindingsOf(s, event)[0]; return b ? probe(b.id) : null }
const presenceOf = node => firstBinding(node, EV.presence)

// ---- Destinations and attribution --------------------------------------------------------------------
function destination(t, strict = true) {
	const n = M.get(t)
	const need_ = (ok, msg) => strict ? need(ok, msg) : !!ok
	if (isEntryT(t)) {
		const states = entryStatesOf(t)
		const p = states.map(presenceOf).find(Boolean)
		if (!need_(p, `no presence binding for the destination of ${S(t)}`)) return null
		return { kind: 'enter', invoking: M.is(t, 'InvokingTransition'), states: states.map(S), probe: p }
	}
	if (memberOf.has(t)) {
		// The user is at a member when focus is inside it (ED Operability, keyboard), so its presence binding is enough.
		const st = memberOf.get(t).memberState
		const p = presenceOf(st)
		if (!need_(p && probes[p]?.key, `member transition ${S(t)}: ${S(st)} needs a keyed presence binding`)) return null
		return { kind: 'member', state: S(st), probe: p }
	}
	if (owner.exit.has(n.to)) {
		const j = M.get(owner.exit.get(n.to))
		return { kind: 'exit', journey: S(j.id), exit: S(n.to), absent: j.states.map(presenceOf).filter(Boolean) }
	}
	const p = presenceOf(n.to)
	if (!need_(p, `no presence binding for ${S(n.to)}`)) return null
	return { kind: 'state', state: S(n.to), probe: p }
}

const observables = []
const exitGroups = new Map()
for (const t of [...listedBy.keys(), ...memberOf.keys(), ...owner.local.keys()]) {
	const d = destination(t, false)
	if (!d) continue // not observable: fine unless it is materialized (checked below)
	const journey = S(journeyOf(t))
	if (d.kind === 'enter') {
		const src = sourceStatesOf(t)[0]
		observables.push({ kind: 'enter', transition: S(t), journey, sourceState: S(src), probe: d.probe, keyed: !!probes[d.probe]?.key, sourcePresence: probes[d.probe]?.key ? presenceOf(src) : null })
	} else if (d.kind === 'member') observables.push({ kind: 'member', transition: S(t), journey, probe: d.probe })
	else if (d.kind === 'exit') {
		const g = exitGroups.get(d.journey) ?? { kind: 'exit', transitions: [], journey: d.journey, absent: d.absent }
		g.transitions.push(S(t))
		exitGroups.set(d.journey, g)
	}
}
observables.push(...exitGroups.values())
const watch = [...new Set(observables.flatMap(o => [o.probe, o.sourcePresence, ...(o.absent ?? [])]).filter(Boolean))]

// ---- Materializations -------------------------------------------------------------------------------
const KEYBOARD = expand(adapter.modality)
const startState = M.get(full(app.start.entry))?.state
need(startState, `start entry ${app.start.entry} not found`)
const startStates = M.is(startState, 'CompositeState') ? M.get(startState).subjourneys.flatMap(j => M.get(j).states) : [startState]
need(presenceOf(startState), `no presence binding for the start State ${S(startState)}`)

function orderedSteps(m) {
	const steps = m.materializationSteps.map(id => M.get(id))
	const first = steps.filter(s => !s.previousStep)
	need(first.length === 1, `${S(m.id)} must have exactly one first step`)
	const out = first.slice(0, 1)
	for (let next; (next = steps.find(s => s.previousStep === out.at(-1)?.id));) out.push(next)
	return out
}
function resolveStep(s, i, mat) {
	const base = { step: S(s.id), n: i + 1, target: s.stepLocator ? locator(s.stepLocator) : null }
	if (M.is(s.id, 'MoveStep')) {
		const kind = Object.keys(adapter.moves).find(k => expand(k) === s.stepMoveKind)
		need(kind, `${S(s.id)}: move kind ${s.stepMoveKind} is not in the adapter`)
		const { source, ...how } = adapter.moves[kind] ?? {}
		return { ...base, kind: 'move', moveKind: kind, ...how }
	}
	if (M.is(s.id, 'ActivationStep')) {
		const role = base.target?.role
		need(role && adapter.activation[role], `${S(s.id)}: no activation gestures for role ${role ?? '(no stepLocator)'} in the adapter`)
		return { ...base, kind: 'activate', role, gestures: adapter.activation[role]?.gestures ?? [] }
	}
	if (M.is(s.id, 'ShortcutStep')) {
		const key = s.extensions?.[HINT_NS]?.[adapter.shortcut.hintKey]
		need(key, `${S(s.id)} has no ${HINT_NS}.${adapter.shortcut.hintKey} hint (${S(mat.id)})`)
		return { ...base, kind: 'shortcut', key, hintSource: s.extensions?.[HINT_NS]?.source }
	}
	need(false, `${S(s.id)}: unknown step type`)
}

const materializations = {}
for (const m of [...M.ofType('TransitionMaterialization'), ...M.ofType('FallbackTransitionMaterialization')].filter(m => m.materializationModality === KEYBOARD)) {
	const t = m.materializationTransition
	const src = m.materializationSourceState ?? sourceStatesOf(t)[0]
	const steps = orderedSteps(m).map((s, i) => resolveStep(s, i, m))
	const srcPresence = presenceOf(src)
	need(srcPresence, `${S(m.id)}: no presence binding for its source State ${S(src)}`)
	materializations[S(m.id)] = {
		id: S(m.id), label: m.label, primary: M.is(m.id, 'TransitionMaterialization'), transition: S(t),
		transitionType: M.get(t).type.find(x => /Transition$/.test(x)),
		journey: S(journeyOf(t)), siblings: siblingsOf(journeyOf(t)).map(S),
		sourceState: S(src), onStart: startStates.includes(src),
		direction: m.materializationDirection ? (m.materializationDirection.endsWith('forward') ? 'forward' : 'backward') : null,
		source: { probe: srcPresence, safe: app.members?.[S(src)]?.safe ?? null },
		destination: destination(t),
		steps,
		shortcutFirst: steps[0]?.kind === 'shortcut',
	}
}
const mats = Object.values(materializations)

// How a source State that is not on the start page is reached: a start-page materialization of an entry
// transition whose destination is that State.
function reachOf(mat) {
	if (mat.onStart) return null
	const via = mats.find(r => r.onStart && r.destination.kind === 'enter' && r.destination.states.includes(mat.sourceState))
	need(via, `${mat.id}: its source State ${mat.sourceState} is not on the start page and no start-page materialization enters it`)
	return via ? { materialization: via.id, transition: via.transition, invoking: via.destination.invoking, sourceState: via.sourceState } : null
}
for (const m of mats) {
	m.reach = reachOf(m)
	const d = m.destination
	if (d.kind === 'exit' && m.reach?.invoking) m.k3 = { law: 'ED runner rule 8', basis: 'resume', within: presenceOf(full(m.reach.sourceState)), sourceState: m.reach.sourceState, why: 'an invoked Journey exit resumes the source State, so the user is at it again' }
	else if (m.transitionType === 'OutgoingTransition') m.k3 = { law: 'UX', basis: 'outgoing', within: m.source.probe, sourceState: m.sourceState, why: 'after an OutgoingTransition: observation only' }
}

// ---- Checks ------------------------------------------------------------------------------------------
const short = id => id.replace(/^#(mat-)?/, '')
const fresh = { id: 'fresh' }
// Coverage rule 2 (plan2.md): a first step that keeps the user on the same instance of the start State, so the
// page stays: an AdjacentTransition, or a local Transition into a State of the same Journey.
const staysOnPage = m => m.onStart && (m.transitionType === 'AdjacentTransition' || (m.transitionType === 'Transition' && m.destination.kind === 'state'))
const configs = [fresh, ...mats.filter(staysOnPage)
	.map(m => ({ id: `after-${short(m.id)}`, via: m.id, from: 'initial focus' }))]

function variants(m) {
	const acts = m.steps.filter(s => s.kind === 'activate')
	if (!acts.length) return [{ variant: 'shortcut', gestures: {}, varies: null }]
	const out = []
	acts.forEach((a, i) => a.gestures.forEach(g => {
		const gestures = {}
		acts.forEach((b, j) => {
			gestures[b.step] = j < i ? { passed: b.step } : j === i ? g.key : (b.gestures.find(x => x.key === g.key) ?? b.gestures[0]).key
		})
		out.push({ variant: `s${a.n}-${g.key}`, gestures, varies: { step: a.step, gesture: g.key, optional: !!g.optional } })
	}))
	return out
}
const lawsOf = (m, first) => [first, ...(m.siblings.length ? ['K2'] : []), ...(m.k3 ? ['K3'] : [])]
const hasActivation = m => m.steps.some(s => s.kind === 'activate') || (m.reach && materializations[m.reach.materialization].steps.some(s => s.kind === 'activate'))
const k1 = (m, cfg) => variants(m).map(v => ({ id: `K1.${short(m.id)}.${cfg.id}.${v.variant}`, law: 'K1', laws: lawsOf(m, 'K1'), materialization: m.id, configuration: cfg, reach: m.reach, ...v, hasActivation: hasActivation(m) }))
const k4 = m => Array.from({ length: app.k4Cap }, (_, k) => ({ id: `K4.${short(m.id)}.fresh.stop${String(k).padStart(2, '0')}`, law: 'K4', laws: lawsOf(m, 'K4'), materialization: m.id, configuration: fresh, reach: m.reach, variant: `stop${String(k).padStart(2, '0')}`, stop: k, gestures: {}, varies: null, hasActivation: hasActivation(m) }))

const checks = [
	...mats.filter(m => m.onStart && m.shortcutFirst).flatMap(k4),
	...mats.filter(m => m.onStart && !m.shortcutFirst).flatMap(m => k1(m, fresh)),
	...mats.filter(m => !m.onStart && !m.shortcutFirst).flatMap(m => k1(m, fresh)),
	...mats.filter(m => !m.onStart && m.shortcutFirst).flatMap(k4),
	...configs.slice(1).flatMap(cfg => mats.filter(m => m.onStart).flatMap(m => k1(m, cfg))),
]

// ---- Predictions -------------------------------------------------------------------------------------
const list = x => x === undefined ? null : [].concat(x)
const rowMatches = (r, c, law) => r.law === law
	&& (!list(r.mat) || list(r.mat).includes(c.materialization))
	&& (!list(r.config) || list(r.config).includes(c.configuration.id))
	&& (!r.variant || new RegExp(r.variant).test(c.variant))
	&& (!r.hasActivation || c.hasActivation)
const coverage = Object.fromEntries(predictions.rows.map(r => [r.id, []]))
for (const c of checks) {
	c.predict = {}
	for (const law of [...c.laws, 'BLOCKED']) {
		const r = predictions.rows.find(r => !r.default && rowMatches(r, c, law)) ?? predictions.rows.find(r => r.default && rowMatches(r, c, law))
		if (r) { c.predict[law] = { row: r.id, expect: r.expect, ...(r.lead ? { lead: r.lead } : {}) }; coverage[r.id].push(c.id) }
	}
}
for (const r of predictions.rows) need(coverage[r.id].length, `prediction ${r.id} maps to no check`)

if (problems.length) {
	console.error(`derive: ${problems.length} problem(s); nothing written. The runner never fills in a missing detail.\n- ${problems.join('\n- ')}`)
	process.exit(1)
}

const sha = f => createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 12)
const out = {
	$comment: 'Generated by walker/derive.mjs; do not edit. The walk (walker/walk.spec.ts) reads only this file.',
	meta: {
		generatedAt: new Date().toISOString(),
		spec: specVersion(),
		model: { root: app.model, sources: M.docs.map(d => ({ file: relative(REPO, d.file), sha256: sha(d.file) })) },
		adapter: { file: relative(REPO, paths.adapter), sha256: sha(paths.adapter) },
		app: { file: relative(REPO, paths.app), sha256: sha(paths.app) },
		predictions: { file: relative(REPO, paths.predictions), sha256: sha(paths.predictions) },
	},
	adapter: { platform: adapter.platform, features: adapter.features, timing: adapter.timing, activation: Object.fromEntries(Object.entries(adapter.activation).filter(([k]) => !k.startsWith('$')).map(([k, v]) => [k, v.gestures])) },
	app: { app: app.app, fixtures: app.fixtures, members: app.members, k4Cap: app.k4Cap },
	start: { url: app.start.url, state: S(startState), probe: presenceOf(startState) },
	probes, watch, observables,
	guard: app.guard ? { state: app.guard.state, css: app.guard.css, safe: app.guard.safe, probe: presenceOf(full(app.guard.state)) } : null,
	materializations,
	configurations: configs,
	checks,
	predictionCoverage: coverage,
}
writeFileSync(paths.out, JSON.stringify(out, null, 1) + '\n')
const by = (f) => Object.entries(checks.reduce((a, c) => ((a[f(c)] = (a[f(c)] ?? 0) + 1), a), {})).map(([k, v]) => `${k} ${v}`).join(', ')
console.log(`derive: ${checks.length} checks -> ${relative(REPO, paths.out)}`)
console.log(`  by law: ${by(c => c.law)}; by configuration: ${by(c => c.configuration.id)}`)
console.log(`  materializations: ${mats.map(m => m.id).join(', ')}`)
for (const r of predictions.rows) console.log(`  prediction ${r.id} (${r.expect}): ${coverage[r.id].length} check(s)${coverage[r.id].length <= 3 ? ': ' + coverage[r.id].join(', ') : ''}`)
