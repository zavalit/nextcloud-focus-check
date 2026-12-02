// Host-side step after `npm run screencast`: converts the recorded videos to MP4 and writes a viewer page.
//   npm run screencast:convert
// Input:  results/screencast-runs/manifest.jsonl (one line per recorded scenario; the latest per project and
//         scenario wins) and the Playwright videos it points to (test-results/screencast/<test>/video.webm).
// Output: report/screencasts/<project>/<id>.mp4, <id>.jpg (the last frame, with the verdict card) and
//         report/screencasts/index.html. Needs ffmpeg with libx264 on PATH.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SCENARIOS, START } from './scenarios.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const OUT = join(ROOT, 'report/screencasts')
const manifest = join(ROOT, 'results/screencast-runs/manifest.jsonl')
if (!existsSync(manifest)) throw new Error(`no ${manifest}: run npm run screencast first`)

const latest = new Map()
for (const line of readFileSync(manifest, 'utf8').trim().split('\n')) {
	const m = JSON.parse(line)
	latest.set(`${m.project}/${m.id}`, m)
}

const LEADS = [
	['A', 'Lead A: focus is lost when the "Move or copy" picker closes', 'The picker is opened from a file row\'s Actions menu. When it closes (Close, Copy or Move), focus should return to the row\'s Actions button, or to the next row if the row is gone. It goes to <body> instead, so a keyboard user loses their place.'],
	['L1', 'Lead L1: Enter does what the "active row" wants, not what has focus', 'After an arrow key, Files marks a row as active (amber dashed box) even while focus is on another control (magenta box). Enter then runs the active row\'s default action (here: open the folder "single") instead of activating the focused button or menu item. Space still works.'],
	['L2', 'Lead L2: Escape does not close the picker from its filter field', 'The picker opens with focus in its filter field. Escape is ignored while focus is in a text field, so Escape does nothing until the user Tabs out of the field.'],
]

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const items = []
for (const m of latest.values()) {
	const src = join(ROOT, m.outputDir, 'video.webm')
	if (!existsSync(src)) { console.warn(`skip ${m.project}/${m.id}: no ${src}`); continue }
	const dir = join(OUT, m.project)
	mkdirSync(dir, { recursive: true })
	const mp4 = join(dir, `${m.id}.mp4`), jpg = join(dir, `${m.id}.jpg`)
	// Trim the page load: start 0.3 s before the first frame that shows the overlay's dark caption bar
	// (the Nextcloud header under it is blue, and the page is white while it loads).
	let ss = '0'
	const det = execFileSync('sh', ['-c', 'ffmpeg -v info -i "$1" -vf "crop=180:40:1200:5,blackframe=amount=60:threshold=40" -f null - 2>&1 | grep -m1 -o " t:[0-9.]*" || true', 'sh', src]).toString().match(/t:([0-9.]+)/)
	if (det) ss = Math.max(0, Number(det[1]) - 0.3).toFixed(2)
	// Re-encode only when the recording is newer than the MP4.
	if (!existsSync(mp4) || statSync(src).mtimeMs > statSync(mp4).mtimeMs) execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', ss, '-i', src, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4])
	if (!existsSync(jpg) || statSync(mp4).mtimeMs > statSync(jpg).mtimeMs) execFileSync('ffmpeg', ['-v', 'error', '-y', '-sseof', '-1', '-i', mp4, '-frames:v', '1', '-q:v', '3', '-update', '1', jpg])
	const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4]).toString().trim())
	items.push({ ...m, mp4: `${m.project}/${m.id}.mp4`, jpg: `${m.project}/${m.id}.jpg`, dur })
	console.log(`${m.project}/${m.id}: ${m.status} · ${dur.toFixed(1)} s → ${mp4}`)
}
items.sort((a, b) => a.project.localeCompare(b.project) || a.id.localeCompare(b.id))

