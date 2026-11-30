#!/usr/bin/env node
// Summarize every run under results/raw/ into results/summary.json and results/matrix.md (plan §6).
// Analysis reads these summaries, never the raw JSONL.
//
// Cell = case × condition × version × browser × motion. Classification (plan §4):
//   PASS          every run meets every APG/WCAG check; at least 3 runs (10 if the cell is listed in
//                 results/suspected.json, i.e. it was ever suspected)
//   FAIL          at least 10 runs and every run violates an APG/WCAG check
//   FLAKY         at least 10 runs and some (not all) runs violate one; the rate is reported
//   SUSPECTED     a violation was seen but there are fewer than 10 runs: re-run before classifying
//   BLOCKED       every run was blocked (reason given)
//   INCONCLUSIVE  a check was marked inconclusive and nothing failed
//   INCOMPLETE    fewer than 3 runs, nothing failed
// UX checks are observations: they never make a cell FAIL.
//
// Passive detectors (tracer) are reported per cell. They are leads, not verdicts:
//   focus-on-body   episodes; "transient" if focus left body within 100 ms, otherwise "persistent"
//   outside-modal   focus outside every open modal, split by the dialog's phase (entering/stable/leaving)
//   late-focus      focus change > 500 ms after the last user input (H12)
//   focused-removed the focused element was removed from the page (H6/H7)
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const rawDir = join(root, 'results/raw')
const suspected = new Set(existsSync(join(root, 'results/suspected.json')) ? JSON.parse(readFileSync(join(root, 'results/suspected.json'), 'utf8')) : [])

const walk = d => !existsSync(d) ? [] : readdirSync(d).flatMap(n => {
	const p = join(d, n)
	return statSync(p).isDirectory() ? walk(p) : n.endsWith('.jsonl') ? [p] : []
})
const median = xs => { const s = xs.filter(x => typeof x === 'number').sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null }
const r1 = x => x == null ? null : Math.round(x * 10) / 10
const phaseOf = transition => {
	const t = (transition ?? []).join(' ')
	return /-leave/.test(t) ? 'leaving' : /-enter/.test(t) ? 'entering' : 'stable'
}
const label = d => d ? (d.name || d.tag) + (d.inDialog ? ' (in dialog)' : '') : 'null'

