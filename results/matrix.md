# Results matrix

Generated 2026-11-30T10:12:17.113Z by `scripts/summarize.mjs` from 6 runs in `results/raw/`. Harness: `no-commit + content 6449f6f011ad`.

Result rules: plan §4 (header of `scripts/summarize.mjs`). Only APG/WCAG checks decide PASS/FAIL; UX checks are observations. Detector flags are leads, not verdicts.

| Case | Condition | NC | Browser | Motion | Runs | Result | Failing APG/WCAG checks | Runs with detector flags | Errors |
|---|---|---|---|---|---|---|---|---|---|
| FM-01 | default | 35 | chromium | no-preference | 3 | **PASS** | – | 3/3 | 0 |
| FM-01 | default | 35 | chromium | reduce | 3 | **PASS** | – | 3/3 | 0 |

## Cell details

### FM-01 | default | 35 | chromium | no-preference — PASS

- Browser 159.0.8154.6; harness no-commit+6449f6f011ad ×3; runs: r01: PASS, r02: PASS, r03: PASS
- APG/WCAG checks: FM01-initial-in-dialog [APG] 3/3; FM01-tab-contained [APG] 3/3; FM01-tab-wraps [APG] 3/3; FM01-shift-tab-contained [APG] 3/3; FM01-shift-tab-wraps [APG] 3/3; FM01-escape-closes [APG] 3/3; FM01-escape-return [APG] 3/3; FM01-reopen-initial-in-dialog [APG] 3/3; FM01-close-closes [APG] 3/3; FM01-close-return [APG] 3/3
- UX FM01-initial-element: General ×3 (matches prediction: true ×3)
- Observation FM01-nav-in-viewport: {"links":6,"allInViewport":true} ×3
- Observation FM01-tab-order: {"order":["General","Appearance","Additional settings","Warnings","WebDAV","Keyboard shortcuts","Sort favorites first","Sort folders before files","Enable folder tree view","All files","Personal files","Show hidden files","Show file type column","Show file extensions","Crop image previews","Show recommendations","Show folder description","Warn before changing a file extension","Warn before deleting a file","Copy to clipboard WebDAV URL","How to access files using WebDAV","Close"],"last":"Close","prediction":"close button is last in Tab order","matchesPrediction":true} ×3
- Observation FM01-shift-tab-order: {"order":["Warn before deleting a file","Warn before changing a file extension","Show folder description","Show recommendations","Crop image previews","Show file extensions","Show file type column","Show hidden files","Personal files","All files","Enable folder tree view","Sort folders before files","Sort favorites first","Keyboard shortcuts","WebDAV","Warnings","Additional settings","Appearance","General","Close","How to access files using WebDAV","Copy to clipboard WebDAV URL"],"reverseOfTabOrder":true} ×3
- Observation FM01-close-button: {"name":"Close","tag":"button","shiftTabPresses":1} ×3
- Dialogs (runtime Vue): Files settings: Vue 2 2.7.16 (__vue__) ×6
- Focus return (close key → first focus outside the dialog): Escape → Files settings ×3; Enter → Files settings ×3
- Timing medians (ms, in-page): addedAfterKey 30.8, trapFocusAfterKey 42.2, focusReturnAfterClose 5.4, removedAfterClose 302.7
- Detectors: **focus-on-body (persistent)**: – · **focus-on-body (transient <100 ms)**: 0 · **outside-modal**: Files settings while dialog entering ×6; Files settings while dialog leaving ×6 · **late-focus**: – · **focused-removed**: –
- Scroll events by container: dialog__content ×28 · trap stack max 1 · errors: – · console warnings 3

### FM-01 | default | 35 | chromium | reduce — PASS

- Browser 159.0.8154.6; harness no-commit+6449f6f011ad ×3; runs: r01: PASS, r02: PASS, r03: PASS
- APG/WCAG checks: FM01-initial-in-dialog [APG] 3/3; FM01-tab-contained [APG] 3/3; FM01-tab-wraps [APG] 3/3; FM01-shift-tab-contained [APG] 3/3; FM01-shift-tab-wraps [APG] 3/3; FM01-escape-closes [APG] 3/3; FM01-escape-return [APG] 3/3; FM01-reopen-initial-in-dialog [APG] 3/3; FM01-close-closes [APG] 3/3; FM01-close-return [APG] 3/3
- UX FM01-initial-element: General ×3 (matches prediction: true ×3)
- Observation FM01-nav-in-viewport: {"links":6,"allInViewport":true} ×3
- Observation FM01-tab-order: {"order":["General","Appearance","Additional settings","Warnings","WebDAV","Keyboard shortcuts","Sort favorites first","Sort folders before files","Enable folder tree view","All files","Personal files","Show hidden files","Show file type column","Show file extensions","Crop image previews","Show recommendations","Show folder description","Warn before changing a file extension","Warn before deleting a file","Copy to clipboard WebDAV URL","How to access files using WebDAV","Close"],"last":"Close","prediction":"close button is last in Tab order","matchesPrediction":true} ×3
- Observation FM01-shift-tab-order: {"order":["Warn before deleting a file","Warn before changing a file extension","Show folder description","Show recommendations","Crop image previews","Show file extensions","Show file type column","Show hidden files","Personal files","All files","Enable folder tree view","Sort folders before files","Sort favorites first","Keyboard shortcuts","WebDAV","Warnings","Additional settings","Appearance","General","Close","How to access files using WebDAV","Copy to clipboard WebDAV URL"],"reverseOfTabOrder":true} ×3
- Observation FM01-close-button: {"name":"Close","tag":"button","shiftTabPresses":1} ×3
- Dialogs (runtime Vue): Files settings: Vue 2 2.7.16 (__vue__) ×6
- Focus return (close key → first focus outside the dialog): Escape → Files settings ×3; Enter → Files settings ×3
- Timing medians (ms, in-page): addedAfterKey 24.1, trapFocusAfterKey 42.6, focusReturnAfterClose 12, removedAfterClose 302.5
- Detectors: **focus-on-body (persistent)**: – · **focus-on-body (transient <100 ms)**: 0 · **outside-modal**: Files settings while dialog entering ×6; Files settings while dialog leaving ×6 · **late-focus**: – · **focused-removed**: –
- Scroll events by container: dialog__content ×25 · trap stack max 1 · errors: – · console warnings 3

