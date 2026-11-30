// Harness check for R5 step 1.3, on real Nextcloud (not a lead run; output goes to results/selftest/).
// arrowTo must wait for the row menu to open before pressing any arrow key, reach "Delete" reliably,
// and activate nothing. The menu is closed with Escape. Keyboard input only.
import { test, expect, press, tabTo, arrowTo, openFiles } from '../support/harness.ts'
import { readFileSync } from 'node:fs'

test('arrowTo waits for the row menu and reaches Delete without activating it', async ({ page, startRun }) => {
	const rec = await startRun('HARNESS', 'arrowto', { rawRoot: 'results/selftest' })
	await openFiles(page, rec, '/apps/files/files?dir=/Projects/focus-fixtures')
	const row = await tabTo(page, rec, /charlie\.txt/i, { max: 80 })
	expect(row.found, 'reached the charlie.txt row').toBe(true)
	const trigger = await tabTo(page, rec, /^Actions$/, { max: 6 })
	expect(trigger.found, 'reached the row Actions button').toBe(true)
	await press(page, rec, 'Enter')
	const item = await arrowTo(page, rec, /^Delete/)
	expect(item, 'reached Delete inside the menu').toMatchObject({ found: true })
	await rec.checkpoint('delete-focused')
	await press(page, rec, 'Escape')
	await page.waitForTimeout(500)
	const after = await rec.checkpoint('menu-closed')
	expect(after.dialogs.filter((d: any) => d.visible), 'no dialog opened').toEqual([])

	// No ArrowDown may reach the page before focus is inside the menu.
	const evs = readFileSync(rec.file, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(e => e.kind === 'ev')
	const early = evs.filter(e => e.type === 'keydown' && e.key === 'ArrowDown' && e.target?.role !== 'menuitem')
	expect(early.map(e => e.target?.name), 'ArrowDown sent before the menu had focus').toEqual([])
	rec.observe('HARNESS-arrowto', {
		waitedMs: item.waitedMs, presses: item.presses,
		activeRowChanges: evs.filter(e => e.type === 'active-row').map(e => ({ t: e.t, rows: e.rows.map((r: any) => r.name), route: e.routeFileId })),
	})
})
