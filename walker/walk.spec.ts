// R6 walker: performs the checks in walker/checks.json (written by walker/derive.mjs from a UJG model, the
// web adapter and an app config) against the running app, one fresh page load per check.
//   VERSIONS=35 BROWSERS=chromium npm run walk
//   WALK_ONLY='<regex on check ids>'  WALK_PREDICTED=fail (only checks with a predicted FAIL)
//   WALK_PREDICTED=pass WALK_TAG=R6-SMOKE: smoke run of the controls only (no law predicted FAIL), kept apart
//   from the walk: its records and outcomes go under <TAG>/ instead of R6/
//   npm run walk -- --repeat-each=2
// Generic: everything about the app comes from checks.json. Keyboard input only (page.keyboard), as in the
// harness: no programmatic focus, no clicks, no injected state changes. Reads use Playwright's accessibility
// locators (getByRole) and the harness tracer.
//
// With a keyboard, the user is at the object that has focus (ED Operability, runner rule 3). So the user is at
// an instance of a State when focus is inside the element its presence binding locates, and a member move
// (AdjacentTransition) is taken when focus moves into the neighboring member.
//
// Laws (see derive.mjs): K1 ED runner rules; K2 siblings stay put; K3 ED runner rule 8, the source State
// resumes after an invoked Journey's exit (UX only after an OutgoingTransition); K4 a ShortcutStep works
// from every stop. Verdicts: PASS, FAIL, BLOCKED (app guard, missing dependency, editable region), N/A (K4
// stop outside the Surface, or a member move with no member or neighbor to move from or to).
// Records: results/raw/<v>/<b>/<motion>/R6/<check>/rNN.jsonl (harness Recorder) and R6/outcomes.jsonl.
import { test, press, active, waitDialogStable, waitDialogGone, ROOT, type Recorder } from '../tests/support/harness.ts'
import type { Locator, Page } from '@playwright/test'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const CHECKS = resolve(ROOT, process.env.WALK_CHECKS || 'walker/checks.json')
const C: any = JSON.parse(readFileSync(CHECKS, 'utf8'))
const HASH = createHash('sha256').update(JSON.stringify(C.checks)).digest('hex').slice(0, 12)
const T = C.adapter.timing
const ONLY = process.env.WALK_ONLY ? new RegExp(process.env.WALK_ONLY) : null
const PREDICTED = process.env.WALK_PREDICTED ?? ''
const TAG = process.env.WALK_TAG || 'R6'
const expects = (c: any) => Object.values<any>(c.predict ?? {}).map(p => p.expect)
const selected = (c: any) => PREDICTED === 'fail' ? expects(c).includes('FAIL')
	: PREDICTED === 'pass' ? expects(c).includes('PASS') && expects(c).every(e => e === 'PASS' || e === 'POSSIBLE') : true

// ---------------------------------------------------------------------------------------------
// Locators: UJG AccessibleLocator / CustomLocator -> Playwright locators
// ---------------------------------------------------------------------------------------------
type Scope = { state: string; iri: string; arg: string; key: string } | null
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function nameRegex(name: any, fixed?: Record<string, string>) {
	const used = new Set<string>()
	const src = name.template.split(/(\$\{\w+\})/).map((p: string) => {
		const m = /^\$\{(\w+)\}$/.exec(p)
		if (!m) return esc(p)
		if (fixed?.[m[1]] !== undefined) return esc(fixed[m[1]])
		if (used.has(m[1])) return '(?:.+?)'
		used.add(m[1])
		return `(?<${m[1]}>.+?)`
	}).join('')
	return new RegExp(`^${src}$`)
}
function byRole(base: Page | Locator, L: any, scope: Scope) {
	const o: any = {}
	if (L.name) {
		const fixed = scope && scope.iri === L.iri ? { [scope.arg]: scope.key } : undefined
		if (!L.name.args.length) Object.assign(o, { name: L.name.template, exact: true })
		else o.name = nameRegex(L.name, fixed)
	}
	for (const f of L.features ?? []) o[f.name] = C.adapter.features[f.name] === 'number' ? Number(f.value) : f.value === 'true'
	return base.getByRole(L.role, o)
}
function loc(page: Page, L: any, scope: Scope = null): Locator {
	if (L.and) return L.and.map((x: any) => loc(page, x, scope)).reduce((a: Locator, b: Locator) => a.and(b))
	const mk = (base: Page | Locator) => L.custom ? base.locator(L.custom.css) : byRole(base, L, scope)
	const ctx = (L.context ?? []).map((c: any) => loc(page, c, scope))
	if (!ctx.length) return mk(page)
	return ctx.slice(1).reduce((acc: Locator, c: Locator) => acc.and(mk(c)), mk(ctx[0]))
}
const findLoc = (L: any, iri: string): any => L.iri === iri ? L : [...(L.and ?? []), ...(L.context ?? [])].map((x: any) => findLoc(x, iri)).find(Boolean)
const isAt = (page: Page, L: any, scope: Scope) => loc(page, L, scope).evaluateAll(els => els.includes(document.activeElement as Element))
const isWithin = (page: Page, L: any, scope: Scope) => loc(page, L, scope).evaluateAll(els => els.some(e => e.contains(document.activeElement)))