function summarizeRun(file) {
	const lines = readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l))
	const meta = lines.find(l => l.kind === 'meta')
	const end = lines.find(l => l.kind === 'end')
	const evs = lines.filter(l => l.kind === 'ev')
	const checks = lines.filter(l => l.kind === 'check')
	const observations = lines.filter(l => l.kind === 'observation')

	// Detectors
	const det = evs.filter(e => e.type === 'detector')
	const body = det.filter(d => d.detector === 'focus-on-body')
	const episodes = []
	for (const d of body) {
		if (d.phase === 'start') episodes.push({ t: d.t, sinceInput: d.sinceInput, key: d.lastInput?.key ?? d.lastInput?.kind, duration: null })
		else if (episodes.length && episodes.at(-1).duration === null) Object.assign(episodes.at(-1), { duration: d.duration, then: label(d.el) })
	}
	const detectors = {
		'focus-on-body': {
			transient: episodes.filter(e => e.duration !== null && e.duration < 100).length,
			persistent: episodes.filter(e => e.duration === null || e.duration >= 100).map(e => ({ afterKey: e.key, sinceInput: e.sinceInput, duration: e.duration, then: e.then ?? 'still on body at end' })),
		},
		'outside-modal': det.filter(d => d.detector === 'outside-modal').map(d => ({
			el: label(d.el), phase: d.modals.map(m => phaseOf(m.transition)).join('+'), sinceInput: d.sinceInput,
		})),
		'late-focus': det.filter(d => d.detector === 'late-focus').map(d => ({ el: label(d.target), delay: d.delay, after: d.lastInput?.key ?? d.lastInput?.kind })),
		'focused-removed': det.filter(d => d.detector === 'focused-removed').map(d => ({ removed: label(d.el), activeNow: label(d.activeNow) })),
	}
	const flagCount = detectors['focus-on-body'].persistent.length + detectors['outside-modal'].length
		+ detectors['late-focus'].length + detectors['focused-removed'].length

	// Dialog timings, measured in the page from the key that opened/closed the dialog.
	const keydowns = evs.filter(e => e.type === 'keydown')
	const prevKey = t => [...keydowns].reverse().find(k => k.t <= t)
	const nextKey = t => keydowns.find(k => k.t > t)
	const dialogs = evs.filter(e => e.type === 'dialog-added').map(a => {
		const k = prevKey(a.t)
		const firstIn = evs.find(e => e.type === 'focusin' && e.t >= a.t && e.target?.dialog === a.dialog)
		const removed = evs.find(e => e.type === 'dialog-removed' && e.dialog === a.dialog)
		const closeKey = removed ? prevKey(removed.t) : null
		const focusBack = closeKey ? evs.find(e => e.type === 'focusin' && e.t >= closeKey.t && !e.target?.inDialog) : null
		const nk = k ? nextKey(k.t) : null
		return {
			dialog: a.dialog, name: a.name, vue: a.vue ? `${a.vue.vue2 ? 'Vue 2' : a.vue.vue3 ? 'Vue 3' : '?'} ${a.vue.version ?? ''} (${a.vue.method})`.trim() : null,
			openKey: k?.key, addedAfterKey: k ? r1(a.t - k.t) : null,
			trapFocusAfterKey: k && firstIn ? r1(firstIn.t - k.t) : null, // observed trap activation (first focusin inside)
			openToNextKey: k && nk ? r1(nk.t - k.t) : null, // measured delay for timing conditions
			closeKey: closeKey?.key ?? null,
			focusReturnAfterClose: closeKey && focusBack ? r1(focusBack.t - closeKey.t) : null,
			focusReturnedTo: focusBack ? label(focusBack.target) : null,
			removedAfterClose: closeKey && removed ? r1(removed.t - closeKey.t) : null,
		}
	})

	const scroll = {}
	for (const e of evs.filter(e => e.type === 'scroll')) { const k = e.watched ?? 'other'; scroll[k] = (scroll[k] ?? 0) + 1 }
	const errors = [
		...lines.filter(l => l.kind === 'pageerror').map(l => l.message),
		...lines.filter(l => l.kind === 'console' && l.level === 'error').map(l => l.text),
		...evs.filter(e => e.type === 'page-error').map(e => e.message),
	]
	const warnings = lines.filter(l => l.kind === 'console' && l.level === 'warning').length

	const hard = checks.filter(c => c.source !== 'UX')
	const blocked = checks.find(c => c.blocked)
	const failed = hard.filter(c => c.pass === false)
	const inconclusive = checks.filter(c => c.inconclusive)
	return {
		file: relative(root, file).split(sep).join('/'),
		run: meta.run, caseId: meta.caseId, condition: meta.condition, version: meta.version, browser: meta.browser, motion: meta.motion,
		account: meta.account, browserVersion: meta.browserVersion, startedAt: meta.startedAt,
		harness: { commit: meta.harness?.commit ?? null, content: meta.harness?.contentHash?.sha256?.slice(0, 12) ?? null },
		status: end?.status ?? 'no end line (run aborted)',
		verdict: blocked ? 'BLOCKED' : failed.length ? 'FAIL' : inconclusive.length ? 'INCONCLUSIVE' : 'PASS',
		blockedReason: blocked?.blocked ?? null,
		checks: checks.map(c => ({ id: c.id, source: c.source, pass: c.pass, ...(c.source === 'UX' ? { actual: c.actual, matchesPrediction: c.matchesPrediction } : {}) })),
		failedChecks: failed.map(c => c.id),
		observations: observations.map(({ kind, ...o }) => o),
		detectors, flagCount, dialogs, scroll, errors, warnings,
		trapStackMax: Math.max(0, ...evs.filter(e => e.type === 'trap-stack').map(e => e.length ?? 0)),
	}
}

const runs = walk(rawDir).sort().map(summarizeRun)
const cellKey = r => [r.caseId, r.condition, r.version, r.browser, r.motion].join(' | ')
const cells = new Map()
for (const r of runs) { if (!cells.has(cellKey(r))) cells.set(cellKey(r), []); cells.get(cellKey(r)).push(r) }

