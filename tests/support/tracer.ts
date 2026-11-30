// In-page focus tracer (plan §6). Injected with context.addInitScript(tracer), so it must stay
// self-contained (no imports, no closures over module scope).
//
// READ-ONLY: it never calls preventDefault, stopPropagation, focus or blur, never writes to the DOM
// or to application state, and never calls application code. All listeners are capture-phase and
// passive. Element identities are kept in WeakMaps, not in DOM attributes.
//
// Everything is timestamped with performance.now() (ms since this document's timeOrigin).
// The harness pulls events with window.__fc.drain() and writes them to the run's JSONL file.
export function tracer() {
	const w = window as any
	if (w.__fc) return
	const now = () => Math.round(performance.now() * 10) / 10
	const events: any[] = []
	const push = (type: string, data: Record<string, unknown> = {}) => { events.push({ t: now(), type, ...data }) }

	// Any dialog-like container (plan §6: role dialog/alertdialog, .modal-mask, file picker).
	const DIALOG_SEL = '[role="dialog"], [role="alertdialog"], .modal-mask, dialog[open], [aria-modal="true"], .file-picker'
	// Modal containers: focus outside every visible one of these is flagged.
	const MODAL_SEL = '[aria-modal="true"], .modal-mask, dialog[open]'
	const TRANSITION = /-(enter|leave)(-active|-to|-from)?$/

	// ---- element descriptors -------------------------------------------------------------
	let eidSeq = 0
	const eids = new WeakMap<object, number>()
	const eid = (el: any) => { if (!eids.has(el)) eids.set(el, ++eidSeq); return eids.get(el) }
	let didSeq = 0
	const dids = new WeakMap<object, number>()
	const did = (el: any) => { if (!dids.has(el)) dids.set(el, ++didSeq); return dids.get(el) }

	const squash = (s: any) => String(s ?? '').replace(/\s+/g, ' ').trim()
	const accName = (el: any): string => {
		if (!el || el.nodeType !== 1 || el === document.body || el === document.documentElement) return ''
		const lb = el.getAttribute('aria-labelledby')
		if (lb) {
			const n = squash(lb.split(/\s+/).map((id: string) => document.getElementById(id)?.textContent ?? '').join(' '))
			if (n) return n
		}
		const al = el.getAttribute('aria-label')
		if (al && al.trim()) return al.trim()
		if (el.labels?.length) {
			const n = squash([...el.labels].map((l: any) => l.textContent).join(' '))
			if (n) return n
		}
		if (el.tagName === 'INPUT' && ['button', 'submit', 'reset'].includes(el.type)) return squash(el.value)
		const t = squash((el.innerText ?? el.textContent ?? '').slice(0, 400))
		return t || el.getAttribute('title') || el.getAttribute('alt') || el.getAttribute('placeholder') || ''
	}
	const cssPath = (el: any) => {
		const parts: string[] = []
		for (let n = el; n && n.nodeType === 1 && parts.length < 4; n = n.parentElement) {
			parts.unshift(n.tagName.toLowerCase() + (n.id ? `#${n.id}` : '')
				+ [...n.classList].filter((c: string) => !TRANSITION.test(c)).slice(0, 2).map((c: string) => `.${c}`).join(''))
		}
		return parts.join(' > ')
	}
	// Outermost dialog-like container around el.
	const outerDialog = (el: any) => {
		let d = null
		for (let n = el?.closest?.(DIALOG_SEL); n; n = n.parentElement?.closest(DIALOG_SEL)) d = n
		return d
	}
	const describe = (el: any) => {
		if (!el) return null
		if (el === document.body) return { tag: 'body', eid: eid(el) }
		if (el === document.documentElement) return { tag: 'html', eid: eid(el) }
		if (el.nodeType !== 1) return { tag: String(el.nodeName) }
		const dlg = outerDialog(el)
		return {
			eid: eid(el),
			tag: el.tagName.toLowerCase(),
			id: el.id || null,
			role: el.getAttribute('role'),
			name: accName(el).slice(0, 80),
			tabindex: el.getAttribute('tabindex'),
			ariaActivedescendant: el.getAttribute('aria-activedescendant'),
			ariaCurrent: el.getAttribute('aria-current'),
			ariaDisabled: el.getAttribute('aria-disabled'),
			disabled: el.disabled === true ? true : undefined,
			editable: el.isContentEditable === true ? true : undefined, // Tab may type here (R5 tabTo guard)
			inDialog: !!dlg,
			dialog: dlg ? did(dlg) : null,
			ariaModalAnc: !!el.closest('[aria-modal="true"]'),
			ariaHiddenAnc: !!el.closest('[aria-hidden="true"]'),
			inertAnc: !!el.closest('[inert]'),
			path: cssPath(el),
		}
	}
	const visible = (el: any) => {
		if (!el.isConnected) return false
		const r = el.getBoundingClientRect(), cs = getComputedStyle(el)
		return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'
	}
	const transitionClasses = (el: any) => [el, ...el.querySelectorAll('*')]
		.flatMap((n: any) => [...n.classList].filter((c: string) => TRANSITION.test(c)))
	// Vue ownership. Vue 2 sets __vue__ on component root elements. Vue 3 sets __vueParentComponent only
	// in dev/devtools builds, but always sets __vue_app__ on the mount container; teleported content
	// (Vue 3 NcModal) may have neither, which is recorded as method 'none'.
	const vueInfoBase = (el: any) => {
		const out: any = { vue2: false, vue3: false, version: null, method: 'none', chain: [] }
		for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
			if (n.__vue__) {
				const v2 = n.__vue__
				let C = v2.constructor
				while (C && !C.version) C = C.super
				Object.assign(out, { vue2: true, version: C?.version ?? null, method: n === el ? '__vue__' : '__vue__ (ancestor)' })
				for (let vm = v2; vm && out.chain.length < 8; vm = vm.$parent) out.chain.push(vm.$options.name || vm.$options._componentTag || '?')
				return out
			}
			const v3 = n.__vueParentComponent
			if (v3) {
				Object.assign(out, { vue3: true, version: v3.appContext?.app?.version ?? null, method: n === el ? '__vueParentComponent' : '__vueParentComponent (ancestor)' })
				for (let i = v3; i && out.chain.length < 8; i = i.parent) out.chain.push(i.type?.name || i.type?.__name || '?')
				return out
			}
			if (n.__vue_app__) {
				Object.assign(out, { vue3: true, version: n.__vue_app__.version ?? null, method: '__vue_app__ (mount container)' })
				return out
			}
		}
		return out
	}

	// ---- input tracking ------------------------------------------------------------------
	let lastInput: any = null
	let armed = false // passive detectors start after the first trusted user input
	const markInput = (kind: string, e: any) => {
		if (!e.isTrusted) return
		lastInput = { t: now(), kind, key: e.key }
		armed = true
	}
	const opts = { capture: true, passive: true }
	window.addEventListener('keydown', (e: any) => {
		markInput('key', e)
		push('keydown', {
			key: e.key, code: e.code, shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey,
			repeat: e.repeat, isTrusted: e.isTrusted, target: describe(e.target),
		})
	}, opts)
	window.addEventListener('mousedown', (e: any) => markInput('mouse', e), opts)
	window.addEventListener('pointerdown', (e: any) => {
		markInput('pointer', e)
		push('pointerdown', { isTrusted: e.isTrusted, x: e.clientX, y: e.clientY, target: describe(e.target) })
	}, opts)
	window.addEventListener('wheel', (e: any) => {
		markInput('wheel', e)
		push('wheel', { isTrusted: e.isTrusted, dy: e.deltaY, target: cssPath(e.target) })
	}, opts)

	// ---- focus events --------------------------------------------------------------------
	let lastFocused: any = null
	let lastFocusedDesc: any = null
	let removedReported = false
	const noteFocused = (el: any) => {
		if (!el || el === document.body || el === document.documentElement || el === lastFocused) return
		lastFocused = el
		lastFocusedDesc = describe(el)
		removedReported = false
	}
	document.addEventListener('focusin', (e: any) => {
		const target = describe(e.target)
		const sinceInput = lastInput ? Math.round((now() - lastInput.t) * 10) / 10 : null
		push('focusin', { target, related: describe(e.relatedTarget), sinceInput })
		noteFocused(e.target)
		// Detector H12: focus change more than 500 ms after the last user input.
		if (armed && sinceInput !== null && sinceInput > 500) {
			push('detector', { detector: 'late-focus', delay: sinceInput, target, lastInput })
		}
	}, true)
	document.addEventListener('focusout', (e: any) => {
		push('focusout', { target: describe(e.target), related: describe(e.relatedTarget) })
		// Focus is moving to another element: removing the old one afterwards is not a focus loss.
		// (Vue may re-render between focusout and focusin, while activeElement is body.)
		if (e.relatedTarget && e.target === lastFocused) { lastFocused = null; lastFocusedDesc = null }
	}, true)
	window.addEventListener('blur', (e: any) => { if (e.target === window) push('window-blur') }, true)
	window.addEventListener('focus', (e: any) => { if (e.target === window) push('window-focus') }, true)

	// ---- scroll (plan §6: both .dialog__content and .app-settings__content > div) --------
	document.addEventListener('scroll', (e: any) => {
		const el = e.target === document ? document.scrollingElement : e.target
		const watched = el?.matches?.('.dialog__content') ? 'dialog__content'
			: el?.matches?.('.app-settings__content > div') ? 'app-settings__content>div' : null
		push('scroll', { watched, target: el ? cssPath(el) : 'document', scrollTop: el?.scrollTop ?? null })
	}, opts)

	// ---- errors --------------------------------------------------------------------------
	window.addEventListener('error', (e: any) => {
		if (e instanceof ErrorEvent) push('page-error', { message: String(e.message).slice(0, 300), source: e.filename, line: e.lineno })
	}, true)
	window.addEventListener('unhandledrejection', (e: any) => {
		push('page-error', { message: 'unhandledrejection: ' + String(e.reason?.stack ?? e.reason?.message ?? e.reason).slice(0, 300) })
	})

	// Phase 2b: Vue 3 production builds set neither __vueParentComponent nor a Vue-app ancestor on a
	// teleported NcModal (seen on #user_status-dialog, 35.0.3). Vue 3.5 does set internal Symbol keys
	// (_vod for v-show, _vtc/_enterCb/_leaveCb for transitions, _vei for listeners); Vue 2.7 uses string
	// keys (__vOriginalDisplay, _enterCb). The element's own Vue 3 symbols win over a Vue 2 ancestor,
	// because a Vue 3 app can be mounted inside Vue 2 DOM (user status menu entry). The version is then
	// unknown at runtime and comes from the lockfile and bundle licences.
	const V3_SYMS = ['_vod', '_vtc', '_vei', '_enterCb', '_leaveCb']
	const v3syms = (n: any) => Object.getOwnPropertySymbols(n).map((x) => x.description).filter((x) => V3_SYMS.includes(x as string))
	const vueInfo = (el: any) => {
		const out = vueInfoBase(el)
		if (out.method === '__vue__' || out.method.startsWith('__vueParentComponent') || out.method.startsWith('__vue_app__')) return out
		for (let n: any = el; n && n !== document.documentElement; n = n.parentElement) {
			const hit = v3syms(n)
			if (hit.length) {
				return { ...out, vue2: false, vue3: true, version: null, versionSource: 'lockfile/bundle licence',
					method: `vue3-symbols (${hit.join(',')})${n === el ? '' : ' (ancestor)'}`, shadowedVue2Ancestor: out.vue2 || undefined }
			}
			if (n.__vue__) break
		}
		return out
	}

	// ---- dialog lifecycle (MutationObserver) ---------------------------------------------
	const known = new Map<any, any>() // dialog element -> brief descriptor at insertion
	const brief = (d: any) => ({ dialog: did(d), role: d.getAttribute('role'), ariaModal: d.getAttribute('aria-modal'), name: accName(d).slice(0, 60), cls: String(d.className ?? '').slice(0, 100) })
	const addDialog = (d: any) => {
		if (known.has(d)) return
		const b = brief(d)
		known.set(d, b)
		push('dialog-added', { ...b, path: cssPath(d), vue: vueInfo(d), transition: transitionClasses(d), trapStack: Array.isArray(w._nc_focus_trap) ? w._nc_focus_trap.length : null })
	}
	const scanAdded = (node: any) => {
		if (node.nodeType !== 1) return
		if (node.matches(DIALOG_SEL)) addDialog(node)
		for (const d of node.querySelectorAll(DIALOG_SEL)) addDialog(d)
	}
	const checkFocusedRemoved = () => {
		// Detector H6/H7: the element that had focus is no longer in the page.
		if (lastFocused && !removedReported && !lastFocused.isConnected) {
			removedReported = true
			push('detector', { detector: 'focused-removed', el: lastFocusedDesc, activeNow: describe(document.activeElement) })
		}
	}
	const mo = new MutationObserver(muts => {
		for (const m of muts) {
			if (m.type === 'childList') {
				m.addedNodes.forEach(scanAdded)
				if (m.removedNodes.length) {
					for (const [d, b] of known) {
						if (!d.isConnected) { known.delete(d); push('dialog-removed', { ...b, trapStack: Array.isArray(w._nc_focus_trap) ? w._nc_focus_trap.length : null }) }
					}
				}
			} else if (m.type === 'attributes') {
				const el = m.target as any
				if (m.attributeName === 'class') {
					const before = String(m.oldValue ?? '').split(/\s+/).filter(c => TRANSITION.test(c))
					const after = [...el.classList].filter((c: string) => TRANSITION.test(c))
					if (before.join(' ') !== after.join(' ')) {
						const d = outerDialog(el)
						if (d) push('dialog-transition', { dialog: did(d), el: cssPath(el), from: before, to: after })
					}
				}
				if (el.matches?.(DIALOG_SEL)) addDialog(el)
				if (['aria-hidden', 'inert', 'aria-modal'].includes(m.attributeName!) && (el.matches?.(DIALOG_SEL) || el.parentElement === document.body)) {
					push('attr', { name: m.attributeName, from: m.oldValue, to: el.getAttribute(m.attributeName!), el: cssPath(el) })
				}
			}
		}
		checkFocusedRemoved()
	})
	mo.observe(document, {
		childList: true, subtree: true, attributes: true, attributeOldValue: true,
		attributeFilter: ['class', 'role', 'aria-modal', 'aria-hidden', 'inert', 'open'],
	})

	// ---- Files active row (R5, lead L1) --------------------------------------------------
	// Files' Enter and Delete hotkeys act on the "active" row, not on DOM focus. The row is marked with
	// .files-list__row--active and its fileid is in the route (/apps/files/<view>/<fileid>).
	const routeFileId = () => location.pathname.match(/\/apps\/files\/[^/]+\/(\d+)/)?.[1] ?? null
	const activeRow = () => {
		const rows = [...document.querySelectorAll('.files-list__row--active')]
		return { routeFileId: routeFileId(), rows: rows.map((r: any) => ({ name: r.getAttribute('data-cy-files-list-row-name'), fileid: r.getAttribute('data-cy-files-list-row-fileid') })) }
	}

	// ---- per-frame sampler + passive detectors -------------------------------------------
	const openModals = () => [...document.querySelectorAll(MODAL_SEL)].filter(visible)
	let lastLoc: string | undefined
	let lastActiveRow: string | undefined
	let frame = 0
	let lastActive: any
	let lastHasFocus: any
	let lastTrap: any
	let bodySince: number | null = null
	let outsideKey: string | null = null
	const loop = () => {
		frame++
		const a = document.activeElement
		if (a !== lastActive) {
			lastActive = a
			push('active', { frame, el: describe(a) })
			noteFocused(a)
		}
		const hf = document.hasFocus()
		if (hf !== lastHasFocus) { lastHasFocus = hf; push('has-focus', { value: hf }) }
		const ts = Array.isArray(w._nc_focus_trap) ? w._nc_focus_trap.length : null
		if (ts !== lastTrap) { lastTrap = ts; push('trap-stack', { length: ts }) }
		const loc = location.pathname + location.search
		if (loc !== lastLoc) { lastLoc = loc; push('location', { path: loc }) }
		const ar = activeRow()
		const arKey = JSON.stringify(ar)
		if (arKey !== lastActiveRow) { lastActiveRow = arKey; push('active-row', ar) }
		if (armed) {
			// Detector: focus on body (or nowhere).
			const onBody = !a || a === document.body || a === document.documentElement
			if (onBody && bodySince === null) {
				bodySince = now()
				push('detector', { detector: 'focus-on-body', phase: 'start', sinceInput: lastInput ? Math.round((now() - lastInput.t) * 10) / 10 : null, lastInput })
			} else if (!onBody && bodySince !== null) {
				push('detector', { detector: 'focus-on-body', phase: 'end', duration: Math.round((now() - bodySince) * 10) / 10, el: describe(a) })
				bodySince = null
			}
			// Detector: focus outside every open modal dialog.
			const modals = openModals()
			if (modals.length && !onBody && !modals.some(m => m.contains(a))) {
				const key = `${eid(a)}|${modals.map(did).join(',')}`
				if (key !== outsideKey) {
					outsideKey = key
					push('detector', {
						detector: 'outside-modal', el: describe(a),
						modals: modals.map(m => ({ dialog: did(m), name: accName(m).slice(0, 40), transition: transitionClasses(m) })),
						sinceInput: lastInput ? Math.round((now() - lastInput.t) * 10) / 10 : null,
					})
				}
			} else outsideKey = null
		}
		checkFocusedRemoved()
		requestAnimationFrame(loop)
	}
	requestAnimationFrame(loop)

	// ---- API for the harness (read-only) -------------------------------------------------
	w.__fc = {
		version: 1,
		drain: () => events.splice(0, events.length),
		now,
		active: () => describe(document.activeElement),
		dialogState: () => {
			const ds = [...document.querySelectorAll(DIALOG_SEL)].filter(visible)
			return {
				present: ds.length > 0,
				moving: ds.some(d => transitionClasses(d).length > 0),
				dialogs: ds.map(d => ({ dialog: did(d), name: accName(d).slice(0, 40) })),
			}
		},
		snapshot: () => ({
			t: now(),
			timeOrigin: performance.timeOrigin,
			location: location.pathname + location.search,
			activeRow: activeRow(),
			active: describe(document.activeElement),
			hasFocus: document.hasFocus(),
			trapStack: Array.isArray(w._nc_focus_trap) ? w._nc_focus_trap.length : null,
			frame,
			dialogs: [...document.querySelectorAll(DIALOG_SEL)].map(d => ({
				...brief(d), visible: visible(d), opacity: getComputedStyle(d).opacity,
				transition: transitionClasses(d), vue: vueInfo(d),
			})),
			navLinks: [...document.querySelectorAll('.navigation-list__link')].map((a: any) => ({
				name: accName(a), ariaCurrent: a.getAttribute('aria-current'),
				inViewport: (() => { const r = a.getBoundingClientRect(); return visible(a) && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth })(),
				visualCurrent: /--active\b/.test(String(a.className)), cls: String(a.className),
			})),
			scroll: Object.fromEntries(['.dialog__content', '.app-settings__content > div', '.dialog__wrapper', '.modal-container__content']
				.map(sel => [sel, (document.querySelector(sel) as any)?.scrollTop ?? null])),
		}),
	}
}
