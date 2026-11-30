// Phase 2b (plan §8): settle Vue 3 runtime detection on real v9 dialogs reached through the normal UI.
// NOT a discovery case. It opens dialogs only to identify them; its focus data is not classified.
// Two mount styles are probed:
//   1. deletion confirmation: @nextcloud/dialogs → spawnDialog (Teleport disabled, own [data-v-app] container)
//   2. user status from the user menu: NcModal v9 teleported to <body> (no Vue-app ancestor)
// Input is keyboard only (plan §6). The identify() probe only reads the DOM.
import { test, press, tabTo, active, waitDialogStable, waitDialogGone, openFiles, type Recorder } from '../support/harness.ts'
import type { Page } from '@playwright/test'

// role="menu" NcActions: Tab closes the menu (NcActions v8.42.0 L1564-L1576); items are reached with ArrowDown.
async function arrowTo(page: Page, rec: Recorder, re: RegExp, max = 20) {
	for (let i = 0; i <= max; i++) {
		const a = await active(page)
		if (re.test(a?.name ?? '')) return { found: true, presses: i }
		if (i < max) await press(page, rec, 'ArrowDown')
	}
	return { found: false, presses: max }
}

const identify = () => {
	const w = window as any
	const syms = (n: any) => Object.getOwnPropertySymbols(n).map((s) => s.description).filter(Boolean)
	const vueKeys = (n: any) => Object.keys(n).filter((k) => /^(__vue|_vnode|__v_|_vei|_vod|_vtc)/.test(k))
	const chain = (el: Element | null) => {
		const out: any[] = []
		for (let n: any = el; n && n !== document.documentElement; n = n.parentElement) {
			const k = vueKeys(n); const s = syms(n); const dv = n.hasAttribute?.('data-v-app')
			if (k.length || s.length || dv) {
				out.push({ tag: n.tagName.toLowerCase(), id: n.id || undefined,
					cls: typeof n.className === 'string' ? n.className.split(/\s+/).slice(0, 3).join(' ') : undefined,
					keys: k, symbols: s, dataVApp: !!dv, app: n.__vue_app__?.version })
			}
		}
		return out
	}
	const dialogs = [...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')]
		.filter((d) => (d as HTMLElement).getClientRects().length > 0)
	return {
		trapStack: Array.isArray(w._nc_focus_trap) ? w._nc_focus_trap.length : null,
		vue3Apps: [...document.querySelectorAll('[data-v-app]')].map((n: any) => ({
			id: n.id || null, tag: n.tagName.toLowerCase(), parent: n.parentElement?.tagName.toLowerCase(),
			version: n.__vue_app__?.version ?? null,
			component: n.__vue_app__?._component?.name ?? n.__vue_app__?._component?.__name ?? null })),
		dialogs: dialogs.map((d) => ({
			label: d.getAttribute('aria-label') ?? document.getElementById(d.getAttribute('aria-labelledby') ?? '')?.textContent?.trim().slice(0, 60) ?? null,
			chain: chain(d) })),
	}
}

test('FM-05 Vue 3 detection probe', async ({ page, startRun }) => {
	const rec = await startRun('FM-05', 'vue3-detect')

	// 1. Deletion confirmation, opened from the first row's actions menu, then Cancel.
	await openFiles(page, rec)
	let r = await tabTo(page, rec, /^Actions$/i, { max: 80 })
	if (!r.found) return rec.blocked('FM05-reach-actions', 'tabTo(/^Actions$/) did not reach a row actions button')
	await press(page, rec, 'Enter')
	r = await arrowTo(page, rec, /^Delete/i)
	if (!r.found) rec.blocked('FM05-reach-delete', 'ArrowDown did not reach the Delete menu item')
	else {
		await press(page, rec, 'Enter')
		let st = await waitDialogStable(page, rec)
		rec.observe('FM05-delete-confirm-identify', { stable: st.stable, ...(await page.evaluate(identify)) })
		await rec.checkpoint('delete-confirm-stable')
		r = await tabTo(page, rec, /^Cancel$/i, { max: 10 })
		await press(page, rec, r.found ? 'Enter' : 'Escape')
		await waitDialogGone(page, rec)
		await rec.checkpoint('delete-confirm-gone')
	}

	// 2. User status dialog, opened from the user menu (teleported v9 NcModal), then Escape.
	await openFiles(page, rec)
	r = await tabTo(page, rec, /^(Settings menu|User menu|Account menu|Open settings menu)$/i, { max: 40 })
	if (!r.found) return rec.blocked('FM05-reach-usermenu', 'tabTo did not reach the user menu toggle')
	await press(page, rec, 'Enter')
	r = await tabTo(page, rec, /^(Online|Away|Busy|Do not disturb|Invisible|Offline|Set status)\b/i, { max: 30 })
	if (!r.found) r = await arrowTo(page, rec, /^(Online|Away|Busy|Do not disturb|Invisible|Offline|Set status)\b/i)
	if (!r.found) return rec.blocked('FM05-reach-status', 'tabTo did not reach the user status entry')
	await press(page, rec, 'Enter')
	const st2 = await waitDialogStable(page, rec, 8000)
	rec.observe('FM05-user-status-identify', { stable: st2.stable, ...(await page.evaluate(identify)) })
	await rec.checkpoint('user-status-stable')
	await press(page, rec, 'Escape')
	await waitDialogGone(page, rec)
	await rec.checkpoint('user-status-gone')
})