const SC = Object.fromEntries(SCENARIOS.map(s => [s.id, s]))
const card = it => `
<article class="card" id="${esc(it.project)}-${esc(it.id)}">
  <header><h3>${esc(it.title.replace(/^Lead \w+( \w+)? · /, ''))}</h3><span class="pill ${esc(it.status)}">${esc(it.status)}</span>${/control/.test(it.title) ? '<span class="tag">control</span>' : /impact/.test(it.title) ? '<span class="tag">impact check</span>' : ''}</header>
  <p class="watch"><b>Watch for:</b> ${esc(SC[it.id]?.watch ?? '')}</p>
  <video controls preload="metadata" playsinline poster="${esc(it.jpg)}" src="${esc(it.mp4)}"></video>
  <div class="speed" role="group" aria-label="Playback speed">Speed: ${[0.25, 0.5, 1].map(r => `<button type="button" data-rate="${r}"${r === 1 ? ' aria-pressed="true"' : ''}>${r}×</button>`).join('')}<span class="dur">${it.dur.toFixed(0)} s · ${esc(it.project)}</span></div>
  <dl><dt>Expected</dt><dd>${esc(it.expected)}</dd><dt>Actual</dt><dd><b>${esc(it.actual)}</b></dd>${it.note ? `<dt>Note</dt><dd>${esc(it.note)}</dd>` : ''}</dl>
  <details class="try"><summary>Try it yourself: <code>npm run try -- ${esc(it.id.split('-').slice(0, 2).join('-'))}</code></summary>
    <p>${esc(START)} The command resets the folder, opens a browser logged in as the test user, and Tabs to that button for you. Click the window's title bar (not the page) before you start.</p>
    <ol>${(SC[it.id]?.steps ?? []).map(t => `<li>${esc(t)}</li>`).join('')}</ol>
  </details>
  <p class="src">Run record: <code>${esc(it.run)}</code></p>
</article>`

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nextcloud focus spike: screencasts</title>
<style>
  :root { color-scheme: light dark; --bg: #fafafa; --fg: #18181b; --mut: #52525b; --card: #fff; --line: #e4e4e7; }
  @media (prefers-color-scheme: dark) { :root { --bg: #111113; --fg: #f4f4f5; --mut: #a1a1aa; --card: #1c1c1f; --line: #2e2e33; } }
  body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.5 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
  main { max-width: 1120px; margin: 0 auto; padding: 32px 20px 64px; }
  h1 { font-size: 28px; margin: 0 0 8px; } h2 { font-size: 22px; margin: 48px 0 6px; } h3 { font-size: 17px; margin: 0; }
  p { margin: 0 0 12px; } .lead { color: var(--mut); max-width: 75ch; }
  .legend { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 10px 20px; padding: 16px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); margin: 20px 0; font-size: 14.5px; }
  .sw { display: inline-block; width: 22px; height: 14px; border-radius: 3px; vertical-align: -2px; margin-right: 8px; }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 18px; margin: 18px 0; }
  .card header { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; flex-wrap: wrap; }
  .pill { font: 700 12.5px/1 system-ui, sans-serif; padding: 5px 9px; border-radius: 999px; color: #fff; background: #52525b; }
  .pill.FAIL { background: #dc2626; } .pill.PASS { background: #15803d; }
  .tag { font-size: 12.5px; color: var(--mut); border: 1px solid var(--line); border-radius: 999px; padding: 3px 9px; }
  .watch { font-size: 15px; }
  video { width: 100%; aspect-ratio: 1440 / 900; background: #000; border-radius: 8px; display: block; }
  .speed { display: flex; gap: 6px; align-items: center; margin: 8px 0 12px; font-size: 14px; color: var(--mut); }
  .speed button { font: inherit; padding: 3px 10px; border-radius: 6px; border: 1px solid var(--line); background: transparent; color: var(--fg); cursor: pointer; }
  .speed button[aria-pressed="true"] { background: var(--fg); color: var(--bg); }
  .dur { margin-left: auto; }
  dl { display: grid; grid-template-columns: 90px 1fr; gap: 4px 12px; margin: 0; font-size: 15px; } dt { color: var(--mut); font-weight: 600; } dd { margin: 0; }
  .src { margin: 10px 0 0; font-size: 12.5px; color: var(--mut); } code { font-size: 12px; }
  nav a { margin-right: 14px; }
  .try { margin-top: 12px; border-top: 1px solid var(--line); padding-top: 10px; font-size: 15px; }
  .try summary { cursor: pointer; font-weight: 600; } .try p { margin: 8px 0 4px; color: var(--mut); } .try ol { margin: 4px 0 0; padding-left: 22px; }
</style></head>
<body><main>
<h1>Screencasts of the three leads</h1>
<p class="lead">Each video replays one scenario from the spike with the same keyboard-only steps as the verdict runs in <code>tests/fm/lead-*.spec.ts</code>. The overlay makes keyboard focus visible. These are demonstration runs recorded separately: they are slower, they are narrated, and they are not part of the verdict counts. The result shown on each card and at the end of each video was read from the page in that recording.</p>
<nav>${LEADS.map(([k, t]) => `<a href="#${k}">${esc(t.split(':')[0])}</a>`).join('')}</nav>
<div class="legend">
  <div><span class="sw" style="border:3px solid #e11d8f"></span><b>Magenta box</b>: the element with keyboard focus (<code>document.activeElement</code>).</div>
  <div><span class="sw" style="border:2px dashed #d97706;background:rgba(251,191,36,.15)"></span><b>Amber dashed box</b>: Files' "active row" (what Enter acts on in Files). Hidden while a dialog is open; the panel still names it.</div>
  <div><span class="sw" style="border:4px solid #dc2626"></span><b>Red frame</b>: nothing has focus (<code>&lt;body&gt;</code>). The next Tab starts from the top of the page.</div>
  <div><span class="sw" style="background:#18181b"></span><b>Top bar</b>: the scenario, what should happen, the current step, and the last key pressed.</div>
  <div><span class="sw" style="background:#18181b"></span><b>Bottom-right panel</b>: current focus, active row, and a log of keys and focus moves with milliseconds since the key.</div>
  <div><b>Tip</b>: the drop to <code>&lt;body&gt;</code> while the picker opens lasts about 0.2 s. Use 0.25× around the Space key, or read it in the log.</div>
</div>
${LEADS.map(([k, t, intro]) => `<section id="${k}"><h2>${esc(t)}</h2><p class="lead">${esc(intro)}</p>${items.filter(i => i.lead === k).map(card).join('')}</section>`).join('\n')}
</main>
<script>
document.querySelectorAll('.card').forEach(c => {
  const v = c.querySelector('video')
  c.querySelectorAll('.speed button').forEach(b => b.addEventListener('click', () => {
    v.playbackRate = Number(b.dataset.rate)
    c.querySelectorAll('.speed button').forEach(x => x.setAttribute('aria-pressed', String(x === b)))
  }))
})
</script>
</body></html>
`
writeFileSync(join(OUT, 'index.html'), html)
console.log(`${items.length} videos → ${join(OUT, 'index.html')}`)
