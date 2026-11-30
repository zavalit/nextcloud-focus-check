// Phase 1 exit check and gate. Runs inside the pinned Playwright container:
//   docker compose -f docker/compose.yml run --rm playwright sh -c 'npm ci && node tests/phase1/landing-and-gate.mjs'
//
// 1. Landing check (scripted DOM, no screenshots): log in through the UI once per instance and browser,
//    save storageState, open /apps/files and check: on Files, no modal visible, identical file list.
// 2. Phase 1 gate (plan §5): open Files settings with genuine keyboard input only (Tab until the
//    accessible name matches, then Enter) and read which Vue major owns the dialog.
//    The injected probe only reads the DOM; it never focuses, blurs, clicks or calls application code.
// 3. Admin gate (plan R3, catch-up C3): focus-admin logs in, saves its own storageState
//    (.auth/ncXX-<browser>-admin.json), reaches Settings > Accounts, and records whether the
//    edit-account dialog exists (expected on 34 and 35 only), opened by keyboard only.
import { chromium, firefox } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const PW_VERSION = require('playwright-core/package.json').version
const instances = process.env.NC_URLS.split(',').map(s => s.split('='))
const USER = process.env.FOCUS_USER
const PASS = process.env.FOCUS_USER_PASSWORD
const ADMIN = process.env.FOCUS_ADMIN_USER
const ADMIN_PASS = process.env.FOCUS_ADMIN_PASSWORD
const EXPECTED_FILES = ['Projects', 'Reports', 'readme.txt', 'todo.txt']
const contextOptions = {
	viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'en-US',
	timezoneId: 'UTC', colorScheme: 'light', reducedMotion: 'no-preference',
}

