// Reproduce one screencast scenario by hand, in a visible browser window on this machine.
//
//   npm run try -- <scenario> [--version 33|34|35] [--browser chromium|chrome|firefox] [--plain] [--from-start]
//   npm run try -- --list
//
// <scenario> is an id from screencast/scenarios.mjs or its prefix: A-1, A-2, A-3, L1-1 … L1-4, L2-1, L2-2.
// What it does:
//   1. resets Projects/focus-fixtures/ on that instance (the same reset as before every test run);
//   2. opens a visible browser at http://localhost:80<version>, logs in as the test user and opens the folder;
//   3. presses Tab (keyboard only, like the tests) until charlie.txt's Actions (⋯) button has focus, unless
//      --from-start is given;
//   4. hands over: you do the steps (printed here and shown on the page);
//   5. when you close the window (or press Ctrl+C here), checks the folder and resets it if it changed.
// The overlay (focus box, Files' active row, red frame for <body>, key log) is on by default; --plain turns
// it off. The tracer is injected in both modes; it is read-only and invisible.
// Smoke test without a window: TRY_SMOKE=<file.png> runs headless, saves a screenshot at the handover and closes.
// Browsers: chromium (Playwright's, default), chrome (installed Google Chrome), firefox (needs
// `npx playwright install firefox` once). Needs the instances running (npm run up).
import { chromium, firefox } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { SCENARIOS, START, findScenario } from './scenarios.mjs'
import { overlay } from './overlay.ts'
import { tracer } from '../tests/support/tracer.ts'
import { resetDestructive, exitCheck } from '../scripts/seed-fixtures.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DIR = '/Projects/focus-fixtures'
const args = process.argv.slice(2)
const flag = n => args.includes(`--${n}`)
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] ? args[i + 1] : d }
const positional = args.filter((a, i) => !a.startsWith('--') && !['--version', '--browser'].includes(args[i - 1]))

const b = s => `\x1b[1m${s}\x1b[0m`, dim = s => `\x1b[2m${s}\x1b[0m`
const leadName = s => `Lead ${s.lead}${s.control ? ' control' : s.impact ? ' impact' : ''}`

if (flag('list') || !positional.length) {
	console.log(b('Scenarios') + dim('  (npm run try -- <id> [--version 33|34|35] [--browser chromium|chrome|firefox] [--plain] [--from-start])'))
	for (const s of SCENARIOS) console.log(`  ${s.id.padEnd(24)} ${leadName(s).padEnd(17)} ${s.title}`)
	process.exit(positional.length || flag('list') ? 0 : 1)
}
const sc = findScenario(positional[0])
if (!sc) { console.error(`unknown scenario "${positional[0]}"; try --list`); process.exit(1) }
const version = opt('version', '35')
if (!['33', '34', '35'].includes(version)) { console.error('--version must be 33, 34 or 35'); process.exit(1) }
const browserName = opt('browser', 'chromium')
const base = `http://localhost:80${version}`
const env = Object.fromEntries(readFileSync(join(ROOT, 'docker/local-test.env'), 'utf8')
	.split('\n').filter(l => /^[A-Z_]+=/.test(l)).map(l => l.split(/=(.*)/s).slice(0, 2)))

console.log(`\n${b(`${leadName(sc)} · ${sc.title}`)}  ${dim(`(${sc.id}, Nextcloud ${version}, ${browserName})`)}`)
process.stdout.write('Resetting Projects/focus-fixtures/ … ')
const reset = await resetDestructive(base)
console.log(reset.check.ok ? 'ok' : `problems: ${reset.check.problems.join('; ')}`)

const type = browserName === 'firefox' ? firefox : chromium
const browser = await type.launch({
	headless: !!process.env.TRY_SMOKE,
	...(browserName === 'chrome' ? { channel: 'chrome' } : {}),
	...(browserName === 'firefox' ? {} : { args: ['--window-size=1440,960'] }),
})
const context = await browser.newContext({
	viewport: browserName === 'firefox' ? { width: 1400, height: 820 } : null,
	locale: 'en-US', timezoneId: 'UTC', colorScheme: 'light', reducedMotion: 'no-preference',
})
await context.addInitScript(tracer)
if (!flag('plain')) await context.addInitScript(overlay)
const page = await context.newPage()
const ui = (fn, ...a) => page.evaluate(([f, x]) => window.__demo?.[f]?.(...x), [fn, a]).catch(() => {})

// Setup (not part of the scenario): log in and open the folder.
await page.goto(`${base}/login`)
await page.locator('input[name="user"]').fill(env.FOCUS_USER)
await page.locator('input[name="password"]').fill(env.FOCUS_USER_PASSWORD)
await page.locator('input[name="password"]').press('Enter')
await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 60_000 })
await page.goto(`${base}/apps/files/files?dir=${encodeURIComponent(DIR)}`)
await page.waitForSelector('[data-cy-files-list-row-name]', { timeout: 60_000 })
await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
await page.waitForTimeout(1000)
await ui('scene', `${leadName(sc)} · ${sc.title}`, sc.expected.replace(/\.$/, ''))

// Keyboard only, like tabTo in the harness: Tab until the name matches.
const nameNow = () => page.evaluate(() => window.__fc?.active()?.name ?? '')
async function tabTo(re, max) {
	for (let i = 0; i < max; i++) {
		await page.keyboard.press('Tab')
		await page.waitForTimeout(40)
		if (re.test(await nameNow())) return true
	}
	return false
}
let steps = sc.steps
if (flag('from-start')) {
	steps = ['Press Tab until charlie.txt\'s row has focus, then Tab once more to its Actions (⋯) button.', ...steps]
} else {
	await ui('say', 'Moving focus to charlie.txt\'s Actions button with Tab …')
	const ok = await tabTo(/charlie\.txt/, 80) && await tabTo(/^Actions$/, 6)
	if (!ok) {
		console.log('Could not Tab to the Actions button automatically; do it by hand first.')
		steps = ['Press Tab until charlie.txt\'s row has focus, then Tab once more to its Actions (⋯) button.', ...steps]
	}
}
await ui('steps', steps)
await ui('say', 'Your turn. Click the window\'s title bar (not the page), then follow the steps at the bottom left.')

console.log(`\n${b('Your turn')} in the browser window ${dim(`(${page.url()})`)}`)
console.log(`Click the window's ${b('title bar')}, not the page: a click inside the page moves focus.`)
if (!flag('from-start')) console.log(dim(START))
steps.forEach((t, i) => console.log(`  ${i + 1}. ${t}`))
console.log(`${b('Expected:')} ${sc.expected}`)
console.log(dim('\nClose the browser window (or press Ctrl+C here) when you are done.'))

if (process.env.TRY_SMOKE) { await page.screenshot({ path: process.env.TRY_SMOKE }); await page.close() }
await new Promise(resolve => {
	if (page.isClosed()) return resolve()
	page.on('close', resolve)
	browser.on('disconnected', resolve)
	process.once('SIGINT', resolve)
})
await browser.close().catch(() => {})

process.stdout.write('\nChecking Projects/focus-fixtures/ … ')
let fx = await exitCheck(base)
if (fx.ok) console.log('unchanged')
else {
	console.log(`changed (${fx.problems.length} differences; expected after Copy or Move). Resetting … `)
	await resetDestructive(base)
	fx = await exitCheck(base)
	console.log(fx.ok ? 'reset, unchanged now' : `still different: ${fx.problems.join('; ')}`)
}
process.exit(fx.ok ? 0 : 1)
