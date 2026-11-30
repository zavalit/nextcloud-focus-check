// Harness for all FM cases (plan §6): fixtures, recorder, keyboard helpers and dialog helpers.
//
// Test steps use only page.keyboard and page.mouse (trusted events sent through CDP/Juggler, not OS input).
// Never element.focus(), locator.click() or dispatchEvent in a test step. Setup (login, navigation,
// fixture reset) may use page.goto and locator fills.
import { test as base, expect, type Browser, type JSHandle, type Page, type TestInfo } from '@playwright/test'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { tracer } from './tracer.ts'
// @ts-ignore plain ESM module
import { harnessVersion } from '../../scripts/harness-version.mjs'

export type Source = 'APG' | 'WCAG' | 'UX'
export type Account = 'focus' | 'admin'
export type Desc = { eid?: number; tag: string; id?: string | null; role?: string | null; name?: string; inDialog?: boolean; dialog?: number | null; path?: string; editable?: boolean } | null

export const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const PW_VERSION = createRequire(import.meta.url)('playwright-core/package.json').version
const HARNESS = harnessVersion()

// ---------------------------------------------------------------------------------------------
// Recorder: one JSONL file per run at results/raw/<version>/<browser>/<motion>/<case>/<condition>/<run>.jsonl
// ---------------------------------------------------------------------------------------------
export class Recorder {
	readonly dir: string
	readonly runId: string
	readonly file: string
	private shots = 0
	blockedReason: string | null = null
	constructor(readonly page: Page, readonly meta: Record<string, unknown>) {
		const { version, browser, motion, caseId, condition, rawRoot } = meta as Record<string, string>
		this.dir = join(ROOT, rawRoot ?? 'results/raw', String(version), String(browser), String(motion), String(caseId), String(condition))
		mkdirSync(this.dir, { recursive: true })
		const n = readdirSync(this.dir).filter(f => f.endsWith('.jsonl')).length + 1 // workers: 1, so no race
		this.runId = `r${String(n).padStart(2, '0')}`
		this.file = join(this.dir, `${this.runId}.jsonl`)
		this.write({ kind: 'meta', run: this.runId, ...meta, harness: HARNESS, playwright: PW_VERSION, startedAt: new Date().toISOString() })
	}
	write(obj: Record<string, unknown>) { appendFileSync(this.file, JSON.stringify(obj) + '\n') }
	step(name: string, data: Record<string, unknown> = {}) { this.write({ kind: 'step', name, nodeT: Date.now(), ...data }) }
	async drain() {
		const evs = await this.page.evaluate(() => (window as any).__fc ? (window as any).__fc.drain() : null)
		if (evs === null) { this.write({ kind: 'warn', msg: 'tracer missing on page' }); return }
		for (const e of evs) this.write({ kind: 'ev', ...e })
	}
	async checkpoint(name: string) {
		await this.drain()
		const snapshot = await this.page.evaluate(() => (window as any).__fc.snapshot())
		let focusedAria: string | null = null
		try { focusedAria = (await this.page.locator('*:focus').first().ariaSnapshot({ timeout: 1000 })).slice(0, 400) } catch { /* nothing focused */ }
		const shot = join(this.dir, `${this.runId}-${String(++this.shots).padStart(2, '0')}-${name}.png`)
		await this.page.screenshot({ path: shot }).catch(() => {})
		this.write({ kind: 'checkpoint', name, snapshot, focusedAria, screenshot: relative(ROOT, shot) })
		return snapshot
	}
	/** APG/WCAG checks decide PASS/FAIL. UX checks are observations (pass: null) and never fail a run. */
	check(c: { id: string; source: Source; desc: string; pass: boolean | null; expected?: unknown; actual?: unknown; [k: string]: unknown }) {
		this.write({ kind: 'check', ...c })
		if (c.source !== 'UX' && c.pass === false) expect.soft(c.pass, `${c.id} [${c.source}] ${c.desc}`).toBe(true)
	}
	observe(id: string, data: Record<string, unknown>) { this.write({ kind: 'observation', id, ...data }) }
	blocked(id: string, reason: string) {
		this.blockedReason = reason
		this.write({ kind: 'check', id, source: 'APG', desc: 'case could not be executed', pass: null, blocked: reason })
	}
	async end(testInfo: TestInfo) {
		await this.drain().catch(() => this.write({ kind: 'warn', msg: 'final drain failed' }))
		this.write({ kind: 'end', status: testInfo.status, durationMs: testInfo.duration, errors: testInfo.errors.map(e => (e.message ?? '').slice(0, 300)) })
	}
}