// Read-only in-page probe.
const PROBE = () => {
	const accName = el => {
		if (!el || el === document.body) return ''
		const lb = el.getAttribute('aria-labelledby')
		if (lb) return lb.split(/\s+/).map(id => document.getElementById(id)?.textContent ?? '').join(' ').replace(/\s+/g, ' ').trim()
		const al = el.getAttribute('aria-label')
		if (al) return al.trim()
		if (el.labels?.length) return [...el.labels].map(l => l.textContent).join(' ').replace(/\s+/g, ' ').trim()
		const t = (el.innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim()
		return t || el.getAttribute('title') || el.getAttribute('alt') || ''
	}
	const cssPath = el => {
		const parts = []
		for (let n = el; n && n.nodeType === 1 && parts.length < 4; n = n.parentElement) {
			parts.unshift(n.tagName.toLowerCase() + (n.id ? `#${n.id}` : '') + [...n.classList].slice(0, 2).map(c => `.${c}`).join(''))
		}
		return parts.join(' > ')
	}
	const describe = el => el ? {
		tag: el.tagName.toLowerCase(), id: el.id || null, role: el.getAttribute('role'),
		name: accName(el).slice(0, 80), tabindex: el.getAttribute('tabindex'),
		inDialog: !!el.closest?.('.modal-mask, [role="dialog"], [role="alertdialog"], dialog'),
		path: cssPath(el),
	} : null
	const visible = el => {
		const r = el.getBoundingClientRect(), cs = getComputedStyle(el)
		return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0'
	}
	const vueInfo = el => {
		const v2 = el.__vue__, v3 = el.__vueParentComponent, out = { vue2: !!v2, vue3: !!v3, version: null, chain: [] }
		if (v2) {
			let C = v2.constructor
			while (C && !C.version) C = C.super
			out.version = C?.version ?? null
			for (let vm = v2; vm && out.chain.length < 8; vm = vm.$parent) out.chain.push(vm.$options.name || vm.$options.__name || vm.$options._componentTag || '?')
		}
		if (v3) {
			out.version = v3.appContext?.app?.version ?? null
			for (let i = v3; i && out.chain.length < 8; i = i.parent) out.chain.push(i.type?.name || i.type?.__name || '?')
		}
		return out
	}
	const DIALOG_SEL = '.modal-mask, [role="dialog"], [role="alertdialog"], dialog[open], [aria-modal="true"]'
	const TRANSITION = /-(enter|leave)(-active|-to|-from)?$/
	window.__fcProbe = {
		active: () => describe(document.activeElement),
		dialogs: () => [...document.querySelectorAll(DIALOG_SEL)].map(el => ({
			visible: visible(el), cls: el.className?.toString().slice(0, 120), ...describe(el), vue: vueInfo(el),
		})),
		inTransition: () => [...document.querySelectorAll('.modal-mask, .modal-mask *')].some(n => [...n.classList].some(c => TRANSITION.test(c))),
		trapStack: () => Array.isArray(window._nc_focus_trap) ? window._nc_focus_trap.length : null,
		// Each row carries the attribute twice: on the row (the name) and on an inner element (empty value).
		fileNames: () => [...document.querySelectorAll('[data-cy-files-list-row-name]:not([data-cy-files-list-row-name=""])')].map(e => e.getAttribute('data-cy-files-list-row-name')),
		navLinks: () => [...document.querySelectorAll('.modal-mask .navigation-list__link')].map(a => ({
			name: accName(a), ariaCurrent: a.getAttribute('aria-current'), cls: a.className,
		})),
		location: () => location.pathname + location.search,
	}
}

const probe = (page, fn) => page.evaluate(f => window.__fcProbe[f](), fn)

async function tabTo(page, re, { reverse = false, max = 120 } = {}) {
	const seen = []
	for (let i = 1; i <= max; i++) {
		await page.keyboard.press(reverse ? 'Shift+Tab' : 'Tab')
		const a = await probe(page, 'active')
		seen.push(a?.name)
		if (a && re.test(a.name)) return { found: true, presses: i, target: a }
	}
	return { found: false, presses: max, last: seen.slice(-12) }
}

async function waitStable(page, timeout = 5000) {
	const t0 = Date.now()
	let stableSince = null
	while (Date.now() - t0 < timeout) {
		const present = await page.evaluate(() => !!document.querySelector('.modal-mask'))
		const moving = present && await probe(page, 'inTransition')
		if (present && !moving) {
			stableSince ??= Date.now()
			if (Date.now() - stableSince >= 50) return { stable: true, ms: Date.now() - t0 }
		} else stableSince = null
		await page.waitForTimeout(16)
	}
	return { stable: false, ms: Date.now() - t0 }
}

async function runOne(browserType, browser, version, base) {
	const out = { version, browser: browserType.name(), base }
	const context = await browser.newContext({ ...contextOptions, baseURL: base })
	await context.addInitScript(PROBE)
	const page = await context.newPage()
	const pageErrors = []
	page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)))
	page.on('console', m => { if (m.type() === 'error') pageErrors.push(`console: ${m.text().slice(0, 200)}`) })
	try {
		// Login through the UI (setup only, not a test step).
		await page.goto('/login')
		await page.locator('input[name="user"]').fill(USER)
		await page.locator('input[name="password"]').fill(PASS)
		await page.locator('input[name="password"]').press('Enter')
		await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 60_000 })
		out.postLoginPath = new URL(page.url()).pathname
		mkdirSync('.auth', { recursive: true })
		await context.storageState({ path: `.auth/nc${version}-${browserType.name()}.json` })

		// Landing check.
		await page.goto('/apps/files')
		await page.waitForSelector('[data-cy-files-list-row-name]', { timeout: 60_000 })
		await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
		await page.waitForTimeout(2000) // give late popups (wizard, notifications) a chance to appear
		const dialogs = await probe(page, 'dialogs')
		out.landing = {
			path: await probe(page, 'location'),
			fileNames: await probe(page, 'fileNames'),
			visibleDialogs: dialogs.filter(d => d.visible),
			hiddenDialogCount: dialogs.filter(d => !d.visible).length,
			trapStack: await probe(page, 'trapStack'),
			activeElement: await probe(page, 'active'),
		}
		out.landing.ok = out.landing.path.startsWith('/apps/files')
			&& out.landing.visibleDialogs.length === 0
			&& JSON.stringify([...out.landing.fileNames].sort()) === JSON.stringify([...EXPECTED_FILES].sort())

		// Phase 1 gate: open Files settings by keyboard only.
		const reach = await tabTo(page, /^Files settings$/i)
		out.gate = { tabTo: reach }
		if (reach.found) {
			await page.keyboard.press('Enter')
			out.gate.stable = await waitStable(page)
			const all = await probe(page, 'dialogs')
			out.gate.dialogs = all.filter(d => d.visible)
			out.gate.trapStack = await probe(page, 'trapStack')
			out.gate.initialFocus = await probe(page, 'active')
			out.gate.navLinks = await probe(page, 'navLinks')
			const mask = out.gate.dialogs.find(d => d.cls?.includes('modal-mask'))
			out.gate.maskVue = mask?.vue ?? null
			out.gate.ok = !!mask && mask.vue.vue2 && !mask.vue.vue3 && mask.vue.version === '2.7.16'
				&& mask.vue.chain.some(n => /NcModal|NcDialog|NcAppSettingsDialog/.test(n))
			await page.keyboard.press('Escape')
			await page.waitForSelector('.modal-mask', { state: 'detached', timeout: 5000 }).catch(() => {})
			await page.waitForTimeout(400)
			out.gate.afterEscape = { focus: await probe(page, 'active'), dialogsLeft: (await probe(page, 'dialogs')).filter(d => d.visible).length }
		} else {
			out.gate.ok = false
			out.gate.reason = 'BLOCKED: tabTo("Files settings") did not reach the control'
		}
	} catch (e) {
		out.error = String(e).slice(0, 500)
	}
	out.pageErrors = pageErrors.slice(0, 20)
	await context.close()
	return out
}

