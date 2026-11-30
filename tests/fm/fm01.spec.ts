// FM-01: Basic modal focus lifecycle (plan §7.1). Files settings, Vue 2 / @nextcloud/vue 8.42.0.
// Prediction (desk check F5, F8): PASS. Initial focus on the first nav link "General"; the close
// button is last in the Tab order. Runs under both motion preferences.
import { test, press, tabTo, tabSequence, cycleOf, isReverseCycle, focusedHandle, handleState,
	waitDialogStable, waitDialogGone, openFiles, type Desc } from '../support/harness.ts'

const names = (seq: Desc[]) => seq.map(d => d?.name || d?.tag)
const outside = (seq: Desc[]) => seq.map((d, i) => ({ i: i + 1, d })).filter(x => !x.d?.inDialog).map(x => ({ press: x.i, el: x.d }))

test('FM-01 basic modal focus lifecycle', async ({ page, startRun }) => {
	const rec = await startRun('FM-01', 'default')
	await openFiles(page, rec)

	// 1. Reach the invoker by keyboard.
	let reach = await tabTo(page, rec, /^Files settings$/)
	if (!reach.found) return rec.blocked('FM01-reach', 'tabTo("Files settings") did not reach the control')
	let invoker = await focusedHandle(page)
	await rec.checkpoint('invoker-focused')

	// 2. Open with Enter; initial focus.
	await press(page, rec, 'Enter')
	let st = await waitDialogStable(page, rec)
	if (!st.stable) return rec.blocked('FM01-open', 'Files settings dialog did not become stable within 5 s')
	const open = await rec.checkpoint('open-stable')
	rec.check({ id: 'FM01-initial-in-dialog', source: 'APG', desc: 'Initial focus is inside the dialog', pass: !!open.active?.inDialog, actual: open.active })
	rec.check({ id: 'FM01-initial-element', source: 'UX', desc: 'Element with initial focus', pass: null,
		expected: 'General (first nav link)', actual: open.active?.name, matchesPrediction: open.active?.name === 'General' })
	// Plan §5: the 1440×900 viewport must keep the NcAppSettingsDialog navigation visible.
	rec.observe('FM01-nav-in-viewport', { links: open.navLinks.length, allInViewport: open.navLinks.length > 0 && open.navLinks.every((l: any) => l.inViewport) })

	// 3. Tab ×40 and Shift+Tab ×40: containment and wrap.
	const fwd = await tabSequence(page, rec, 40, false)
	const fc = cycleOf([open.active, ...fwd])
	rec.check({ id: 'FM01-tab-contained', source: 'APG', desc: 'Every Tab target (40 presses) is inside the dialog', pass: outside(fwd).length === 0, actual: outside(fwd) })
	rec.check({ id: 'FM01-tab-wraps', source: 'APG', desc: 'Tab order wraps inside the dialog', pass: fc.wraps, actual: { cycleLength: fc.cycle.length } })
	rec.observe('FM01-tab-order', { order: names(fc.cycle), last: fc.last?.name, prediction: 'close button is last in Tab order',
		matchesPrediction: /close/i.test(fc.last?.name ?? '') })
	await rec.checkpoint('after-tab')

	const back = await tabSequence(page, rec, 40, true)
	const here = fwd.at(-1) ?? open.active
	const bc = cycleOf([here, ...back])
	rec.check({ id: 'FM01-shift-tab-contained', source: 'APG', desc: 'Every Shift+Tab target (40 presses) is inside the dialog', pass: outside(back).length === 0, actual: outside(back) })
	rec.check({ id: 'FM01-shift-tab-wraps', source: 'APG', desc: 'Shift+Tab order wraps inside the dialog', pass: bc.wraps, actual: { cycleLength: bc.cycle.length } })
	rec.observe('FM01-shift-tab-order', { order: names(bc.cycle), reverseOfTabOrder: isReverseCycle(fc.cycle, bc.cycle) })
	await rec.checkpoint('after-shift-tab')

	// 4. Escape closes and returns focus to the invoker.
	await press(page, rec, 'Escape')
	let gone = await waitDialogGone(page, rec)
	const afterEsc = await rec.checkpoint('after-escape')
	let inv = await handleState(invoker)
	rec.check({ id: 'FM01-escape-closes', source: 'APG', desc: 'Escape closes the dialog', pass: gone.gone, actual: gone })
	rec.check({ id: 'FM01-escape-return', source: 'APG', desc: 'After Escape, focus is on the invoking element', pass: inv.focused,
		expected: 'Files settings', actual: { active: afterEsc.active, invokerConnected: inv.connected } })

	// 5. Reopen, reach the close button with Shift+Tab, press Enter.
	if (!inv.focused) {
		reach = await tabTo(page, rec, /^Files settings$/)
		if (!reach.found) return rec.blocked('FM01-reach-2', 'could not reach "Files settings" again after Escape')
		invoker = await focusedHandle(page)
	}
	await press(page, rec, 'Enter')
	st = await waitDialogStable(page, rec)
	if (!st.stable) return rec.blocked('FM01-reopen', 'dialog did not become stable on reopen')
	const reopen = await rec.checkpoint('reopen-stable')
	rec.check({ id: 'FM01-reopen-initial-in-dialog', source: 'APG', desc: 'On reopen, initial focus is inside the dialog', pass: !!reopen.active?.inDialog, actual: reopen.active })

	const close = await tabTo(page, rec, /close/i, { reverse: true, max: 40 })
	if (!close.found) return rec.blocked('FM01-close-reach', 'Shift+Tab did not reach a control named /close/i within 40 presses')
	rec.observe('FM01-close-button', { name: close.target?.name, tag: close.target?.tag, shiftTabPresses: close.presses })
	await press(page, rec, 'Enter')
	gone = await waitDialogGone(page, rec)
	const afterClose = await rec.checkpoint('after-close-button')
	inv = await handleState(invoker)
	rec.check({ id: 'FM01-close-closes', source: 'APG', desc: 'The close button closes the dialog', pass: gone.gone, actual: gone })
	rec.check({ id: 'FM01-close-return', source: 'APG', desc: 'After the close button, focus is on the invoking element', pass: inv.focused,
		expected: 'Files settings', actual: { active: afterClose.active, invokerConnected: inv.connected } })
})
