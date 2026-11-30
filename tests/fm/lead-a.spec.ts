// Lead A (plan R5): a dialog opened from a file row menu must return focus to the row's Actions button,
// because the menu item no longer exists [APG dialog]. Prediction: focus ends on body.
// Path: Tab to the row's Actions button → Enter (fresh page, no active row, so L1 cannot take it) →
// arrowTo the item → Space (plan rule for L1) → dialog → close → classify where focus is.
//
// FM-06a (Delete) is not listed: the deletion warning (user setting show_dialog_deletion) defaults to
// false (apps/files/lib/Service/UserConfig.php), so menu Delete deletes at once with no dialog (step 1.4,
// FM-06a r01). Whether to enable the warning for FM-06a is the owner's decision; see STATE.md.
// Keyboard input only. Fixtures: Projects/focus-fixtures/, reset before every run and checked after it.
import { test, expect, press, tabTo, arrowTo, openFiles, waitDialogStable, waitDialogGone, focusedHandle, handleState } from '../support/harness.ts'
// @ts-ignore plain ESM module
import { resetDestructive, exitCheck } from '../../scripts/seed-fixtures.mjs'

const DIR = '/Projects/focus-fixtures'
const CASES = [
	{ caseId: 'FM-08', condition: 'escape-middle', file: 'charlie.txt', item: /^Move or copy/, close: 'escape' },
	{ caseId: 'FM-08', condition: 'close-button-middle', file: 'charlie.txt', item: /^Move or copy/, close: 'close-button' },
] as const

for (const c of CASES) {
	test(`${c.caseId} ${c.condition}`, async ({ page, startRun, baseURL }) => {
		const reset = await resetDestructive(baseURL)
		const rec = await startRun(c.caseId, c.condition, { lead: 'A', file: `${DIR}/${c.file}`, item: String(c.item) })
		rec.observe('fixtures-reset', { ok: reset.check.ok })
		try {
			await openFiles(page, rec, `/apps/files/files?dir=${DIR}`)
			const row = await tabTo(page, rec, new RegExp(c.file.replace('.', '\\.')), { max: 80 })
			if (!row.found) return rec.blocked('A-reach-row', `tabTo did not reach ${c.file} (${row.stopped ?? 'max presses'})`)
			const trig = await tabTo(page, rec, /^Actions$/, { max: 6 })
			if (!trig.found) return rec.blocked('A-reach-actions', 'tabTo did not reach the row Actions button')
			const invoker = await focusedHandle(page)
			await rec.checkpoint('invoker-focused')

			await press(page, rec, 'Enter')
			const it = await arrowTo(page, rec, c.item)
			if (!it.found) return rec.blocked('A-reach-item', `arrowTo did not reach ${c.item} (${it.stopped ?? 'max presses'})`)
			await press(page, rec, 'Space')
			const st = await waitDialogStable(page, rec, 10_000) // the picker loads its folder list first
			if (!st.stable) return rec.blocked('A-dialog', `no stable dialog after Space on ${c.item}`)
			const open = await rec.checkpoint('dialog-stable')
			rec.observe('A-dialog-identity', { dialogs: open.dialogs.filter((d: any) => d.visible).map((d: any) => ({ name: d.name, role: d.role, vue: d.vue })) })
			rec.check({ id: 'A-initial-focus-inside', source: 'APG', desc: 'when the dialog is stable, focus is inside it', pass: !!open.active?.inDialog, actual: open.active })

			if (c.close === 'close-button') {
				const r = await tabTo(page, rec, /^Close$/i, { max: 30 })
				if (!r.found) return rec.blocked('A-reach-close', `tabTo did not reach the dialog's Close button (${r.stopped ?? 'max presses'})`)
				await press(page, rec, 'Enter') // inside a modal, Files' hotkeys ignore Enter
			} else {
				await press(page, rec, 'Escape')
			}
			const gone = await waitDialogGone(page, rec)
			const after = await rec.checkpoint('after-close')
			if (!gone.gone) {
				// Not lead A's question. Recorded for STATE.md as a lead, not classified here (plan rules).
				rec.observe('A-dialog-not-closed', { close: c.close, active: after.active })
				return rec.blocked('A-return-focus', `the dialog did not close after ${c.close}, so return focus cannot be judged`)
			}

			// Classification fixed in plan R5: Actions button → PASS; body or nowhere → FAIL; else INCONCLUSIVE.
			const inv = await handleState(invoker)
			const a = after.active
			const onBody = !a || a.tag === 'body' || a.tag === 'html'
			rec.check({
				id: 'A-return-focus', source: 'APG',
				desc: 'after the dialog closes, focus is on the row Actions button (the menu item no longer exists)',
				pass: inv.focused ? true : onBody ? false : null,
				inconclusive: !inv.focused && !onBody ? true : undefined,
				expected: 'row Actions button (invoker handle)', actual: a, invoker: inv, dialogGone: gone.gone,
			})
		} finally {
			const fx = await exitCheck(baseURL)
			rec.observe('fixtures-after', { ok: fx.ok, problems: fx.problems })
			expect.soft(fx.ok, `fixtures unchanged after the run: ${fx.problems.join('; ')}`).toBe(true)
		}
	})
}