// ---------------------------------------------------------------------------------------------
// Login (setup only): reuse storageState; log in again through the UI if it is missing or expired.
// ---------------------------------------------------------------------------------------------
const CONTEXT_DEFAULTS = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'UTC', colorScheme: 'light' as const }

function credentials(account: Account) {
	return account === 'admin'
		? { user: process.env.FOCUS_ADMIN_USER!, pass: process.env.FOCUS_ADMIN_PASSWORD! }
		: { user: process.env.FOCUS_USER!, pass: process.env.FOCUS_USER_PASSWORD! }
}

async function sessionValid(file: string, baseURL: string) {
	if (!existsSync(file)) return false
	const host = new URL(baseURL).hostname
	const state = JSON.parse(readFileSync(file, 'utf8'))
	const cookie = state.cookies.filter((c: any) => c.domain.replace(/^\./, '') === host).map((c: any) => `${c.name}=${c.value}`).join('; ')
	if (!cookie) return false
	const res = await fetch(`${baseURL}/ocs/v2.php/cloud/user?format=json`, { headers: { Cookie: cookie, 'OCS-APIREQUEST': 'true' } }).catch(() => null)
	return !!res && res.ok
}

async function uiLogin(browser: Browser, baseURL: string, account: Account, file: string) {
	const { user, pass } = credentials(account)
	const ctx = await browser.newContext({ ...CONTEXT_DEFAULTS, baseURL })
	const page = await ctx.newPage()
	await page.goto('/login')
	await page.locator('input[name="user"]').fill(user)
	await page.locator('input[name="password"]').fill(pass)
	await page.locator('input[name="password"]').press('Enter')
	await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 60_000 })
	mkdirSync(join(ROOT, '.auth'), { recursive: true })
	await ctx.storageState({ path: file })
	await ctx.close()
}

// ---------------------------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------------------------
type Options = { ncVersion: string; ncBrowser: string; ncMotion: string; ncAccount: Account }
type Fixtures = { startRun: (caseId: string, condition: string, extra?: Record<string, unknown>) => Promise<Recorder> }

export const test = base.extend<Options & Fixtures>({
	ncVersion: ['35', { option: true }],
	ncBrowser: ['chromium', { option: true }],
	ncMotion: ['no-preference', { option: true }],
	ncAccount: ['focus', { option: true }],

	storageState: async ({ ncVersion, ncBrowser, ncAccount, browser, baseURL }, use) => {
		const file = join(ROOT, '.auth', `nc${ncVersion}-${ncBrowser}${ncAccount === 'admin' ? '-admin' : ''}.json`)
		if (!(await sessionValid(file, baseURL!))) await uiLogin(browser, baseURL!, ncAccount, file)
		await use(file)
	},

	context: async ({ context }, use) => {
		await context.addInitScript(tracer)
		await use(context)
	},

	startRun: async ({ page, browser, ncVersion, ncBrowser, ncMotion, ncAccount, baseURL }, use, testInfo) => {
		let rec: Recorder | null = null
		const pending: Record<string, unknown>[] = []
		const out = (o: Record<string, unknown>) => rec ? rec.write(o) : pending.push(o)
		page.on('pageerror', e => out({ kind: 'pageerror', nodeT: Date.now(), message: String(e).slice(0, 400) }))
		page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') out({ kind: 'console', level: m.type(), nodeT: Date.now(), text: m.text().slice(0, 400) }) })
		await use(async (caseId: string, condition: string, extra: Record<string, unknown> = {}) => {
			const vp = page.viewportSize()
			rec = new Recorder(page, {
				caseId, condition, version: ncVersion, browser: ncBrowser, motion: ncMotion, account: ncAccount,
				baseURL, browserVersion: browser.version(), viewport: vp, test: testInfo.title,
				repeatEachIndex: testInfo.repeatEachIndex, project: testInfo.project.name,
				input: 'page.keyboard / page.mouse (trusted events via CDP or Juggler, not OS-level input)',
				...extra,
			})
			for (const o of pending.splice(0)) rec.write(o)
			return rec
		})
		if (rec) await (rec as Recorder).end(testInfo)
	},
})
export { expect }