function classify(key, rs) {
	const n = rs.length
	const failing = rs.filter(r => r.verdict === 'FAIL').length
	if (rs.every(r => r.verdict === 'BLOCKED')) return { result: 'BLOCKED', note: rs[0].blockedReason }
	if (failing === 0) {
		if (rs.some(r => r.verdict === 'INCONCLUSIVE')) return { result: 'INCONCLUSIVE' }
		const need = suspected.has(key) ? 10 : 3
		return n >= need ? { result: 'PASS' } : { result: suspected.has(key) ? 'SUSPECTED' : 'INCOMPLETE', note: `${n}/${need} runs` }
	}
	if (n < 10) return { result: 'SUSPECTED', note: `${failing}/${n} runs violate; re-run to ≥10` }
	return failing === n ? { result: 'FAIL', note: `${failing}/${n}` } : { result: 'FLAKY', note: `${failing}/${n} (${Math.round(100 * failing / n)}%)` }
}

const tally = xs => { const m = {}; for (const x of xs) { const k = typeof x === 'string' ? x : JSON.stringify(x); m[k] = (m[k] ?? 0) + 1 } return m }
const summaryCells = [...cells].map(([key, rs]) => {
	const [caseId, condition, version, browser, motion] = key.split(' | ')
	const checkIds = [...new Set(rs.flatMap(r => r.checks.map(c => c.id)))]
	const checks = checkIds.map(id => {
		const cs = rs.map(r => r.checks.find(c => c.id === id)).filter(Boolean)
		const src = cs[0].source
		return src === 'UX'
			? { id, source: src, values: tally(cs.map(c => c.actual ?? null)), matchesPrediction: tally(cs.map(c => String(c.matchesPrediction))) }
			: { id, source: src, passed: cs.filter(c => c.pass === true).length, failed: cs.filter(c => c.pass === false).length, of: cs.length }
	})
	const obsIds = [...new Set(rs.flatMap(r => r.observations.map(o => o.id)))]
	const observations = Object.fromEntries(obsIds.map(id => [id, tally(rs.map(r => {
		const { id: _, ...o } = r.observations.find(x => x.id === id) ?? {}
		return o
	}))]))
	const det = {
		'focus-on-body (persistent)': tally(rs.flatMap(r => r.detectors['focus-on-body'].persistent.map(p => `after ${p.afterKey}: ${p.duration ?? '∞'} ms, then ${p.then}`))),
		'focus-on-body (transient <100 ms)': rs.reduce((s, r) => s + r.detectors['focus-on-body'].transient, 0),
		'outside-modal': tally(rs.flatMap(r => r.detectors['outside-modal'].map(o => `${o.el} while dialog ${o.phase}`))),
		'late-focus': tally(rs.flatMap(r => r.detectors['late-focus'].map(o => `${o.el} after ${o.after}`))),
		'focused-removed': tally(rs.flatMap(r => r.detectors['focused-removed'].map(o => `${o.removed} → ${o.activeNow}`))),
	}
	const allDialogs = rs.flatMap(r => r.dialogs)
	const timing = {
		addedAfterKey: median(allDialogs.map(d => d.addedAfterKey)),
		trapFocusAfterKey: median(allDialogs.map(d => d.trapFocusAfterKey)),
		focusReturnAfterClose: median(allDialogs.map(d => d.focusReturnAfterClose)),
		removedAfterClose: median(allDialogs.map(d => d.removedAfterClose)),
	}
	return {
		key, caseId, condition, version, browser, motion, runs: rs.length, ...classify(key, rs),
		harness: tally(rs.map(r => `${r.harness.commit?.slice(0, 10) ?? 'no-commit'}+${r.harness.content}`)),
		browserVersion: [...new Set(rs.map(r => r.browserVersion))],
		checks, observations, detectors: det,
		flaggedRuns: rs.filter(r => r.flagCount > 0).length,
		dialogVue: tally(allDialogs.map(d => `${d.name}: ${d.vue}`)),
		focusReturnedTo: tally(allDialogs.map(d => `${d.closeKey} → ${d.focusReturnedTo}`)),
		timingMedianMs: timing,
		scroll: rs.reduce((acc, r) => { for (const [k, v] of Object.entries(r.scroll)) acc[k] = (acc[k] ?? 0) + v; return acc }, {}),
		trapStackMax: Math.max(...rs.map(r => r.trapStackMax)),
		errors: tally(rs.flatMap(r => r.errors.map(e => e.slice(0, 160)))),
		consoleWarnings: rs.reduce((s, r) => s + r.warnings, 0),
		runFiles: rs.map(r => `${r.run}: ${r.verdict}${r.failedChecks.length ? ' ' + r.failedChecks.join(',') : ''}`),
	}
})

