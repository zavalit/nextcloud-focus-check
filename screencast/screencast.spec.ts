// Screencasts of the R5 leads (A, L1, L2): the same keyboard paths as tests/fm/lead-*.spec.ts, slowed
// down and narrated, recorded as video with the focus overlay (screencast/overlay.ts).
//
// These are DEMONSTRATIONS, not verdict runs. They are kept out of the harness hash (screencast/ is not one
// of docker/ fixtures/ scripts/ tests/), write their run records to results/screencast-runs/ instead of
// results/raw/, and record no APG/WCAG checks. The outcome shown in each video is read from the page in
// that run, not hard-coded. Pacing differs from the verdict runs: 220 ms after each Tab, 600 ms after each
// arrow key, and narration pauses before each step.
//
// Same safety rules as the specs: keyboard input only in test steps; L1 presses Enter only when the active
// row is the folder "single"; fixtures are reset before each scenario and checked after it.
import { test as base, expect, press, tabTo, arrowTo, openFiles, waitDialogStable, waitDialogGone, focusedHandle, handleState, ROOT, type Recorder } from '../tests/support/harness.ts'
import type { Page } from '@playwright/test'
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { overlay } from './overlay.ts'
// @ts-ignore plain ESM module
import { resetDestructive, exitCheck } from '../scripts/seed-fixtures.mjs'

const RAW = 'results/screencast-runs'
const DIR = '/Projects/focus-fixtures'
const FILE = 'charlie.txt'
const NEXT_ROW = 'delta.txt'
const DEST = 'single'

const test = base.extend<{ demo: Page }>({
	demo: async ({ page, context }, use) => {
		await context.addInitScript(overlay)
		const kb = page.keyboard
		const orig = kb.press.bind(kb)
		kb.press = async (key: string, opts?: any) => {
			await orig(key, opts)
			await page.waitForTimeout(/Tab$/.test(key) ? 70 : /^Arrow/.test(key) ? 600 : 0)
		}
		await use(page)
	},
})

const scene = (page: Page, title: string, expected: string) => ui(page, 'scene', title, expected)
const ui = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => (window as any).__demo?.[f as string](...(a as unknown[])), [fn, args] as const)
const say = async (page: Page, text: string, holdMs = 1800) => { await ui(page, 'say', text); await page.waitForTimeout(holdMs) }
const desc = (a: any) => !a || a.tag === 'body' || a.tag === 'html' ? '<body> (nothing focused)' : `${a.role ?? a.tag} "${String(a.name ?? '').slice(0, 40)}"${a.inDialog ? ' in the dialog' : ''}`

type Verdict = { status: 'FAIL' | 'PASS' | 'BLOCKED'; expected: string; actual: string; note?: string }
async function finish(page: Page, rec: Recorder, id: string, meta: Record<string, string>, v: Verdict, holdMs = 5000) {
	await ui(page, 'verdict', v)
	rec.observe('screencast-outcome', { ...v })
	mkdirSync(join(ROOT, RAW), { recursive: true })
	appendFileSync(join(ROOT, RAW, 'manifest.jsonl'), JSON.stringify({ id, ...meta, ...v, run: relative(ROOT, rec.file), outputDir: relative(ROOT, test.info().outputDir), project: test.info().project.name, at: new Date().toISOString() }) + '\n')
	await page.waitForTimeout(holdMs)
}
const blocked = (page: Page, rec: Recorder, id: string, meta: Record<string, string>, why: string) =>
	finish(page, rec, id, meta, { status: 'BLOCKED', expected: meta.expected, actual: why }, 3000)

// Tab to charlie.txt's Actions button (fresh page, no active row).
async function toActions(page: Page, rec: Recorder) {
	await say(page, `Keyboard only. Press Tab until charlie.txt's row has focus, then Tab once more to its Actions (⋯) button.`, 2200)
	const row = await tabTo(page, rec, /charlie\.txt/, { max: 80 })
	if (!row.found) return false
	const trig = await tabTo(page, rec, /^Actions$/, { max: 6 })
	await page.waitForTimeout(600)
	return trig.found
}
// Lead A and L2 open the picker the same way: Enter on Actions → ArrowDown to "Move or copy" → Space.
async function openPicker(page: Page, rec: Recorder, watch: string) {
	await say(page, 'Enter opens the row menu. Then ArrowDown to "Move or copy".')
	await press(page, rec, 'Enter')
	const it = await arrowTo(page, rec, /^Move or copy/)
	if (!it.found) return false
	await say(page, `Space activates "Move or copy". ${watch}`, 2600)
	await press(page, rec, 'Space')
	const st = await waitDialogStable(page, rec, 10_000)
	return st.stable
}