// Computed role and name of an element, from the first line of its ARIA snapshot.
function parseAriaLine(line: string) {
	let s = line.replace(/^\s*-\s*/, '')
	if (s.startsWith("'")) {
		let out = '', i = 1
		while (i < s.length) { if (s[i] === "'") { if (s[i + 1] === "'") { out += "'"; i += 2; continue } break } out += s[i++] }
		s = out
	}
	const m = /^([\w-]+)(?:\s+"((?:[^"\\]|\\.)*)")?/.exec(s)
	if (!m) return { role: null as string | null, name: '' }
	let name = m[2] ?? ''
	try { name = JSON.parse(`"${name}"`) } catch { /* keep raw */ }
	return { role: m[1], name }
}
const nameOf = async (l: Locator) => parseAriaLine(((await l.ariaSnapshot({ timeout: 2000 }).catch(() => '')) || '').split('\n')[0])
async function keysIn(l: Locator, P: any): Promise<(string | null)[]> {
	const n = await l.count()
	const re = nameRegex(findLoc(P.locator, P.key.locator).name)
	const keys: (string | null)[] = []
	for (let i = 0; i < n; i++) keys.push(re.exec((await nameOf(l.nth(i))).name)?.groups?.[P.key.arg] ?? null)
	return keys
}
const keysOf = (page: Page, P: any) => keysIn(loc(page, P.locator), P)
// Index of the instance that contains focus (the instance the user is at), or -1.
const focusIndex = (page: Page, P: any) => loc(page, P.locator).evaluateAll(els => els.findIndex(e => e.contains(document.activeElement)))
async function focused(page: Page) {
	const d: any = await active(page)
	let aria: string | null = null
	if (d && d.tag !== 'body' && d.tag !== 'html') aria = ((await page.locator('*:focus').first().ariaSnapshot({ timeout: 1000 }).catch(() => '')) || '').split('\n')[0]
	return { aria, tag: d?.tag, eid: d?.eid, editable: d?.editable, inDialog: d?.inDialog, path: d?.path }
}
const onBody = (f: any) => !f.tag || f.tag === 'body' || f.tag === 'html'

