// R6 step 1: accessibility snapshots of nc35 (throwaway, NOT a verdict run). All roles and names in the UJG
// model (ujg/) come from the files this writes to walker/ax/:
//   <screen>.aria.yaml   Playwright's ARIA snapshot of the whole page (computed roles and names)
//   <screen>.stops.json  the focus stops reached by Tab: computed role and name (ARIA snapshot of the focused
//                        element), href, whether the element is in a row, a dialog or a menu, and editability
// Screens: the folder page, the open row Actions menu, the Move or copy picker, the Files settings dialog.
//   npm run walk:snapshot
// Keyboard input only; Enter is pressed only on a fresh page (no active row); fixtures are reset before and
// checked after. The run records go to results/raw/<v>/<b>/no-preference/R6-AX/ (git-ignored).
import { test, expect, press, arrowTo, waitDialogStable, ROOT, type Recorder } from '../tests/support/harness.ts'
import type { Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
// @ts-ignore plain ESM module
import { resetDestructive, exitCheck } from '../scripts/seed-fixtures.mjs'

const START = '/apps/files/files?dir=/Projects/focus-fixtures'
const OUT = join(ROOT, 'walker/ax')

async function load(page: Page, rec: Recorder) {
	rec.step('goto', { path: START })
	await page.goto(START)
	await page.getByRole('row').nth(1).waitFor({ timeout: 60_000 })
	await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
	await page.waitForTimeout(1000)
}

async function focused(page: Page) {
	const info = await page.evaluate(() => {
		const a = document.activeElement as HTMLElement | null
		if (!a || a === document.body) return { tag: 'body' }
		return {
			tag: a.tagName.toLowerCase(), roleAttr: a.getAttribute('role'), href: a.getAttribute('href'),
			editable: a.isContentEditable || undefined, inputType: a.tagName === 'INPUT' ? (a as HTMLInputElement).type : undefined,
			inRow: !!a.closest('tr,[role="row"]'), inDialog: !!a.closest('[role="dialog"]'), inMenu: !!a.closest('[role="menu"]'),
			inNav: a.closest('nav,[role="navigation"]')?.getAttribute('aria-label') ?? (a.closest('nav,[role="navigation"]') ? '' : undefined),
		}
	})
	let aria: string | null = null
	if (info.tag !== 'body') aria = (await page.locator('*:focus').first().ariaSnapshot({ timeout: 2000 }).catch(() => '')).split('\n')[0]
	return { aria, ...info }
}

async function stops(page: Page, n: number, stopWhen?: (s: any) => boolean) {
	const out: any[] = [{ i: 0, ...(await focused(page)) }]
	for (let i = 1; i <= n; i++) {
		if (out.at(-1).editable) { out.push({ i, stopped: 'editable' }); break }
		await page.keyboard.press('Tab')
		const s = { i, ...(await focused(page)) }
		out.push(s)
		if (stopWhen?.(s)) break
	}
	return out
}

const save = (name: string, aria: string, st?: unknown) => {
	mkdirSync(OUT, { recursive: true })
	writeFileSync(join(OUT, `${name}.aria.yaml`), aria + '\n')
	if (st) writeFileSync(join(OUT, `${name}.stops.json`), JSON.stringify(st, null, 1) + '\n')
}

test('R6 step 1: accessibility snapshots', async ({ page, startRun, baseURL }) => {
	test.setTimeout(300_000)
	await resetDestructive(baseURL)
	const rec = await startRun('R6-AX', 'snapshot', { purpose: 'R6 step 1 snapshots, not a verdict run' })

	// 1. Folder page, and its first 80 Tab stops.
	await load(page, rec)
	save('folder-page', await page.locator('body').ariaSnapshot(), await stops(page, 80))

	// 2. Open Actions menu of the first row (fresh page, so Enter is safe: no active row).
	await load(page, rec)
	const toActions = await stops(page, 80, s => s.inRow && /button "Actions"/.test(s.aria ?? ''))
	expect(toActions.at(-1).aria, 'reached a row Actions button').toMatch(/button "Actions"/)
	await press(page, rec, 'Enter')
	const it = await arrowTo(page, rec, /Move or copy/)
	save('actions-menu', await page.locator('body').ariaSnapshot(), { reachedBy: toActions.at(-1), menuItemFound: it.found, focusedNow: await focused(page) })

	// 3. Move or copy picker (Space on the item), and its Tab stops.
	if (it.found) {
		await press(page, rec, 'Space')
		const st = await waitDialogStable(page, rec, 10_000)
		await page.waitForTimeout(500)
		const initial = await focused(page)
		save('picker', await page.locator('body').ariaSnapshot(), { stable: st.stable, initialFocus: initial, stops: await stops(page, 20) })
	}

	// 4. Files settings dialog (fresh page), and its Tab stops.
	await load(page, rec)
	const toSettings = await stops(page, 80, s => /Files settings/.test(s.aria ?? ''))
	if (/Files settings/.test(toSettings.at(-1).aria ?? '')) {
		await press(page, rec, 'Enter')
		const st = await waitDialogStable(page, rec, 10_000)
		await page.waitForTimeout(500)
		save('settings', await page.locator('body').ariaSnapshot(), { reachedBy: toSettings.at(-1), stable: st.stable, initialFocus: await focused(page), stops: await stops(page, 20) })
	} else save('settings', '# Files settings button not reached', { toSettings })

	await page.goto('about:blank')
	const check = await exitCheck(baseURL)
	rec.observe('fixtures-exit-check', check)
	writeFileSync(join(OUT, 'README.md'), [
		'# R6 step 1: accessibility snapshots (nc35, Chromium)',
		'',
		`Taken ${new Date().toISOString()} by \`walker/snapshot.spec.ts\` (\`npm run walk:snapshot\`), as user \`focus\`, on \`${START}\`. Not a verdict run.`,
		'',
		'- `*.aria.yaml`: Playwright ARIA snapshot of the page (computed roles and accessible names).',
		'- `*.stops.json`: focus stops reached by Tab (computed role and name of the focused element, href, context).',
		'',
		'Screens: `folder-page`, `actions-menu` (first row, opened with Enter on a fresh page), `picker` (Space on "Move or copy"), `settings` (Enter on "Files settings", fresh page).',
		'',
		`Fixture exit check afterwards: ${JSON.stringify(check).slice(0, 200)}`,
		'',
	].join('\n'))
})