// ---------------------------------------------------------------------------------------------
// Keyboard helpers (genuine input only)
// ---------------------------------------------------------------------------------------------
export const active = (page: Page): Promise<Desc> => page.evaluate(() => (window as any).__fc.active())

export async function press(page: Page, rec: Recorder, key: string) {
	rec.step('press', { key })
	await page.keyboard.press(key)
}

/**
 * Press Tab (or Shift+Tab) until the active element's accessible name matches. Never hard-code Tab counts.
 * Stops early, without pressing again, when focus is in an editable region (a Tab there may type into a
 * fixture: the Phase 2b probe wrote tabs into todo.txt) or when two presses in a row leave focus where it
 * was (Tab is being captured). Returns found: false with `stopped` set; the caller decides BLOCKED.
 */
export async function tabTo(page: Page, rec: Recorder, re: RegExp, { reverse = false, max = 120 } = {}) {
	const seen: (string | undefined)[] = []
	const stop = (stopped: 'editable' | 'tab-captured', presses: number, at: Desc) => {
		rec.step('tabTo', { re: String(re), reverse, found: false, stopped, presses, at, last: seen.slice(-10) })
		return { found: false as const, presses, target: null, stopped }
	}
	let a = await active(page)
	let stuck = 0
	for (let i = 1; i <= max; i++) {
		if (a?.editable) return stop('editable', i - 1, a)
		await page.keyboard.press(reverse ? 'Shift+Tab' : 'Tab')
		const next = await active(page)
		stuck = next?.eid !== undefined && next.eid === a?.eid ? stuck + 1 : 0
		a = next
		seen.push(a?.name)
		if (a?.name && re.test(a.name)) {
			rec.step('tabTo', { re: String(re), reverse, found: true, presses: i, target: a })
			return { found: true as const, presses: i, target: a }
		}
		if (stuck >= 2) return stop('tab-captured', i, a)
	}
	rec.step('tabTo', { re: String(re), reverse, found: false, presses: max, last: seen.slice(-10) })
	return { found: false as const, presses: max, target: null, stopped: undefined }
}

const inMenu = (d: Desc) => /^menuitem/.test(d?.role ?? '')

/**
 * Move through an open role="menu" with ArrowDown (or ArrowUp) until the focused item's name matches.
 * Tab closes such a menu, so tabTo cannot reach its items. First waits until focus is on a menu item
 * (a row menu takes about 200 to 300 ms to open after Enter) and presses no arrow key before that: in
 * Phase 2b r02 all 20 early presses went to the trigger and the page. Stops if focus leaves the menu.
 * Note (lead L1): in Files, each ArrowDown also moves the file list's active row. That is the app's
 * behaviour, not the helper's, and the tracer records it ('active-row' events).
 */
export async function arrowTo(page: Page, rec: Recorder, re: RegExp, { up = false, max = 20, openTimeout = 3000 } = {}) {
	const t0 = Date.now()
	let a = await active(page)
	while (!inMenu(a) && Date.now() - t0 < openTimeout) {
		await page.waitForTimeout(16)
		a = await active(page)
	}
	const waitedMs = Date.now() - t0
	const done = (found: boolean, presses: number, stopped?: 'menu-not-open' | 'left-menu') => {
		rec.step('arrowTo', { re: String(re), up, found, presses, waitedMs, stopped, at: a })
		return { found, presses, waitedMs, target: found ? a : null, stopped }
	}
	if (!inMenu(a)) return done(false, 0, 'menu-not-open')
	for (let i = 0; i <= max; i++) {
		if (a?.name && re.test(a.name)) return done(true, i)
		if (i === max) break
		await page.keyboard.press(up ? 'ArrowUp' : 'ArrowDown')
		a = await active(page)
		if (!inMenu(a)) return done(false, i + 1, 'left-menu')
	}
	return done(false, max)
}