// ---------------------------------------------------------------------------------------------
// Observation and attribution (instance keys)
// ---------------------------------------------------------------------------------------------
type Obs = { keyed: Record<string, (string | null)[]>; focusAt: Record<string, string | null>; present: Record<string, number>; url: string }
async function observe(page: Page): Promise<Obs> {
	const o: Obs = { keyed: {}, focusAt: {}, present: {}, url: page.url() }
	for (const id of C.watch) {
		const P = C.probes[id]
		if (P.key) {
			const keys = await keysOf(page, P), i = await focusIndex(page, P)
			o.keyed[id] = keys
			o.focusAt[id] = i >= 0 ? keys[i] ?? null : null
		} else o.present[id] = await loc(page, P.locator).count()
	}
	return o
}
const k0 = (o: Obs, id: string) => o.keyed[id]?.[0] ?? null
function attribute(before: Obs, after: Obs) {
	const taken: any[] = [], unexplained: any[] = []
	const changed = new Set<string>()
	for (const o of C.observables) {
		if (o.kind === 'enter' && o.keyed) {
			const b = k0(before, o.probe), a = k0(after, o.probe)
			if (a === null || a === b) continue
			changed.add(o.probe)
			if ((before.keyed[o.sourcePresence] ?? []).includes(a)) taken.push({ transition: o.transition, journey: o.journey, evidence: `${o.probe}: ${b} -> ${a}, the key of a ${o.sourceState} instance that was on the page` })
		} else if (o.kind === 'enter') {
			if (!(before.present[o.probe] > 0) && after.present[o.probe] > 0) taken.push({ transition: o.transition, journey: o.journey, evidence: `${o.probe} appeared` })
		} else if (o.kind === 'member') {
			const b = before.focusAt[o.probe] ?? null, a = after.focusAt[o.probe] ?? null
			if (a !== null && a !== b) taken.push({ transition: o.transition, journey: o.journey, evidence: `focus moved from ${b ?? 'outside'} into ${a}` })
		} else if (o.kind === 'exit') {
			if (o.absent.some((p: string) => before.present[p] > 0) && o.absent.every((p: string) => !(after.present[p] > 0)))
				taken.push({ transition: o.transitions.join('|'), transitions: o.transitions, journey: o.journey, exit: true, evidence: `${o.absent.join(', ')} gone` })
		}
	}
	for (const p of changed) if (!taken.some(t => C.observables.find((o: any) => o.transition === t.transition)?.probe === p))
		unexplained.push({ probe: p, from: k0(before, p), to: k0(after, p) })
	return { taken, unexplained }
}
// Did the observed changes include the transition that materialization m takes?
const took = (taken: any[], m: any) => taken.some(x => x.transition === m.transition || x.transitions?.includes(m.transition))
// A member move is taken only into the neighbor in its direction.
function memberTaken(m: any, before: Obs, after: Obs) {
	const p = m.destination.probe, order = before.keyed[p] ?? [], i = order.indexOf(before.focusAt[p])
	const expected = i < 0 ? null : order[m.direction === 'forward' ? i + 1 : i - 1] ?? null
	return { expected, ok: expected !== null && after.focusAt[p] === expected }
}

// ---------------------------------------------------------------------------------------------
// Outcomes store (dependencies between checks: passing gestures, reach paths)
// ---------------------------------------------------------------------------------------------
function store(v: string, b: string, motion: string) {
	const file = join(ROOT, 'results/raw', v, b, motion, TAG, 'outcomes.jsonl')
	const all = (): any[] => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(o => o.checksHash === HASH) : []
	return { file, all, append: (o: any) => { mkdirSync(dirname(file), { recursive: true }); appendFileSync(file, JSON.stringify(o) + '\n') } }
}
type Store = ReturnType<typeof store>
const roleGestures = (m: any, step: string) => m.steps.find((s: any) => s.step === step)?.gestures.map((g: any) => g.key) ?? []
function passedGesture(st: Store, m: any, cfg: string, step: string) {
	const ok = new Set(st.all().filter(o => o.materialization === m.id && o.configuration === cfg)
		.flatMap(o => o.steps.filter((s: any) => s.step === step && s.passed).map((s: any) => s.gesture)))
	return roleGestures(m, step).find((g: string) => ok.has(g)) ?? null
}
const passingPath = (st: Store, matId: string) => st.all().find(o => o.materialization === matId && o.configuration === 'fresh' && o.verdict === 'PASS' && o.law === 'K1')?.gestures ?? null

// ---------------------------------------------------------------------------------------------
// Performing steps (ED Operability, through the web adapter)
// ---------------------------------------------------------------------------------------------
class Blocked extends Error {}
class NotApplicable extends Error {}

// The instance of the source State the walker works from: for an activation, the first safe member; for a
// member move, the first member that has a neighbor in its direction; otherwise the first instance.
async function sourceInstance(page: Page, m: any): Promise<Scope> {
	const P = C.probes[m.source.probe]
	if (!P?.key) return null
	const keys = await keysOf(page, P)
	const acts = m.steps.some((s: any) => s.kind === 'activate')
	const key = m.destination.kind === 'member'
		? keys.find((k, i) => k !== null && (m.direction === 'forward' ? i < keys.length - 1 : i > 0))
		: keys.find(k => k !== null && (!acts || !m.source.safe || m.source.safe.includes(k)))
	if (!key) throw new Blocked(`no usable instance of ${m.sourceState} is present`)
	return { state: m.sourceState, iri: P.key.locator, arg: P.key.arg, key }
}

