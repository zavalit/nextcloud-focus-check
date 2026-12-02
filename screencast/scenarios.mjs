// The nine screencast scenarios, with the steps to reproduce each one by hand.
// Used by screencast/try.mjs (manual runs) and screencast/convert.mjs (the viewer page).
// Every manual run starts the same way: Files at Projects/focus-fixtures/ (folder just reset), fresh page,
// no active row, keyboard focus on charlie.txt's Actions (⋯) button.

export const START = 'Focus starts on charlie.txt\'s Actions (⋯) button. Use only the keyboard from here on; do not click inside the page.'

export const SCENARIOS = [
	{
		id: 'A-1-close-button', lead: 'A', title: 'Close the "Move or copy" picker with its Close button',
		expected: 'Focus returns to charlie.txt\'s Actions (⋯) button.',
		steps: [
			'Enter: the row menu opens.',
			'ArrowDown until "Move or copy" is focused, then Space (not Enter; see L1).',
			'The picker "Choose destination" opens, with focus in "Filter file list". Tab until the Close (×) button is focused, then Enter.',
			'Check: focus should be on charlie.txt\'s ⋯. It is on <body> (red frame). Press Tab once: focus starts again at the top of the page.',
		],
		watch: 'Right after Space on "Move or copy", the red frame flashes briefly: the menu has closed and focus is on <body> until the picker takes it (see the log). After Enter on Close, the red frame comes back and stays.',
	},
	{
		id: 'A-2-copy', lead: 'A', title: 'Copy charlie.txt to "single" with the picker',
		expected: 'Focus returns to charlie.txt\'s Actions (⋯) button.',
		steps: [
			'Enter: the row menu opens.',
			'ArrowDown until "Move or copy" is focused, then Space.',
			'In the picker, Tab to the folder "single" in its list, then Enter: the picker opens that folder.',
			'Tab to "Copy to single", then Enter.',
			'Check: focus should be on charlie.txt\'s ⋯. It is on <body> (red frame). The copy is real; the folder is reset when you close the window.',
		],
		watch: 'The same brief red flash when the picker opens. After "Copy to single" the picker closes and the red frame stays: focus did not go back to the Actions button.',
	},
	{
		id: 'A-3-move', lead: 'A', title: 'Move charlie.txt to "single" with the picker',
		expected: 'charlie.txt\'s row is gone, so focus goes to the next row (delta.txt) or to the file list.',
		steps: [
			'Enter: the row menu opens.',
			'ArrowDown until "Move or copy" is focused, then Space.',
			'In the picker, Tab to the folder "single" in its list, then Enter: the picker opens that folder.',
			'Tab to "Move to single", then Enter.',
			'Check: charlie.txt\'s row disappears. Focus should be on delta.txt\'s row or the list. It is on <body> (red frame). The folder is reset when you close the window.',
		],
		watch: 'The same brief red flash when the picker opens. After "Move to single" charlie.txt\'s row disappears; focus should go to delta.txt but the red frame shows it is on <body>.',
	},
	{
		id: 'L1-1-enter-on-actions', lead: 'L1', title: 'Enter on the row\'s Actions button',
		expected: 'The Actions menu opens.',
		steps: [
			'ArrowDown once. Focus stays on the ⋯ button, but Files makes the first row, "single", its active row (amber dashed box).',
			'Enter. Only while the active row is "single": if it is a text file, Enter opens it in the editor and locks it.',
			'Check: the menu should open. Instead Files opens the folder "single".',
		],
		watch: 'After ArrowDown, the magenta focus box stays on charlie.txt\'s ⋯ button while the amber dashed box (Files\' active row) jumps to "single". Enter then opens the folder "single" instead of the menu.',
	},
	{
		id: 'L1-2-enter-on-menuitem', lead: 'L1', title: 'Enter on the menu item "Move or copy"',
		expected: 'The "Move or copy" picker opens.',
		steps: [
			'ArrowDown once: the active row becomes "single" (amber dashed box); focus stays on ⋯.',
			'Space: the row menu opens.',
			'ArrowDown until "Move or copy" is focused (the active row stays "single").',
			'Enter.',
			'Check: the picker should open. Instead Files opens the folder "single".',
		],
		watch: 'Space opens the menu, ArrowDown reaches "Move or copy" with the active row still on "single". Enter on the item opens the folder "single"; no picker.',
	},
	{
		id: 'L1-3-space-on-menuitem', lead: 'L1', control: true, title: 'Space on the menu item "Move or copy"',
		expected: 'The "Move or copy" picker opens.',
		steps: [
			'ArrowDown once: the active row becomes "single"; focus stays on ⋯.',
			'Space: the row menu opens.',
			'ArrowDown until "Move or copy" is focused.',
			'Space (not Enter).',
			'Check: the picker opens. This is the control: the item works, only Enter is taken by the active row.',
		],
		watch: 'Control. The same path, but Space on the item: the picker opens. The item works; only Enter is taken by the active row.',
	},
	{
		id: 'L1-4-enter-on-new', lead: 'L1', impact: true, title: 'Enter on the "New" button',
		expected: 'The "New" menu opens.',
		steps: [
			'ArrowDown once: the active row becomes "single"; focus stays on ⋯.',
			'Shift+Tab until the toolbar\'s "New" button is focused.',
			'Enter.',
			'Check: the "New" menu should open. Instead Files opens the folder "single".',
		],
		watch: 'Impact check. With "single" still the active row, Shift+Tab up to "New" and press Enter: the folder "single" opens instead of the New menu.',
	},
	{
		id: 'L2-1-escape-in-filter', lead: 'L2', title: 'Escape while focus is in the picker\'s filter field',
		expected: 'Escape closes the picker.',
		steps: [
			'Enter: the row menu opens.',
			'ArrowDown until "Move or copy" is focused, then Space.',
			'The picker opens with focus in its empty "Filter file list" field. Press Escape.',
			'Check: the picker should close. It stays open; pressing Escape again changes nothing.',
		],
		watch: 'The picker opens with focus in its empty filter field. Escape is pressed (see the key chip and the log) and nothing happens: the picker is still open 3 s later.',
	},
	{
		id: 'L2-2-escape-after-tab', lead: 'L2', control: true, title: 'One Tab out of the filter field, then Escape',
		expected: 'Escape closes the picker.',
		steps: [
			'Enter: the row menu opens.',
			'ArrowDown until "Move or copy" is focused, then Space.',
			'The picker opens with focus in "Filter file list". Tab once: focus moves to "All files".',
			'Escape.',
			'Check: the picker closes (control). Then focus is on <body> (red frame), which is lead A again.',
		],
		watch: 'Control. One Tab to "All files", then Escape: the picker closes. Focus then lands on <body> (red frame), which is lead A again.',
	},
]

export const findScenario = q => {
	const k = String(q ?? '').toLowerCase()
	return SCENARIOS.find(s => s.id.toLowerCase() === k) ?? SCENARIOS.filter(s => s.id.toLowerCase().startsWith(k)).at(0) ?? null
}
