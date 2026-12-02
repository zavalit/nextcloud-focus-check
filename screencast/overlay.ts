// Screencast overlay: makes keyboard focus visible in a recorded video. Injected with
// context.addInitScript(overlay) next to the tracer, so it must stay self-contained.
//
// It draws, on top of the page:
//   - a magenta box around document.activeElement (DOM focus), labelled with its role and name;
//   - a dashed amber box around Files' active row (.files-list__row--active), the thing lead L1 is about;
//   - a red frame around the viewport while focus is on <body> (after the first key press);
//   - a caption bar over the Nextcloud header (scenario, expectation, narration, last key);
//   - a panel in the bottom-right corner with the current focus and a log of keys and focus moves;
//   - a verdict card at the end of a scenario.
//
// Like the tracer it is READ-ONLY towards the app: no focus/blur, no preventDefault, passive capture
// listeners only. Everything lives in a CLOSED shadow root on a host appended to <html> (not <body>), so
// the tracer's MutationObserver, document.querySelectorAll and Playwright locators cannot see into it, and
// nothing in it can take focus (pointer-events: none, aria-hidden).
export function overlay() {
	const w = window as any
	if (w.__demo) return
	const state = {
		title: '', expected: '', say: '', armed: false, lastKey: null as null | { label: string; t: number },
		log: [] as { kind: 'key' | 'focus' | 'note'; text: string; bad?: boolean; t: number }[],
		verdict: null as null | { status: string; expected: string; actual: string; note?: string },
		steps: [] as string[],
	}
	let render = () => {}
	w.__demo = {
		scene: (title: string, expected: string) => { state.title = title; state.expected = expected; render() },
		say: (text: string) => { state.say = text; render() },
		note: (text: string) => { state.log.push({ kind: 'note', text, t: performance.now() }); render() },
		verdict: (v: any) => { state.verdict = v; render() },
		steps: (list: string[]) => { state.steps = list; render() }, // manual runs (screencast/try.mjs)
	}

	const start = () => {
		const host = document.createElement('div')
		host.setAttribute('aria-hidden', 'true')
		host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;contain:strict'
		const root = host.attachShadow({ mode: 'closed' })
		root.innerHTML = `<style>
			:host, * { box-sizing: border-box; }
			div { font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
			.bar { position: fixed; left: 0; right: 0; top: 0; height: 50px; background: rgba(17,17,20,.94); color: #fff;
				display: flex; align-items: center; gap: 14px; padding: 0 14px; }
			.badge { font: 700 13px/1 system-ui, sans-serif; padding: 6px 9px; border-radius: 6px; background: #6d28d9; white-space: nowrap; }
			.txt { flex: 1; min-width: 0; }
			.exp { font-size: 12px; color: #c4c4cc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
			.exp b { color: #fff; font-weight: 600; }
			.say { font-size: 16.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; }
			.key { font: 700 18px/1 ui-monospace, Menlo, monospace; padding: 7px 12px; border-radius: 7px; background: #fff; color: #111;
				border-bottom: 3px solid #999; min-width: 64px; text-align: center; transition: opacity .6s; white-space: nowrap; }
			.ring { position: fixed; border: 3px solid #e11d8f; border-radius: 6px; box-shadow: 0 0 0 3px rgba(225,29,143,.25); display: none;
				transition: left .08s, top .08s, width .08s, height .08s; }
			.ring .tag, .row .tag { position: absolute; left: -3px; bottom: 100%; margin-bottom: 3px; font: 600 12px/1.2 system-ui, sans-serif;
				padding: 3px 6px; border-radius: 4px; white-space: nowrap; max-width: 520px; overflow: hidden; text-overflow: ellipsis; }
			.ring .tag { background: #e11d8f; color: #fff; }
			.ring.flip .tag { bottom: auto; top: 100%; margin: 3px 0 0; }
			.row { position: fixed; border: 2px dashed #d97706; border-radius: 4px; background: rgba(251,191,36,.10); display: none; }
			.row .tag { background: #d97706; color: #fff; left: auto; right: -2px; }
			.lost { position: fixed; inset: 0; border: 8px solid #dc2626; display: none; }
			.panel { position: fixed; right: 12px; bottom: 12px; width: 252px; background: rgba(17,17,20,.92); color: #eee; border-radius: 10px;
				padding: 10px 12px; font-size: 12px; }
			.panel h4 { margin: 0 0 3px; font: 600 10.5px/1.2 system-ui, sans-serif; letter-spacing: .06em; text-transform: uppercase; color: #a1a1aa; }
			.now { font-size: 14px; font-weight: 700; color: #f9a8d4; margin-bottom: 8px; word-break: break-word; }
			.now.bad { color: #fca5a5; }
			.act { font-size: 13px; font-weight: 600; color: #fcd34d; margin-bottom: 8px; }
			ol { list-style: none; margin: 0; padding: 0; }
			li { padding: 2px 0; border-top: 1px solid rgba(255,255,255,.07); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
			li.lk { color: #fff; font-family: ui-monospace, Menlo, monospace; }
			li.lf { color: #f9a8d4; padding-left: 10px; }
			li.lf.bad { color: #fca5a5; font-weight: 700; }
			li.ln { color: #93c5fd; padding-left: 10px; }
			li .ms { color: #a1a1aa; font-family: ui-monospace, Menlo, monospace; }
			.steps { position: fixed; left: 12px; bottom: 12px; width: 250px; background: rgba(17,17,20,.92); color: #eee; border-radius: 10px;
				padding: 10px 12px 10px 14px; font-size: 12.5px; line-height: 1.4; display: none; }
			.steps h4 { margin: 0 0 4px; font: 600 10.5px/1.2 system-ui, sans-serif; letter-spacing: .06em; text-transform: uppercase; color: #a1a1aa; }
			.steps li { white-space: normal; overflow: visible; border: 0; padding: 2px 0 2px 16px; text-indent: -16px; }
			.steps li b { display: inline-block; width: 16px; text-indent: 0; color: #a1a1aa; }
			.verdict { position: fixed; left: 50%; top: 470px; transform: translateX(-50%); width: 660px; background: #fff; color: #111;
				border-radius: 12px; box-shadow: 0 12px 40px rgba(0,0,0,.35); overflow: hidden; display: none; }
			.verdict .hd { padding: 10px 16px; font: 800 20px/1.2 system-ui, sans-serif; color: #fff; }
			.verdict .hd.FAIL { background: #dc2626; } .verdict .hd.PASS { background: #16a34a; } .verdict .hd.BLOCKED, .verdict .hd.INCONCLUSIVE { background: #52525b; }
			.verdict .bd { padding: 12px 16px 14px; font-size: 15.5px; line-height: 1.45; }
			.verdict .bd div + div { margin-top: 6px; }
			.verdict .lbl { display: inline-block; width: 82px; color: #71717a; font-weight: 600; }
			.verdict .note { color: #52525b; font-size: 13.5px; }
		</style>
		<div class="lost"></div>
		<div class="row"><span class="tag"></span></div>
		<div class="bar"><div class="badge"></div><div class="txt"><div class="exp"></div><div class="say"></div></div><div class="key"></div></div>
		<div class="panel"><h4>Keyboard focus now</h4><div class="now"></div><h4>Files' active row</h4><div class="act"></div><h4>Log (ms after the key)</h4><ol></ol></div>
		<div class="verdict"><div class="hd"></div><div class="bd"></div></div>
		<div class="steps"><h4>Your steps</h4><ol></ol></div>
		<div class="ring"><span class="tag"></span></div>`
		document.documentElement.appendChild(host)
		const $ = (s: string) => root.querySelector(s) as HTMLElement
		const ring = $('.ring'), ringTag = $('.ring .tag'), row = $('.row'), rowTag = $('.row .tag'), lost = $('.lost')
		const bar = $('.bar'), badge = $('.badge'), exp = $('.exp'), say = $('.say'), key = $('.key')
		const now = $('.now'), act = $('.act'), ol = $('.panel ol'), verdict = $('.verdict'), steps = $('.steps')
		const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c])

		const isBody = (a: Element | null) => !a || a === document.body || a === document.documentElement
		const label = (a: Element | null) => {
			if (isBody(a)) return '<body> — nothing focused'
			const d = w.__fc?.active?.() ?? { tag: a!.tagName.toLowerCase() }
			let name = String(d.name ?? '').replace(/\s+/g, ' ').trim()
			if (name.length > 38) name = name.slice(0, 36) + '…'
			const r = a!.closest?.('[data-cy-files-list-row-name]')?.getAttribute('data-cy-files-list-row-name')
			const kind = d.role ? d.role : d.tag
			return `${kind}${name ? ` “${name}”` : ''}${r ? ` · row ${r}` : ''}${d.inDialog ? ' · in dialog' : ''}`
		}

		render = () => {
			const [lead, ...rest] = state.title.split(' · ')
			badge.textContent = lead || 'Screencast'
			bar.style.display = state.title ? 'flex' : 'none'
			exp.innerHTML = `${esc(rest.join(' · '))}${state.expected ? ` &nbsp;—&nbsp; Expected: <b>${esc(state.expected)}</b>` : ''}`
			say.textContent = state.say
			ol.innerHTML = state.log.slice(-11).map(e => e.kind === 'key'
				? `<li class="lk">⌨ ${esc(e.text)}</li>`
				: `<li class="${e.kind === 'focus' ? 'lf' : 'ln'}${e.bad ? ' bad' : ''}">${e.kind === 'focus' ? '→ ' : '• '}${esc(e.text)}</li>`).join('')
			steps.style.display = state.steps.length ? 'block' : 'none'
			steps.querySelector('ol')!.innerHTML = state.steps.map((t, i) => `<li><b>${i + 1}.</b>${esc(t)}</li>`).join('')
			const v = state.verdict
			verdict.style.display = v ? 'block' : 'none'
			if (v) {
				verdict.querySelector('.hd')!.className = `hd ${v.status}`
				verdict.querySelector('.hd')!.textContent = v.status
				verdict.querySelector('.bd')!.innerHTML = `<div><span class="lbl">Expected</span>${esc(v.expected)}</div><div><span class="lbl">Actual</span><b>${esc(v.actual)}</b></div>${v.note ? `<div class="note">${esc(v.note)}</div>` : ''}`
			}
		}
		render()

		// Keys (trusted keydown, capture, passive): the chip in the bar and a log line.
		const opts = { capture: true, passive: true }
		window.addEventListener('keydown', (e: KeyboardEvent) => {
			if (!e.isTrusted || ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return
			state.armed = true
			const k = e.key === ' ' ? 'Space' : e.key
			const lbl = `${e.shiftKey && k !== 'Shift' ? 'Shift+' : ''}${k}`
			state.lastKey = { label: lbl, t: performance.now() }
			state.log.push({ kind: 'key', text: lbl, t: performance.now() })
			key.textContent = lbl
			key.style.opacity = '1'
			render()
		}, opts)

		// Per frame: follow the focused element and the active row; log focus and dialog changes.
		let lastA: Element | null | undefined
		let lastDialog = false
		const since = () => state.lastKey ? `+${Math.round(performance.now() - state.lastKey.t)} ms ` : ''
		const place = (el: HTMLElement, r: DOMRect, pad: number) => {
			el.style.left = `${r.left - pad}px`; el.style.top = `${r.top - pad}px`
			el.style.width = `${r.width + 2 * pad}px`; el.style.height = `${r.height + 2 * pad}px`
		}
		const tick = () => {
			const a = document.activeElement
			const bad = isBody(a)
			if (a !== lastA) {
				lastA = a
				if (state.armed) state.log.push({ kind: 'focus', text: `${since()}${label(a)}`, bad, t: performance.now() })
				render()
			}
			now.textContent = label(a)
			now.className = `now${bad && state.armed ? ' bad' : ''}`
			lost.style.display = bad && state.armed ? 'block' : 'none'
			if (!bad && a) {
				const r = a.getBoundingClientRect()
				if (r.width > 0 || r.height > 0) {
					place(ring, r, 4)
					ring.style.display = 'block'
					ring.classList.toggle('flip', r.top < 80)
					ringTag.textContent = `focus: ${label(a)}`
				} else ring.style.display = 'none'
			} else ring.style.display = 'none'

			const ar = document.querySelector('.files-list__row--active') as HTMLElement | null
			const arName = ar?.getAttribute('data-cy-files-list-row-name') ?? null
			act.textContent = arName ?? 'none'
			const dlg = [...document.querySelectorAll('[role="dialog"], .modal-mask')].some((d: any) => {
				const r = d.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(d).visibility !== 'hidden'
			})
			if (ar && !dlg) { place(row, ar.getBoundingClientRect(), 0); row.style.display = 'block'; rowTag.textContent = `Files' active row: ${arName}` }
			else row.style.display = 'none'
			if (dlg !== lastDialog) {
				lastDialog = dlg
				if (state.armed) state.log.push({ kind: 'note', text: `${since()}${dlg ? 'dialog opened' : 'dialog closed'}`, t: performance.now() })
				render()
			}
			if (state.lastKey && performance.now() - state.lastKey.t > 2500) key.style.opacity = '.35'
			requestAnimationFrame(tick)
		}
		requestAnimationFrame(tick)
	}
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true })
	else start()
}