// App-specific safety from the app config (not the model): no activation while the app's guard selector marks
// an instance outside the safe members.
async function guardViolation(page: Page) {
	const g = C.guard
	if (!g) return null
	const P = C.probes[g.probe]
	for (const key of await keysIn(loc(page, { and: [P.locator, { iri: 'guard', custom: { css: g.css } }] }), P))
		if (key !== null && !g.safe.includes(key)) return `${g.state} instance "${key}" is marked by the app guard and is not a safe member`
	return null
}

async function move(page: Page, rec: Recorder, s: any, scope: Scope) {
	const item = /Item$/.test(s.moveKind)
	if (!s.target) {
		const before: any = await active(page)
		await press(page, rec, s.key)
		const after: any = await active(page)
		return after?.eid !== before?.eid ? { ok: true, presses: 1 } : { ok: false, why: `${s.key} did not move focus` }
	}
	const target = loc(page, s.target, scope)
	const t0 = Date.now()
	while (Date.now() - t0 < s.waitForTargetMs && (await target.count()) === 0) await page.waitForTimeout(T.pollMs)
	if ((await target.count()) === 0) return { ok: false, why: `target ${s.target.iri} not present after ${Date.now() - t0} ms` }
	const ctx = item && s.target.context?.length ? s.target.context[0] : null
	if (ctx) {
		while (Date.now() - t0 < s.waitForTargetMs && !(await isWithin(page, ctx, scope))) await page.waitForTimeout(16)
		if (!(await isWithin(page, ctx, scope))) return { ok: false, why: `focus never entered ${ctx.iri}` }
	}
	// ED runner rule 3: the move must happen, so at least one key press even if the user is already at a match.
	let prev: any = await active(page), stuck = 0
	for (let i = 1; i <= s.bound; i++) {
		if (prev?.editable) return { ok: false, blocked: true, why: 'focus is in an editable region' }
		await page.keyboard.press(s.key)
		const a: any = await active(page)
		stuck = a?.eid !== undefined && a.eid === prev?.eid ? stuck + 1 : 0
		prev = a
		if (await isAt(page, s.target, scope)) { rec.step('walk-move', { step: s.step, key: s.key, presses: i, at: a }); return { ok: true, presses: i } }
		if (stuck >= 2) return { ok: false, why: `${s.key} did not move focus`, presses: i }
		if (ctx && !(await isWithin(page, ctx, scope))) return { ok: false, why: `focus left ${ctx.iri}`, presses: i }
	}
	return { ok: false, why: `${s.target.iri} not reached in ${s.bound} presses` }
}

const hrefOf = (page: Page) => page.evaluate(() => {
	const a = document.activeElement as HTMLElement | null
	const h = a?.getAttribute?.('href')
	if (h == null) return null
	const u = new URL(h, location.href), here = new URL(location.href)
	u.hash = ''; here.hash = ''
	return u.href === here.href ? null : u.pathname + u.search // same-document fragment links are exempt
})

async function perform(page: Page, rec: Recorder, m: any, gestures: Record<string, string>, scope: Scope, steps: any[]) {
	let href: string | null = null
	for (const s of m.steps) {
		const so: any = { step: s.step, kind: s.kind }
		steps.push(so)
		if ((await active(page) as any)?.editable) throw new Blocked(`focus is in an editable region before ${s.step}`)
		if (s.kind === 'move') {
			Object.assign(so, await move(page, rec, s, scope))
			if (so.blocked) throw new Blocked(so.why)
			if (!so.ok) return { ok: false, failedAt: s.step, why: so.why, href }
		} else if (s.kind === 'activate') {
			const g = gestures[s.step]
			so.gesture = g
			const unsafe = await guardViolation(page)
			if (unsafe) throw new Blocked(`activation of ${s.step} while ${unsafe}`)
			if (s.target && !(await isAt(page, s.target, scope))) { so.ok = false; so.why = `not at ${s.target.iri}`; return { ok: false, failedAt: s.step, why: so.why, href } }
			href = await hrefOf(page)
			so.href = href
			so.at = await focused(page)
			await press(page, rec, g)
			so.ok = true
		} else {
			so.key = s.key
			so.at = await focused(page)
			await press(page, rec, s.key)
			so.ok = true
		}
	}
	return { ok: true, href }
}