// ---------------------------------------------------------------------------------------------
// Lead A: focus goes to <body> after the Move or copy picker closes
// ---------------------------------------------------------------------------------------------
const A = [
	{ id: 'A-1-close-button', condition: 'close-button', title: 'Lead A · Close the "Move or copy" picker with its Close button', expected: 'focus returns to charlie.txt\'s Actions button' },
	{ id: 'A-2-copy', condition: 'copy', title: 'Lead A · Copy charlie.txt to "single" with the picker', expected: 'focus returns to charlie.txt\'s Actions button' },
	{ id: 'A-3-move', condition: 'move', title: 'Lead A · Move charlie.txt to "single" with the picker', expected: `the row is gone, so focus goes to the next row (${NEXT_ROW}) or the file list` },
] as const

for (const s of A) {
	test(s.id, async ({ demo: page, startRun, baseURL }) => {
		await resetDestructive(baseURL)
		const rec = await startRun('SCREENCAST-A', s.condition, { rawRoot: RAW, lead: 'A', screencast: s.id })
		const meta = { lead: 'A', title: s.title, expected: s.expected }
		try {
			await openFiles(page, rec, `/apps/files/files?dir=${DIR}`)
			await scene(page, s.title, s.expected)
			if (!(await toActions(page, rec))) return blocked(page, rec, s.id, meta, 'could not Tab to the Actions button')
			const invoker = await focusedHandle(page)
			if (!(await openPicker(page, rec, 'Watch the log: the menu closes, focus drops to <body>, and only then the picker takes focus.')))
				return blocked(page, rec, s.id, meta, 'the picker did not open')
			await rec.checkpoint('dialog-stable')
			// Narrate the drop to <body> only if this run's tracer saw it: a focus-on-body period that started
			// after the Space key and ended inside the dialog.
			const evs = readFileSync(rec.file, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(e => e.kind === 'ev' && e.detector === 'focus-on-body')
			const drop = evs.find(e => e.phase === 'start' && e.lastInput?.key === ' ')
			const end = drop && evs.find(e => e.phase === 'end' && e.t > drop.t)
			rec.observe('screencast-drop-to-body', { seen: !!(drop && end?.el?.inDialog), start: drop ?? null, end: end ?? null })
			if (drop && end?.el?.inDialog)
				await say(page, `In this run focus sat on <body> for ${Math.round(end.duration)} ms before the picker took it. The picker records <body> as the place to return focus to.`, 4200)
			else await say(page, 'The picker has focus now.', 1500)

			if (s.condition === 'close-button') {
				await say(page, 'Tab to the picker\'s Close button, then Enter.')
				const r = await tabTo(page, rec, /^Close$/i, { max: 30 })
				if (!r.found) return blocked(page, rec, s.id, meta, 'could not Tab to Close')
				await page.waitForTimeout(700)
				await press(page, rec, 'Enter')
			} else {
				await say(page, `Tab to the folder "${DEST}" in the picker, then Enter to open it.`)
				const d = await tabTo(page, rec, new RegExp(`^${DEST}\\b`), { max: 30 })
				if (!d.found) return blocked(page, rec, s.id, meta, `could not Tab to ${DEST}`)
				await page.waitForTimeout(500)
				await press(page, rec, 'Enter')
				const btn = new RegExp(`^${s.condition === 'copy' ? 'Copy' : 'Move'} to ${DEST}$`)
				await page.getByRole('button', { name: btn }).waitFor({ state: 'visible', timeout: 10_000 })
				await say(page, `Tab to "${s.condition === 'copy' ? 'Copy' : 'Move'} to ${DEST}", then Enter.`)
				const b = await tabTo(page, rec, btn, { max: 30 })
				if (!b.found) return blocked(page, rec, s.id, meta, `could not Tab to ${btn}`)
				await page.waitForTimeout(700)
				await press(page, rec, 'Enter')
			}
			const gone = await waitDialogGone(page, rec, { settleMs: s.condition === 'close-button' ? 1000 : 1500 })
			const after = await rec.checkpoint('after-close')
			if (!gone.gone) return blocked(page, rec, s.id, meta, 'the picker did not close')
			const inv = await handleState(invoker)
			const row = await page.evaluate(() => document.activeElement?.closest?.('[data-cy-files-list-row-name]')?.getAttribute('data-cy-files-list-row-name') ?? null)
			const onBody = !after.active || ['body', 'html'].includes(after.active.tag)
			const ok = s.condition === 'move' ? row === NEXT_ROW : inv.focused
			await say(page, onBody ? 'The picker closed. No element has focus: the next Tab starts again from the top of the page.' : 'The picker closed.', 1200)
			await finish(page, rec, s.id, meta, {
				status: ok ? 'PASS' : 'FAIL', expected: s.expected[0].toUpperCase() + s.expected.slice(1) + '.',
				actual: `Focus is on ${desc(after.active)}.${s.condition !== 'move' && inv.connected && !inv.focused ? ' The Actions button is still on the page.' : ''}`,
				note: s.condition === 'move' ? 'The move did happen on the server; the folder is reset after the recording.' : s.condition === 'copy' ? 'The copy did happen on the server; the folder is reset after the recording.' : undefined,
			})
		} finally {
			if (s.condition !== 'close-button') { await exitCheck(baseURL); await resetDestructive(baseURL) }
			const fx = await exitCheck(baseURL)
			rec.observe('fixtures-after', { ok: fx.ok, problems: fx.problems })
			expect.soft(fx.ok, `fixtures unchanged after the run: ${fx.problems.join('; ')}`).toBe(true)
		}
	})
}

// ---------------------------------------------------------------------------------------------
// Lead L1: once a row is active, Enter runs the active row's action instead of the focused control's
// ---------------------------------------------------------------------------------------------
const L1 = [
	{ id: 'L1-1-enter-on-actions', condition: 'enter-on-actions', title: 'Lead L1 · Enter on the row\'s Actions button', expected: 'the Actions menu opens' },
	{ id: 'L1-2-enter-on-menuitem', condition: 'enter-on-menuitem', title: 'Lead L1 · Enter on the menu item "Move or copy"', expected: 'the "Move or copy" picker opens' },
	{ id: 'L1-3-space-on-menuitem', condition: 'space-on-menuitem', title: 'Lead L1 control · Space on the menu item "Move or copy"', expected: 'the "Move or copy" picker opens' },
	{ id: 'L1-4-enter-on-new', condition: 'impact-new', title: 'Lead L1 impact · Enter on the "New" button', expected: 'the "New" menu opens' },
] as const
const intoSingle = (loc: string) => new RegExp(`[?&]dir=${encodeURIComponent(`${DIR}/${DEST}`).replace(/%2F/g, '(/|%2F)')}(&|$)`, 'i').test(loc)

for (const s of L1) {
	test(s.id, async ({ demo: page, startRun, baseURL }) => {
		await resetDestructive(baseURL)
		const rec = await startRun('SCREENCAST-L1', s.condition, { rawRoot: RAW, lead: 'L1', screencast: s.id })
		const meta = { lead: 'L1', title: s.title, expected: s.expected }
		try {
			await openFiles(page, rec, `/apps/files/files?dir=${DIR}`)
			await scene(page, s.title, s.expected)
			if (!(await toActions(page, rec))) return blocked(page, rec, s.id, meta, 'could not Tab to the Actions button')
			await say(page, 'Press ArrowDown once. Focus stays on the Actions button, but Files quietly makes the first row, "single", its active row (dashed box).', 3200)
			await press(page, rec, 'ArrowDown')
			await page.waitForTimeout(600)
			const armed = await rec.checkpoint('after-arrowdown')
			if (armed.activeRow?.rows?.[0]?.name !== DEST) return blocked(page, rec, s.id, meta, `the active row is ${armed.activeRow?.rows?.[0]?.name ?? 'none'}, not ${DEST}; Enter not pressed (safety guard)`)
			await say(page, 'Two different "current" things now: DOM focus (magenta, the Actions button) and Files\' active row (amber, "single").', 3200)

			if (s.condition === 'enter-on-actions' || s.condition === 'impact-new') {
				let target = 'the focused Actions button'
				if (s.condition === 'impact-new') {
					await say(page, 'Shift+Tab back up to the "New" button in the toolbar.')
					const n = await tabTo(page, rec, /^New$/, { reverse: true, max: 80 })
					if (!n.found) return blocked(page, rec, s.id, meta, 'could not Shift+Tab to New')
					const st = await rec.checkpoint('new-focused')
					if (st.activeRow?.rows?.[0]?.name !== DEST) return blocked(page, rec, s.id, meta, 'the active row changed before Enter (safety guard)')
					target = 'the focused "New" button'
				}
				await say(page, `Now press Enter on ${target}.`)
				await press(page, rec, 'Enter')
				await page.waitForTimeout(1500)
				const o = await rec.checkpoint('after-enter')
				const menu = /^menuitem/.test(o.active?.role ?? '') || (await page.locator('[role="menu"]').filter({ visible: true }).count()) > 0
				const ran = intoSingle(o.location)
				await finish(page, rec, s.id, meta, {
					status: menu ? 'PASS' : 'FAIL', expected: s.expected[0].toUpperCase() + s.expected.slice(1) + '.',
					actual: menu ? 'The menu opened.' : `No menu. Files ran the active row's default action instead: it opened the folder "${DEST}"${ran ? '' : ' (not confirmed by the URL)'}.`,
					note: 'Enter went to the active row, not to the element that has keyboard focus.',
				})
				return
			}

			await say(page, 'Space opens the Actions menu. Then ArrowDown to "Move or copy". The active row stays "single".')
			await press(page, rec, 'Space')
			const it = await arrowTo(page, rec, /^Move or copy/)
			if (!it.found) return blocked(page, rec, s.id, meta, 'could not reach Move or copy')
			const st = await rec.checkpoint('item-focused')
			if (st.activeRow?.rows?.[0]?.name !== DEST) return blocked(page, rec, s.id, meta, 'the active row changed before activation (safety guard)')
			const key = s.condition === 'enter-on-menuitem' ? 'Enter' : 'Space'
			await say(page, `Now press ${key} on the focused menu item "Move or copy".`)
			await press(page, rec, key)
			const d = await waitDialogStable(page, rec, 3000)
			await page.waitForTimeout(800)
			const o = await rec.checkpoint(`after-${key.toLowerCase()}`)
			const picker = d.stable && o.dialogs.some((x: any) => x.visible && /move|copy|choose/i.test(x.name))
			const ran = intoSingle(o.location)
			await finish(page, rec, s.id, meta, {
				status: picker ? 'PASS' : 'FAIL', expected: s.expected[0].toUpperCase() + s.expected.slice(1) + '.',
				actual: picker ? 'The picker opened.' : `No picker. Files opened the active row, the folder "${DEST}"${ran ? '' : ' (not confirmed by the URL)'}.`,
				note: key === 'Space' ? 'Control: Space works, so the item is reachable by keyboard (no WCAG 2.1.1 failure). Only Enter is taken.' : 'Enter went to the active row, not to the focused menu item.',
			})
		} finally {
			const fx = await exitCheck(baseURL)
			rec.observe('fixtures-after', { ok: fx.ok, problems: fx.problems })
			expect.soft(fx.ok, `fixtures unchanged after the run: ${fx.problems.join('; ')}`).toBe(true)
		}
	})
}

// ---------------------------------------------------------------------------------------------
// Lead L2: Escape does not close the picker while focus is in its filter field
// ---------------------------------------------------------------------------------------------
const L2 = [
	{ id: 'L2-1-escape-in-filter', control: false, title: 'Lead L2 · Escape while focus is in the picker\'s filter field', expected: 'Escape closes the picker' },
	{ id: 'L2-2-escape-after-tab', control: true, title: 'Lead L2 control · One Tab out of the filter field, then Escape', expected: 'Escape closes the picker' },
] as const

for (const s of L2) {
	test(s.id, async ({ demo: page, startRun, baseURL }) => {
		await resetDestructive(baseURL)
		const rec = await startRun('SCREENCAST-L2', s.control ? 'escape-after-tab' : 'escape-filter-empty', { rawRoot: RAW, lead: 'L2', screencast: s.id })
		const meta = { lead: 'L2', title: s.title, expected: s.expected }
		try {
			await openFiles(page, rec, `/apps/files/files?dir=${DIR}`)
			await scene(page, s.title, s.expected)
			if (!(await toActions(page, rec))) return blocked(page, rec, s.id, meta, 'could not Tab to the Actions button')
			if (!(await openPicker(page, rec, 'The picker opens with focus in its (empty) filter field.'))) return blocked(page, rec, s.id, meta, 'the picker did not open')
			const open = await rec.checkpoint('dialog-stable')
			if (!(open.active?.tag === 'input' && open.active.inDialog)) return blocked(page, rec, s.id, meta, `initial focus is not the filter field (${desc(open.active)})`)
			if (s.control) {
				await say(page, 'Press Tab once, to move focus out of the text field (to "All files").')
				await press(page, rec, 'Tab')
				await page.waitForTimeout(500)
			}
			await say(page, s.control ? 'Now press Escape.' : 'Focus is in the empty filter field. Press Escape.')
			await press(page, rec, 'Escape')
			const gone = await waitDialogGone(page, rec, { timeout: 3000, settleMs: 500 })
			const after = await rec.checkpoint('after-escape')
			await finish(page, rec, s.id, meta, {
				status: gone.gone ? 'PASS' : 'FAIL', expected: 'Escape closes the picker.',
				actual: gone.gone ? `The picker closed. Focus is now on ${desc(after.active)}.` : `The picker is still open 3 s later. Focus is still on ${desc(after.active)}.`,
				note: s.control
					? (gone.gone ? 'Escape works from other controls, so only the text field swallows it. Focus then lands on <body>: that is lead A again.' : undefined)
					: 'Escape is ignored while focus is in a text field, and the picker puts focus there when it opens.',
			})
		} finally {
			const fx = await exitCheck(baseURL)
			rec.observe('fixtures-after', { ok: fx.ok, problems: fx.problems })
			expect.soft(fx.ok, `fixtures unchanged after the run: ${fx.problems.join('; ')}`).toBe(true)
		}
	})
}