const harnesses = [...new Set(runs.map(r => `${r.harness.commit ?? 'no-commit'} + content ${r.harness.content}`))]
const summary = { generatedAt: new Date().toISOString(), totalRuns: runs.length, harnesses, cells: summaryCells, runs }
writeFileSync(join(root, 'results/summary.json'), JSON.stringify(summary, null, 2) + '\n')

// ---- matrix.md ---------------------------------------------------------------------------------
const fmtTally = t => Object.entries(t).map(([k, v]) => `${k} ×${v}`).join('; ') || '–'
const md = []
md.push('# Results matrix', '')
md.push(`Generated ${summary.generatedAt} by \`scripts/summarize.mjs\` from ${runs.length} runs in \`results/raw/\`. Harness: ${harnesses.map(h => `\`${h}\``).join(', ') || '–'}.`, '')
md.push('Result rules: plan §4 (header of `scripts/summarize.mjs`). Only APG/WCAG checks decide PASS/FAIL; UX checks are observations. Detector flags are leads, not verdicts.', '')
md.push('| Case | Condition | NC | Browser | Motion | Runs | Result | Failing APG/WCAG checks | Runs with detector flags | Errors |')
md.push('|---|---|---|---|---|---|---|---|---|---|')
for (const c of summaryCells) {
	const failing = c.checks.filter(x => x.source !== 'UX' && x.failed).map(x => `${x.id} [${x.source}] ${x.failed}/${x.of}`).join('<br>') || '–'
	md.push(`| ${c.caseId} | ${c.condition} | ${c.version} | ${c.browser} | ${c.motion} | ${c.runs} | **${c.result}**${c.note ? ` (${c.note})` : ''} | ${failing} | ${c.flaggedRuns}/${c.runs} | ${Object.values(c.errors).reduce((a, b) => a + b, 0)} |`)
}
md.push('', '## Cell details', '')
for (const c of summaryCells) {
	md.push(`### ${c.key} — ${c.result}`, '')
	md.push(`- Browser ${c.browserVersion.join(', ')}; harness ${fmtTally(c.harness)}; runs: ${c.runFiles.join(', ')}`)
	md.push(`- APG/WCAG checks: ${c.checks.filter(x => x.source !== 'UX').map(x => `${x.id} [${x.source}] ${x.passed}/${x.of}`).join('; ')}`)
	for (const x of c.checks.filter(x => x.source === 'UX')) md.push(`- UX ${x.id}: ${fmtTally(x.values)} (matches prediction: ${fmtTally(x.matchesPrediction)})`)
	for (const [id, t] of Object.entries(c.observations)) md.push(`- Observation ${id}: ${fmtTally(t)}`)
	md.push(`- Dialogs (runtime Vue): ${fmtTally(c.dialogVue)}`)
	md.push(`- Focus return (close key → first focus outside the dialog): ${fmtTally(c.focusReturnedTo)}`)
	md.push(`- Timing medians (ms, in-page): ${Object.entries(c.timingMedianMs).map(([k, v]) => `${k} ${v ?? '–'}`).join(', ')}`)
	md.push(`- Detectors: ${Object.entries(c.detectors).map(([k, v]) => `**${k}**: ${typeof v === 'number' ? v : fmtTally(v)}`).join(' · ')}`)
	md.push(`- Scroll events by container: ${fmtTally(c.scroll)} · trap stack max ${c.trapStackMax} · errors: ${fmtTally(c.errors)} · console warnings ${c.consoleWarnings}`, '')
}
writeFileSync(join(root, 'results/matrix.md'), md.join('\n') + '\n')
console.log(`summarized ${runs.length} runs into ${summaryCells.length} cells`)
for (const c of summaryCells) console.log(`  ${c.key}: ${c.result}${c.note ? ` (${c.note})` : ''}, flagged runs ${c.flaggedRuns}/${c.runs}`)