// Wait until the destination shows (or the materialization's effect is visible), sampling the URL (evidence only).
async function awaitDestination(page: Page, rec: Recorder, m: any, before: Obs) {
	const d = m.destination, urls = new Set([new URL(page.url()).pathname + new URL(page.url()).search]), t0 = Date.now()
	const done = async () => {
		if (d.kind === 'exit') return (await Promise.all(d.absent.map((p: string) => loc(page, C.probes[p].locator).count()))).every(n => n === 0)
		const P = C.probes[d.probe]
		if (d.kind === 'member') { const i = await focusIndex(page, P); return i >= 0 && (before.keyed[d.probe] ?? [])[i] !== before.focusAt[d.probe] }
		if (P.key) { const k = (await keysOf(page, P))[0] ?? null; return k !== null && k !== k0(before, d.probe) }
		return (await loc(page, P.locator).count()) > 0
	}
	let ok = false
	while (Date.now() - t0 < T.destinationMs) {
		const u = new URL(page.url()); urls.add(u.pathname + u.search)
		if ((ok = await done())) break
		await page.waitForTimeout(T.pollMs)
	}
	const dialog = (d.kind === 'exit' ? d.absent.map((p: string) => C.probes[p]) : [C.probes[d.probe]]).some((P: any) => P?.locator?.role === 'dialog')
	if (ok && dialog && d.kind !== 'exit') await waitDialogStable(page, rec)
	if (ok && dialog && d.kind === 'exit') await waitDialogGone(page, rec, { settleMs: T.settleMs })
	else await page.waitForTimeout(ok ? 300 : 0)
	const u = new URL(page.url()); urls.add(u.pathname + u.search)
	return { ok, ms: Date.now() - t0, urls: [...urls] }
}

// Move to K4 stop k: 0 is the initial focus; k >= 1 is the k-th Tab stop inside `within`.
async function goToStop(page: Page, rec: Recorder, within: any, scope: Scope, k: number) {
	const start = await focused(page)
	if (k === 0) return start
	const startInside = await isWithin(page, within, scope)
	const seen = new Set(startInside && start.eid !== undefined ? [start.eid] : [])
	let inside = 0, entered = startInside
	for (let i = 0; i < 160; i++) {
		if ((await active(page) as any)?.editable) throw new Blocked('focus is in an editable region')
		await page.keyboard.press('Tab')
		const f = await focused(page)
		if (await isWithin(page, within, scope)) {
			if (f.eid !== undefined && seen.has(f.eid)) throw new NotApplicable(`sweep ended: stop ${inside + 1} wraps to an earlier stop`)
			if (f.eid !== undefined) seen.add(f.eid)
			entered = true
			if (++inside === k) { rec.step('walk-stop', { k, tabs: i + 1, at: f }); return f }
		} else if (entered) throw new NotApplicable(`sweep ended: stop ${inside + 1} is outside ${within.iri ?? 'the Surface'}`)
	}
	throw new NotApplicable(`stop ${k} not reached`)
}

async function startPage(page: Page, rec: Recorder) {
	rec.step('goto', { path: C.start.url })
	await page.goto(C.start.url)
	await loc(page, C.probes[C.start.probe].locator).first().waitFor({ timeout: 60_000 })
	await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
	await page.waitForTimeout(1000)
	await rec.checkpoint('landing')
}

async function runPath(page: Page, rec: Recorder, m: any, gestures: Record<string, string>, purpose: string) {
	const scope = await sourceInstance(page, m)
	const before = await observe(page)
	const steps: any[] = []
	const r = await perform(page, rec, m, gestures, scope, steps)
	const dest = r.ok ? await awaitDestination(page, rec, m, before) : { ok: false }
	const after = await observe(page)
	if (!r.ok || !dest.ok || !took(attribute(before, after).taken, m)) throw new Blocked(`${purpose} (${m.id}) did not take ${m.transition}: ${r.ok ? 'destination not observed' : r.why}`)
	return scope
}

// ---------------------------------------------------------------------------------------------
// One check
// ---------------------------------------------------------------------------------------------
let fixtureHooks: any = null
let resetDone = false
const fixtures = async () => fixtureHooks ??= await import(pathToFileURL(join(ROOT, C.app.fixtures.module)).href)