async function runAdmin(browserType, browser, version, base) {
	const out = { version, browser: browserType.name(), base, account: ADMIN }
	const context = await browser.newContext({ ...contextOptions, baseURL: base })
	await context.addInitScript(PROBE)
	const page = await context.newPage()
	const pageErrors = []
	page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)))
	page.on('console', m => { if (m.type() === 'error') pageErrors.push(`console: ${m.text().slice(0, 200)}`) })
	try {
		await page.goto('/login')
		await page.locator('input[name="user"]').fill(ADMIN)
		await page.locator('input[name="password"]').fill(ADMIN_PASS)
		await page.locator('input[name="password"]').press('Enter')
		await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 60_000 })
		out.postLoginPath = new URL(page.url()).pathname
		mkdirSync('.auth', { recursive: true })
		await context.storageState({ path: `.auth/nc${version}-${browserType.name()}-admin.json` })

		await page.goto('/settings/users')
		await page.getByText(ADMIN, { exact: true }).first().waitFor({ timeout: 60_000 })
		await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
		await page.waitForTimeout(1000)
		out.accounts = {
			path: await probe(page, 'location'),
			title: await page.title(),
			rowsVisible: {
				[USER]: await page.getByText(USER, { exact: true }).count() > 0,
				[ADMIN]: await page.getByText(ADMIN, { exact: true }).count() > 0,
			},
			visibleDialogs: (await probe(page, 'dialogs')).filter(d => d.visible).length,
			trapStack: await probe(page, 'trapStack'),
		}
		out.accounts.ok = out.accounts.path.startsWith('/settings/users') && Object.values(out.accounts.rowsVisible).every(Boolean)

		// Does the edit-account dialog exist? Keyboard only: row actions toggle -> Enter -> "Edit" -> Enter.
		const edit = { expected: version !== '33' }
		edit.toggle = await tabTo(page, /^Toggle account actions menu$/i, { max: 300 })
		if (edit.toggle.found) {
			await page.keyboard.press('Enter')
			await page.waitForTimeout(500)
			edit.menuFocus = await probe(page, 'active')
			if (!/^Edit$/i.test(edit.menuFocus?.name ?? '')) {
				const r = await tabTo(page, /^Edit$/i, { max: 10 })
				edit.menuFocus = r.target ?? edit.menuFocus
			}
			if (/^Edit$/i.test(edit.menuFocus?.name ?? '')) {
				const before = (await probe(page, 'dialogs')).filter(d => d.visible).length
				await page.keyboard.press('Enter')
				await page.waitForTimeout(1500)
				const dialogs = (await probe(page, 'dialogs')).filter(d => d.visible)
				const named = dialogs.find(d => /Edit account/i.test(d.name))
				edit.exists = !!named
				edit.dialog = named ? { name: named.name, role: named.role, vue: named.vue } : null
				edit.visibleDialogsBefore = before
				edit.visibleDialogsAfter = dialogs.length
				edit.focusAfterOpen = await probe(page, 'active')
				edit.trapStack = await probe(page, 'trapStack')
				if (named) { await page.keyboard.press('Escape'); await page.waitForTimeout(800) }
			} else edit.exists = null
		} else edit.exists = null
		edit.matchesExpectation = edit.exists === edit.expected
		out.editDialog = edit
		out.ok = out.accounts.ok && edit.matchesExpectation
	} catch (e) {
		out.error = String(e).slice(0, 500)
		out.ok = false
	}
	out.pageErrors = pageErrors.slice(0, 20)
	await context.close()
	return out
}

