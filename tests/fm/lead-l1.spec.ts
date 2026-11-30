// Lead L1 (plan R5): once a file row is active, Enter runs the active row's default action instead of the
// focused control's. Expectation [APG menu button, menu]: Enter on a focused menu button opens its menu;
// Enter on a focused menu item activates that item. Another action, or none: FAIL. If Space does not
// activate the item either: also a WCAG 2.1.1 FAIL.
//
// Common path, all conditions: Tab to charlie.txt's Actions button (fresh page, no active row) → ArrowDown
// on it (the button passes arrows on to the page; with no active row the FIRST row becomes active, which
// in focus-fixtures is the folder "single"). Then, per condition:
//   enter-on-actions   Enter on the same Actions button                    expected: its menu opens
//   enter-on-menuitem  Space opens the menu → arrowTo "Move or copy" → Enter   expected: the picker opens
//   space-on-menuitem  the same, with Space on the item (control, WCAG 2.1.1)  expected: the picker opens
//   impact-new         Shift+Tab to "New" → Enter (evidence for L1)          expected: its menu opens
// Prediction: in the three Enter conditions the active row's default action runs (the Files list opens
// the folder "single") instead, 10/10; Space activates the item.
//
// Safety guard (STATE.md incident): Enter is pressed only when the active row is the folder "single". The
// default action of a text file would open it in Text, which locks it; such a run is BLOCKED instead.
// Keyboard input only. Fixtures: Projects/focus-fixtures/, reset before every run, checked after it.
import { test, expect, press, tabTo, arrowTo, openFiles, waitDialogStable, focusedHandle, handleState, type Recorder } from '../support/harness.ts'
import type { Page } from '@playwright/test'
// @ts-ignore plain ESM module
import { resetDestructive, exitCheck } from '../../scripts/seed-fixtures.mjs'

const DIR = '/Projects/focus-fixtures'
const FILE = 'charlie.txt'
const ACTIVE = 'single' // the first row; a folder, so its default action only navigates
const ITEM = /^Move or copy/
const CASES = ['enter-on-actions', 'enter-on-menuitem', 'space-on-menuitem', 'impact-new'] as const

// Wait, then read where the page is: menu open, location, active row, focus (read-only).
async function outcome(page: Page, rec: Recorder, name: string, ms = 1500) {
	await page.waitForTimeout(ms)
	const s = await rec.checkpoint(name)
	const menuVisible = await page.locator('[role="menu"]').filter({ visible: true }).count()
	return {
		menuOpen: /^menuitem/.test(s.active?.role ?? '') || menuVisible > 0,
		menuVisible, location: s.location as string, activeRow: s.activeRow, active: s.active,
		dialogs: s.dialogs.filter((d: any) => d.visible).map((d: any) => d.name),
	}
}
const intoActive = (loc: string) => new RegExp(`[?&]dir=${encodeURIComponent(`${DIR}/${ACTIVE}`).replace(/%2F/g, '(/|%2F)')}(&|$)`, 'i').test(loc)