for (const c of C.checks) {
	if (ONLY && !ONLY.test(c.id)) continue
	if (!selected(c)) continue
	test(c.id, async ({ page, startRun, baseURL, ncVersion, ncBrowser, ncMotion }) => {
		test.setTimeout(240_000)
		const st = store(ncVersion, ncBrowser, ncMotion)
		const fx = await fixtures()
		if (!resetDone) { await fx[C.app.fixtures.reset](baseURL); resetDone = true }
		const m = C.materializations[c.materialization]
		const rec = await startRun(TAG, c.id.replace(/[^\w.-]+/g, '_'), { check: c.id, checksHash: HASH, laws: c.laws, predict: c.predict })
		const out: any = { check: c.id, law: c.law, materialization: c.materialization, configuration: c.configuration.id, variant: c.variant, stop: c.stop ?? null, checksHash: HASH, run: rec.runId, at: new Date().toISOString(), steps: [] as any[], laws: {} as any, predict: c.predict }
		let touched = false
		try {
			// A K4 sweep ends at the first stop outside the Surface: later stops are N/A without a page load.
			if (c.law === 'K4') {
				const prefix = c.id.replace(/stop\d+$/, '')
				const ended = st.all().find(o => o.check.startsWith(prefix) && o.verdict === 'N/A' && o.stop < c.stop && /^sweep ended/.test(o.why ?? ''))
				if (ended) throw new NotApplicable(`sweep ended at stop ${ended.stop} (${ended.check})`)
			}
			touched = true
			await startPage(page, rec)

			// Configuration: a path of two materializations. The first (an AdjacentTransition materialization) is
			// performed once from the initial focus, whatever its own result; its result is its own check.
			if (c.configuration.via) {
				const via = C.materializations[c.configuration.via]
				const steps: any[] = []
				await perform(page, rec, via, {}, null, steps)
				await page.waitForTimeout(T.failObserveMs)
				out.configured = { via: via.id, from: 'initial focus', steps, focus: await focused(page), url: page.url() }
				await rec.checkpoint('configured')
			}

			// Getting there: a source State not on the start page is reached by a passing fresh path.
			let reachScope: Scope = null
			if (c.reach) {
				const rm = C.materializations[c.reach.materialization]
				const g = passingPath(st, rm.id)
				if (!g) throw new Blocked(`no passing fresh ${rm.id} path yet`)
				reachScope = await runPath(page, rec, rm, g, 'reach')
				out.reached = { via: rm.id, gestures: g, scope: reachScope }
				await rec.checkpoint('reached')
			}

			const scope = await sourceInstance(page, m)
			out.scope = scope
			if (c.stop !== undefined) {
				const within = C.probes[m.source.probe].locator
				if (c.stop === 0 && !(await isWithin(page, within, scope))) throw new NotApplicable(`the initial focus is not inside ${m.sourceState}'s Surface`)
				out.stopAt = await goToStop(page, rec, within, scope, c.stop)
			}

			// A member move needs the user at a member that has a neighbor in its direction.
			if (m.destination.kind === 'member') {
				const P = C.probes[m.destination.probe]
				const keys = await keysOf(page, P), i = await focusIndex(page, P)
				if (i < 0) throw new NotApplicable(`the user is at no ${m.sourceState} (focus is inside none)`)
				if (m.direction === 'forward' ? i === keys.length - 1 : i === 0) throw new NotApplicable(`${keys[i]} has no neighbor ${m.direction}`)
			}

			// Gestures: earlier steps use a gesture that already passed in this configuration.
			const gestures: Record<string, string> = {}
			for (const [step, g] of Object.entries<any>(c.gestures)) {
				gestures[step] = typeof g === 'string' ? g : passedGesture(st, m, c.configuration.id, g.passed)
				if (!gestures[step]) throw new Blocked(`no gesture of ${g.passed} has passed in ${c.configuration.id} yet`)
			}
			out.gestures = gestures

			const before = await observe(page)
			const r = await perform(page, rec, m, gestures, scope, out.steps)
			const dest = r.ok ? await awaitDestination(page, rec, m, before) : (await page.waitForTimeout(T.failObserveMs), { ok: false, urls: [new URL(page.url()).pathname + new URL(page.url()).search] })
			const after = await observe(page)
			const { taken, unexplained } = attribute(before, after)
			const focus = await focused(page)
			await rec.checkpoint('after')
			Object.assign(out, { before, after, taken, unexplained, focus, urls: dest.urls, failedAt: r.failedAt ?? null, why: r.why ?? null })

			// K1 / K4: every step held and the transition was taken. A link's href is recorded as evidence, not judged:
			// the destination binding decides (D13: an app may land on the right page under a different URL).
			const member = m.destination.kind === 'member' ? memberTaken(m, before, after) : null
			const tookIt = r.ok && (member ? member.ok : took(taken, m))
			out.href = r.href ? { href: r.href, landed: (dest.urls ?? []).includes(r.href) } : null
			const others = taken.filter(t => !took([t], m)).map(t => t.transition)
			out.laws[c.law] = {
				pass: tookIt, source: c.varies?.optional ? 'UX' : 'APG',
				expected: `${m.transition} taken${member ? ` (focus into ${member.expected})` : ''}`,
				actual: r.ok ? `${tookIt ? 'taken' : 'not taken'}${member ? ` (focus in ${after.focusAt[m.destination.probe] ?? 'no member'})` : ''}${others.length ? `; taken instead or also: ${others.join(', ')}` : ''}`
					: `failed at ${r.failedAt}: ${r.why}${others.length ? `; taken: ${others.join(', ')}` : ''}`,
			}
			// Step outcomes for later gesture choices: an activation passed if the next step held (or the transition was taken).
			out.steps.forEach((s: any, i: number) => { if (s.kind === 'activate') s.passed = s.ok && (i + 1 < out.steps.length ? out.steps[i + 1].ok !== false : tookIt) })

			// K2: no sibling child Journey took a transition.
			if (c.laws.includes('K2')) {
				const sib = taken.filter(t => m.siblings.includes(t.journey))
				out.laws.K2 = { pass: sib.length === 0, source: 'UJG Graph', expected: `no transition of ${m.siblings.join(', ')}`, actual: sib.length ? sib.map(t => `${t.transition} (${t.evidence})`).join('; ') : 'none' }
			}
			// K3: the source State resumes (the user is at it again).
			if (c.laws.includes('K3')) {
				const k3 = m.k3
				const P = C.probes[k3.within]
				const sc = k3.basis === 'resume' ? reachScope : scope
				if (!tookIt) out.laws.K3 = { pass: null, source: k3.law, expected: `focus inside ${k3.within}`, actual: 'not evaluated: the transition was not taken' }
				else {
					const inside = await isWithin(page, P.locator, sc)
					out.laws.K3 = { pass: k3.law === 'UX' ? null : inside, observedInside: inside, source: k3.law, expected: `user at ${k3.sourceState}${sc ? ` (${sc.key})` : ''}: focus inside ${P.binding}`, actual: onBody(focus) ? 'body' : `${focus.aria ?? focus.tag}${inside ? ' (inside)' : ' (outside)'}` }
				}
			}
			for (const [law, v] of Object.entries<any>(out.laws)) rec.check({ id: law, source: v.source === 'APG' || v.source === 'UX' ? v.source : 'APG', desc: `${law} ${c.id}`, pass: v.source === 'UX' ? null : v.pass, expected: v.expected, actual: v.actual, law: v.source } as any)
			out.verdict = Object.values<any>(out.laws).some(v => v.pass === false && v.source !== 'UX') ? 'FAIL' : 'PASS'
		} catch (e: any) {
			if (e instanceof Blocked) { out.verdict = 'BLOCKED'; out.why = e.message; rec.blocked(c.id, e.message) }
			else if (e instanceof NotApplicable) { out.verdict = 'N/A'; out.why = e.message; rec.observe('not-applicable', { why: e.message }) }
			else { out.verdict = 'ERROR'; out.why = String(e?.message ?? e).slice(0, 400); throw e }
		} finally {
			if (touched) {
				await page.goto('about:blank').catch(() => {})
				out.fixtures = await fx[C.app.fixtures.check](baseURL).catch((e: any) => ({ ok: false, problems: [String(e)] }))
				await fx[C.app.fixtures.reset](baseURL)
				rec.observe('fixtures-exit-check', out.fixtures)
			}
			st.append(out)
		}
	})
}
