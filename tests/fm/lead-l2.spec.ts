// Lead L2 (plan R5): Escape does not close the Move or copy picker while focus is in its filter field.
// Expectation: Escape closes a modal dialog [APG dialog]. With focus in the EMPTY filter field (the
// picker's initial focus), the picker staying open is a FAIL. Prediction: it stays open, 10/10.
// Control (evidence for the root cause, not a separate verdict): one Tab to another picker control,
// then Escape. Prediction: the picker closes.
// The picker is opened exactly as in lead A (tests/fm/lead-a.spec.ts): Tab to charlie.txt's Actions
// button → Enter → arrowTo "Move or copy" → Space. Keyboard input only; nothing is copied or moved.
import { test, expect, press, tabTo, arrowTo, openFiles, waitDialogStable, waitDialogGone } from '../support/harness.ts'
// @ts-ignore plain ESM module
import { resetDestructive, exitCheck } from '../../scripts/seed-fixtures.mjs'

const DIR = '/Projects/focus-fixtures'
const FILE = 'charlie.txt'
const CASES = [
	{ condition: 'escape-filter-empty', control: false },
	{ condition: 'escape-after-tab', control: true },
] as const

for (const c of CASES) {
	test(`L2 ${c.condition}`, async ({ page, startRun, baseURL }) => {
		const reset = await resetDestructive(baseURL)
		const rec = await startRun('L2', c.condition, { lead: 'L2', file: `${DIR}/${FILE}`, surface: 'FM-08 Move or copy picker', control: c.control })
		rec.observe('fixtures-reset', { ok: reset.check.ok })
		try {
			await openFiles(page, rec, `/apps/files/files?dir=${DIR}`)
			const row = await tabTo(page, rec, /charlie\.txt/, { max: 80 })
			if (!row.found) return rec.blocked('L2-reach-row', `tabTo did not reach ${FILE} (${row.stopped ?? 'max presses'})`)
			const trig = await tabTo(page, rec, /^Actions$/, { max: 6 })
			if (!trig.found) return rec.blocked('L2-reach-actions', 'tabTo did not reach the row Actions button')
			await press(page, rec, 'Enter')
			const it = await arrowTo(page, rec, /^Move or copy/)
			if (!it.found) return rec.blocked('L2-reach-item', `arrowTo did not reach Move or copy (${it.stopped ?? 'max presses'})`)
			await press(page, rec, 'Space')
			const st = await waitDialogStable(page, rec, 10_000)
			if (!st.stable) return rec.blocked('L2-dialog', 'no stable picker after Space on Move or copy')
			const open = await rec.checkpoint('dialog-stable')

			// Precondition: focus is in the picker's filter field and the field is empty (read-only).
			const a0 = open.active
			const value = await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.value ?? null)
			const inFilter = a0?.tag === 'input' && !!a0.inDialog && /filter/i.test(a0.name ?? '')
			rec.observe('L2-initial-focus', { active: a0, inFilter, value })
			if (!inFilter || value !== '') return rec.blocked('L2-precondition', `initial focus is not the empty filter field (${a0?.tag} "${a0?.name}", value ${JSON.stringify(value)})`)

			if (c.control) {
				await press(page, rec, 'Tab')
				const a1 = (await rec.checkpoint('after-tab')).active
				rec.observe('L2-control-focus', { active: a1 })
				if (!a1?.inDialog || ['input', 'textarea', 'select'].includes(a1.tag) || a1.editable)
					return rec.blocked('L2-control-precondition', `one Tab did not reach a non-input control in the picker (${a1?.tag} "${a1?.name}")`)
			}

			await press(page, rec, 'Escape')
			const gone = await waitDialogGone(page, rec, { timeout: 3000, settleMs: 500 })
			const after = await rec.checkpoint('after-escape')
			rec.check({
				id: c.control ? 'L2-control-escape-closes' : 'L2-escape-closes', source: 'APG',
				desc: c.control ? 'control: with focus on another picker control, Escape closes the picker'
					: 'with focus in the empty filter field, Escape closes the picker',
				pass: gone.gone, control: c.control || undefined,
				expected: 'picker closed', actual: { dialogGone: gone.gone, remaining: gone.remaining, active: after.active },
			})
		} finally {
			const fx = await exitCheck(baseURL)
			rec.observe('fixtures-after', { ok: fx.ok, problems: fx.problems })
			expect.soft(fx.ok, `fixtures unchanged after the run: ${fx.problems.join('; ')}`).toBe(true)
		}
	})
}
