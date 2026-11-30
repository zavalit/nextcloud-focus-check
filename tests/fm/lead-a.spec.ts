// Lead A (plan R5): a dialog opened from a file row menu must return focus to the row's Actions button,
// because the menu item no longer exists [APG dialog]. Prediction: focus ends on body.
// Path: Tab to the row's Actions button → Enter (fresh page, no active row, so L1 cannot take it) →
// arrowTo the item → Space (plan rule for L1) → dialog → close → classify where focus is.
//
// Step 2 conditions on FM-08 (the Move or copy picker): its Close button, Copy and Move. The destination
// for Copy and Move is focus-fixtures/single/ (never a root fixture folder). Escape is not an A condition:
// it does not close the picker while focus is in its filter field (lead L2, tests/fm/lead-l2.spec.ts).
// The step 1.4 escape-middle run stays in results/ as recorded.
//
// FM-06a (Delete) is not listed: the deletion warning (user setting show_dialog_deletion) defaults to
// false (apps/files/lib/Service/UserConfig.php), so menu Delete deletes at once with no dialog (step 1.4).
// The owner dropped FM-06a on 2026-11-30.
// Keyboard input only. Fixtures: Projects/focus-fixtures/, reset before every run; Copy and Move runs
// record the server listing, reset again and then run the exit check.
import { test, expect, press, tabTo, arrowTo, openFiles, waitDialogStable, waitDialogGone, focusedHandle, handleState } from '../support/harness.ts'
// @ts-ignore plain ESM module
import { resetDestructive, exitCheck } from '../../scripts/seed-fixtures.mjs'

const DIR = '/Projects/focus-fixtures'
const DEST = 'single' // a subfolder of DIR
// Rows in DIR, sorted (folders first): single, alpha, bravo, charlie, delta, echo. After charlie.txt is
// moved away, "the next row" is delta.txt.
const NEXT_ROW = 'delta.txt'
const CASES = [
	{ caseId: 'FM-08', condition: 'close-button-middle', file: 'charlie.txt', item: /^Move or copy/, close: 'close-button' },
	{ caseId: 'FM-08', condition: 'copy-middle', file: 'charlie.txt', item: /^Move or copy/, close: 'copy' },
	{ caseId: 'FM-08', condition: 'move-middle', file: 'charlie.txt', item: /^Move or copy/, close: 'move' },
] as const

// Read-only: where in the file list is focus? (row by its data-cy name; the list itself)
const locate = () => {
	const a = document.activeElement as HTMLElement | null
	const row = a?.closest?.('[data-cy-files-list-row-name]')
	const inList = !!a?.closest?.('[data-cy-files-list], .files-list')
	return {
		row: row?.getAttribute('data-cy-files-list-row-name') ?? null,
		isRowElement: !!row && row === a,
		isList: !!a && !row && inList && a.matches('[data-cy-files-list], .files-list, .files-list__table, table, tbody'),
		inList,
	}
}

for (const c of CASES) {
	test(`${c.caseId} ${c.condition}`, async ({ page, startRun, baseURL }) => {
		const reset = await resetDestructive(baseURL)
		const rec = await startRun(c.caseId, c.condition, { lead: 'A', file: `${DIR}/${c.file}`, item: String(c.item), destination: c.close === 'close-button' ? null : `${DIR}/${DEST}` })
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
				// Open the destination folder in the picker (Enter on its row), then its Copy or Move button.
				const d = await tabTo(page, rec, new RegExp(`^${DEST}\\b`), { max: 30 })
				if (!d.found) return rec.blocked('A-reach-destination', `tabTo did not reach the ${DEST} row in the picker (${d.stopped ?? 'max presses'})`)
				await press(page, rec, 'Enter')
				const btn = new RegExp(`^${c.close === 'copy' ? 'Copy' : 'Move'} to ${DEST}$`)
				// Read-only wait until the picker shows the destination's button (it loads the folder first).
				const shown = await page.getByRole('button', { name: btn }).waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false)
				await rec.checkpoint('picker-in-destination')
				if (!shown) return rec.blocked('A-picker-destination', `no button ${btn} after Enter on the ${DEST} row`)
				const b = await tabTo(page, rec, btn, { max: 30 })
				if (!b.found) return rec.blocked('A-reach-button', `tabTo did not reach ${btn} (${b.stopped ?? 'max presses'})`)
				await press(page, rec, 'Enter')
			}
			const gone = await waitDialogGone(page, rec, { settleMs: c.close === 'close-button' ? 1000 : 1500 })
			const after = await rec.checkpoint('after-close')
			if (!gone.gone) {
				rec.observe('A-dialog-not-closed', { close: c.close, active: after.active })
				return rec.blocked('A-return-focus', `the dialog did not close after ${c.close}, so return focus cannot be judged`)
			}

			const inv = await handleState(invoker)
			const loc = await page.evaluate(locate)
			const a = after.active
			const onBody = !a || a.tag === 'body' || a.tag === 'html'
			if (c.close !== 'move') {
				// Plan R5, A, Cancel/Escape/Copy: Actions button → PASS; body or nowhere → FAIL; else INCONCLUSIVE.
				rec.check({
					id: 'A-return-focus', source: 'APG',
					desc: 'after the dialog closes, focus is on the row Actions button (the menu item no longer exists)',
					pass: inv.focused ? true : onBody ? false : null,
					inconclusive: !inv.focused && !onBody ? true : undefined,
					expected: 'row Actions button (invoker handle)', actual: a, where: loc, invoker: inv, dialogGone: gone.gone,
				})
			} else {
				// Plan R5, A, Move (the row is removed): the next row (the row element or a control in it) or the
				// file list itself → PASS; body or nowhere → FAIL; anything else → INCONCLUSIVE. charlie.txt is
				// not the last row, so "the previous row" does not apply, and the folder is not emptied.
				const ok = loc.row === NEXT_ROW || loc.isList
				rec.check({
					id: 'A-move-focus', source: 'APG',
					desc: `after Move removes the row, focus is on the next row (${NEXT_ROW}) or the file list`,
					pass: ok ? true : onBody ? false : null,
					inconclusive: !ok && !onBody ? true : undefined,
					expected: `${NEXT_ROW} row or the file list`, actual: a, where: loc, invoker: inv, dialogGone: gone.gone,
				})
			}
		} finally {
			if (c.close === 'copy' || c.close === 'move') {
				// Evidence that the action ran: the server listing before the reset (the exit check reports
				// the differences). Then reset, because the fixtures were changed on purpose.
				const done = await exitCheck(baseURL)
				rec.observe('A-server-after-action', { destructive: done.destructive, problems: done.problems })
				await resetDestructive(baseURL)
			}
			const fx = await exitCheck(baseURL)
			rec.observe('fixtures-after', { ok: fx.ok, problems: fx.problems })
			expect.soft(fx.ok, `fixtures unchanged after the run: ${fx.problems.join('; ')}`).toBe(true)
		}
	})
}