const results = { generatedAt: new Date().toISOString(), playwright: PW_VERSION, browsers: {}, contextOptions, runs: [], adminRuns: [] }
for (const browserType of [chromium, firefox]) {
	const browser = await browserType.launch({ headless: true })
	results.browsers[browserType.name()] = browser.version()
	for (const [version, base] of instances) {
		const r = await runOne(browserType, browser, version, base)
		results.runs.push(r)
		const a = await runAdmin(browserType, browser, version, base)
		results.adminRuns.push(a)
		console.log(`${a.browser.padEnd(8)} nc${version} admin: ok=${a.ok} path=${a.accounts?.path} rows=${JSON.stringify(a.accounts?.rowsVisible)} `
			+ `toggleTabs=${a.editDialog?.toggle?.presses} menuFocus=${a.editDialog?.menuFocus?.name ?? '-'} editDialog=${a.editDialog?.exists} `
			+ `(expected ${a.editDialog?.expected}) vue=${JSON.stringify(a.editDialog?.dialog?.vue ?? null)}${a.error ? ' ERROR ' + a.error : ''}`)
		const g = r.gate ?? {}
		console.log(`${r.browser.padEnd(8)} nc${version}: landing=${r.landing?.ok ? 'OK' : 'FAIL'} path=${r.landing?.path} `
			+ `files=${JSON.stringify(r.landing?.fileNames)} visibleDialogs=${r.landing?.visibleDialogs?.length} hiddenDialogs=${r.landing?.hiddenDialogCount} trapStack=${r.landing?.trapStack} | `
			+ `gate=${g.ok ? 'OK' : 'FAIL'} tabs=${g.tabTo?.presses} vue=${JSON.stringify(g.maskVue)} trapStack=${g.trapStack} `
			+ `initialFocus=${g.initialFocus?.name ?? '-'} afterEscape=${g.afterEscape?.focus?.name ?? '-'}${r.error ? ' ERROR ' + r.error : ''}`)
	}
	await browser.close()
}

const lists = results.runs.map(r => JSON.stringify([...(r.landing?.fileNames ?? [])].sort()))
results.identicalFileLists = lists.every(l => l === lists[0])
results.landingOk = results.runs.every(r => r.landing?.ok) && results.identicalFileLists
results.gateOk = results.runs.every(r => r.gate?.ok)
results.adminGateOk = results.adminRuns.every(r => r.ok)
mkdirSync('results', { recursive: true })
writeFileSync('results/runtime-gate.json', JSON.stringify(results, null, 2) + '\n')
console.log(`LANDING: ${results.landingOk ? 'OK' : 'FAIL'} (identical file lists: ${results.identicalFileLists})  GATE: ${results.gateOk ? 'OK' : 'FAIL'}  ADMIN GATE: ${results.adminGateOk ? 'OK' : 'FAIL'}`)
process.exit(results.landingOk && results.gateOk && results.adminGateOk ? 0 : 1)