for (const condition of CASES) {
	test(`L1 ${condition}`, async ({ page, startRun, baseURL }) => {
		const reset = await resetDestructive(baseURL)
		const rec = await startRun('L1', condition, { lead: 'L1', file: `${DIR}/${FILE}`, expectedActiveRow: `${DIR}/${ACTIVE}`, control: condition === 'space-on-menuitem' || undefined, impact: condition === 'impact-new' || undefined })
		rec.observe('fixtures-reset', { ok: reset.check.ok })
		try {
			await openFiles(page, rec, `/apps/files/files?dir=${DIR}`)
			const row = await tabTo(page, rec, /charlie\.txt/, { max: 80 })
			if (!row.found) return rec.blocked('L1-reach-row', `tabTo did not reach ${FILE} (${row.stopped ?? 'max presses'})`)
			const trig = await tabTo(page, rec, /^Actions$/, { max: 6 })
			if (!trig.found) return rec.blocked('L1-reach-actions', 'tabTo did not reach the row Actions button')
			const invoker = await focusedHandle(page)
			const before = await rec.checkpoint('invoker-focused')

			await press(page, rec, 'ArrowDown')
			await page.waitForTimeout(300)
			const armed = await rec.checkpoint('after-arrowdown')
			const focusKept = (await handleState(invoker)).focused
			rec.observe('L1-active-row', { before: before.activeRow, after: armed.activeRow, focusStillOnActions: focusKept, locationBefore: before.location, locationAfter: armed.location })
			const activeName = armed.activeRow?.rows?.[0]?.name ?? null
			if (!activeName) return rec.blocked('L1-no-active-row', 'ArrowDown on the Actions button made no row active')
			if (activeName !== ACTIVE) return rec.blocked('L1-active-row-not-folder', `the active row is ${activeName}, not ${ACTIVE}; Enter not pressed (safety guard)`)
			if (!focusKept) return rec.blocked('L1-focus-moved', `ArrowDown moved focus off the Actions button (to ${armed.active?.tag} "${armed.active?.name}")`)
			const loc0 = armed.location as string

			if (condition === 'enter-on-actions' || condition === 'impact-new') {
				let target = 'the row Actions button'
				if (condition === 'impact-new') {
					const n = await tabTo(page, rec, /^New$/, { reverse: true, max: 80 })
					if (!n.found) return rec.blocked('L1-reach-new', `Shift+Tab did not reach "New" (${n.stopped ?? 'max presses'})`)
					const s = await rec.checkpoint('new-focused')
					if (s.activeRow?.rows?.[0]?.name !== ACTIVE) return rec.blocked('L1-active-row-lost', `the active row changed to ${s.activeRow?.rows?.[0]?.name ?? 'none'} before Enter`)
					target = '"New"'
				}
				await press(page, rec, 'Enter')
				const o = await outcome(page, rec, 'after-enter')
				const ranActive = intoActive(o.location)
				rec.observe('L1-outcome', { ...o, locationBefore: loc0, ranActiveRowDefault: ranActive, matchesPrediction: !o.menuOpen && ranActive })
				rec.check({
					id: condition === 'impact-new' ? 'L1-impact-new-enter-opens-menu' : 'L1-enter-opens-menu', source: 'APG',
					desc: `Enter on ${target} (a menu button) opens its menu`, impact: condition === 'impact-new' || undefined,
					pass: o.menuOpen,
					expected: 'menu open, focus in it', actual: { menuOpen: o.menuOpen, location: o.location, ranActiveRowDefault: ranActive, active: o.active },
				})
				return
			}

			// enter-on-menuitem / space-on-menuitem: open the menu with Space, reach the item, activate it.
			await press(page, rec, 'Space')
			const it = await arrowTo(page, rec, ITEM)
			if (!it.found) return rec.blocked('L1-reach-item', `Space did not open the menu or arrowTo did not reach ${ITEM} (${it.stopped ?? 'max presses'})`)
			const s = await rec.checkpoint('item-focused')
			if (s.activeRow?.rows?.[0]?.name !== ACTIVE) return rec.blocked('L1-active-row-lost', `the active row changed to ${s.activeRow?.rows?.[0]?.name ?? 'none'} before activation`)
			const key = condition === 'enter-on-menuitem' ? 'Enter' : 'Space'
			await press(page, rec, key)
			const st = await waitDialogStable(page, rec, 6000) // the picker loads its folder list first
			const o = await outcome(page, rec, `after-${key.toLowerCase()}`, 300)
			const picker = st.stable && o.dialogs.some((n: string) => /move|copy|choose/i.test(n))
			const ranActive = intoActive(o.location)
			rec.observe('L1-outcome', { ...o, pickerOpen: picker, dialogsStable: st, locationBefore: loc0, ranActiveRowDefault: ranActive, matchesPrediction: key === 'Enter' ? !picker && ranActive : picker })
			rec.check({
				id: key === 'Enter' ? 'L1-enter-activates-item' : 'L1-space-activates-item',
				source: key === 'Enter' ? 'APG' : 'WCAG', ...(key === 'Space' ? { sc: '2.1.1', control: true } : {}),
				desc: `${key} on the focused menu item "Move or copy" activates it (the picker opens)`,
				pass: picker,
				expected: 'Move or copy picker open', actual: { pickerOpen: picker, dialogs: o.dialogs, location: o.location, ranActiveRowDefault: ranActive, active: o.active },
			})
		} finally {
			const fx = await exitCheck(baseURL)
			rec.observe('fixtures-after', { ok: fx.ok, problems: fx.problems })
			expect.soft(fx.ok, `fixtures unchanged after the run: ${fx.problems.join('; ')}`).toBe(true)
		}
	})
}