/** Press Tab or Shift+Tab n times and return the focused element after each press. */
export async function tabSequence(page: Page, rec: Recorder, n: number, reverse = false) {
	const seq: Desc[] = []
	for (let i = 0; i < n; i++) {
		await page.keyboard.press(reverse ? 'Shift+Tab' : 'Tab')
		seq.push(await active(page))
	}
	rec.step('tabSequence', { reverse, n, names: seq.map(s => s?.name ?? s?.tag) })
	return seq
}

/** Cycle in a focus sequence: from seq[0] until it recurs, else the first repeated element. */
export function cycleOf(seq: Desc[]) {
	const ids = seq.map(s => s?.eid ?? -1)
	let start = 0, end = ids.indexOf(ids[0], 1)
	if (end < 0) {
		for (let j = 1; j < ids.length && end < 0; j++) {
			const i = ids.indexOf(ids[j])
			if (i < j) { start = i; end = j }
		}
	}
	if (end < 0) return { wraps: false, cycle: seq, last: null as Desc }
	const cycle = seq.slice(start, end)
	return { wraps: true, cycle, last: cycle.at(-1) ?? null }
}

/** Is the forward cycle the reverse of the backward cycle (up to rotation)? */
export function isReverseCycle(fwd: Desc[], back: Desc[]) {
	const a = fwd.map(d => d?.eid), b = [...back].reverse().map(d => d?.eid)
	if (a.length !== b.length || !a.length) return false
	const i = a.indexOf(b[0])
	return i >= 0 && b.every((x, k) => a[(i + k) % a.length] === x)
}

export const focusedHandle = (page: Page) => page.evaluateHandle(() => document.activeElement)
export const handleState = (h: JSHandle) => h.evaluate((el: any) => ({ focused: el === document.activeElement, connected: !!el?.isConnected }))

// ---------------------------------------------------------------------------------------------
// Dialog helpers
// ---------------------------------------------------------------------------------------------
type DialogState = { present: boolean; moving: boolean; dialogs: { dialog: number; name: string }[] }
const dialogState = (page: Page): Promise<DialogState> => page.evaluate(() => (window as any).__fc.dialogState())

/** Stable dialog (plan §6): present, no Vue transition classes left, and 50 ms have passed. */
export async function waitDialogStable(page: Page, rec: Recorder, timeout = 5000) {
	const t0 = Date.now()
	let since: number | null = null
	let st: DialogState = { present: false, moving: false, dialogs: [] }
	while (Date.now() - t0 < timeout) {
		st = await dialogState(page)
		if (st.present && !st.moving) {
			since ??= Date.now()
			if (Date.now() - since >= 50) break
		} else since = null
		await page.waitForTimeout(16)
	}
	const res = { stable: since !== null && Date.now() - since >= 50, ms: Date.now() - t0, dialogs: st.dialogs }
	rec.step('waitDialogStable', res)
	return res
}

/** Wait until no dialog is visible, then keep sampling for settleMs (plan §6: until 1 s after removal). */
export async function waitDialogGone(page: Page, rec: Recorder, { timeout = 5000, settleMs = 1000 } = {}) {
	const t0 = Date.now()
	let st = await dialogState(page)
	while (st.present && Date.now() - t0 < timeout) {
		await page.waitForTimeout(16)
		st = await dialogState(page)
	}
	const res = { gone: !st.present, ms: Date.now() - t0, remaining: st.dialogs }
	await page.waitForTimeout(settleMs)
	rec.step('waitDialogGone', res)
	return res
}

// ---------------------------------------------------------------------------------------------
// Page setup
// ---------------------------------------------------------------------------------------------
export async function openFiles(page: Page, rec: Recorder, path = '/apps/files') {
	rec.step('goto', { path })
	await page.goto(path)
	if (new URL(page.url()).pathname.startsWith('/login')) throw new Error('session expired: landed on /login')
	await page.waitForSelector('[data-cy-files-list-row-name]', { timeout: 60_000 })
	await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
	await page.waitForTimeout(1000)
	return rec.checkpoint('landing')
}
