// Tracer self-test: proves that each passive detector can fire, on a synthetic page served by
// page.route (no Nextcloud involved). The synthetic page's own script causes the focus problems;
// the harness only sends keyboard input. Results go to results/selftest/, not into the matrix.
import { test, expect, press, active, tabTo } from '../support/harness.ts'

const HTML = `<!doctype html><meta charset="utf-8"><title>tracer self-test</title>
<button id="a">Remove me</button> <button id="b">Late target</button> <button id="c">Open modal</button>
<div id="m" role="dialog" aria-modal="true" aria-label="Fake modal" hidden><button>Inside</button></div>
<script>
a.addEventListener('keydown', e => { if (e.key === 'Enter') a.remove() })              // focused element removed -> body
b.addEventListener('keydown', e => { if (e.key === 'Enter') setTimeout(() => c.focus(), 800) }) // late focus change
c.addEventListener('keydown', e => { if (e.key === 'Enter') m.hidden = false })         // modal opens, focus stays outside
</script>`

test('tracer detectors fire on a synthetic page', async ({ page, startRun }) => {
	await page.route('http://selftest.local/', r => r.fulfill({ contentType: 'text/html', body: HTML }))
	await page.goto('http://selftest.local/')
	const rec = await startRun('SELFTEST', 'detectors', { rawRoot: 'results/selftest' })
	await press(page, rec, 'Tab')               // -> "Remove me"
	await press(page, rec, 'Enter')             // page removes it: focused-removed + focus-on-body
	await page.waitForTimeout(300)
	await press(page, rec, 'Tab')               // sequential navigation continues -> "Late target"
	await press(page, rec, 'Enter')             // page focuses "Open modal" 800 ms later: late-focus
	await page.waitForTimeout(1200)
	expect((await active(page))?.name).toBe('Open modal')
	await press(page, rec, 'Enter')             // modal shown, focus stays on "Open modal": outside-modal
	await page.waitForTimeout(300)
	await rec.drain()
	const lines = (await import('node:fs')).readFileSync(rec.file, 'utf8').trim().split('\n').map(l => JSON.parse(l))
	const fired = new Set(lines.filter(l => l.type === 'detector').map(l => l.detector))
	rec.observe('SELFTEST-fired', { detectors: [...fired].sort() })
	for (const d of ['focused-removed', 'focus-on-body', 'late-focus', 'outside-modal']) expect.soft(fired.has(d), `detector ${d} fired`).toBe(true)
})

// R5 guard: tabTo must not Tab through an editor (the Phase 2b probe typed tabs into a fixture this way)
// and must give up when Tab stops moving focus. The synthetic pages' own scripts capture Tab.
const EDITOR_HTML = `<!doctype html><meta charset="utf-8"><title>tabTo editor self-test</title>
<button>One</button> <div id="ed" contenteditable="true" aria-label="Editor">x</div> <button>After editor</button>
<script>ed.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); document.execCommand('insertText', false, '\\t') } })</script>`
const TRAP_HTML = `<!doctype html><meta charset="utf-8"><title>tabTo trap self-test</title>
<button>Start</button> <button id="t">Trap</button> <button>Beyond</button>
<script>t.addEventListener('keydown', e => { if (e.key === 'Tab') e.preventDefault() })</script>`

test('tabTo stops at an editable region and at a Tab trap', async ({ page, startRun }) => {
	await page.route('http://selftest.local/editor', r => r.fulfill({ contentType: 'text/html', body: EDITOR_HTML }))
	await page.route('http://selftest.local/trap', r => r.fulfill({ contentType: 'text/html', body: TRAP_HTML }))
	await page.goto('http://selftest.local/editor')
	const rec = await startRun('SELFTEST', 'tabto-guard', { rawRoot: 'results/selftest' })
	expect(await tabTo(page, rec, /^After editor$/)).toMatchObject({ found: false, stopped: 'editable', presses: 2 })
	expect(await page.locator('#ed').textContent(), 'nothing was typed into the editor').toBe('x')
	await page.goto('http://selftest.local/trap')
	expect(await tabTo(page, rec, /^Beyond$/)).toMatchObject({ found: false, stopped: 'tab-captured', presses: 4 })
})
