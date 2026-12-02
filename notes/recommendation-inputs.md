# Recommendation inputs (for deliverable 7)

This file collects observations that may become recommendations for UJG and Journey Mesh. Add entries as they come up during the spike. Phase 7 checks them against the UJG Operability module and journey-mesh PR #33, then condenses them into `report/recommendations.md`.

Each entry is marked **confirmed** when browser evidence supports it, or **pending** while it depends only on the source code.

## 1. Find the component version for each page from what is actually served (confirmed in Phase 0)

The repository's root lockfile pointed to `@nextcloud/vue` 9.14.x. The Files app actually ships 8.42.0 from `build/frontend-legacy`. Vue 3 dialogs bundled inside the same page ship 9.x. One page can therefore contain two major versions of the same component library.

A focus-management discovery skill needs to find the component version for each page or dialog from the code actually served or from the running page (for example `__vue__` versus `__vueParentComponent`), not from the repository root. Predictions derived from the wrong version are wrong.

Source: [00-desk-check.md](00-desk-check.md), §2.

## 2. An action that is briefly unavailable (pending, Phase 3)

For about 300 ms after Escape, the Files settings button does nothing when activated, because the parent's "open" state is updated only after the closing animation. In user-journey terms, the transition still exists, but it cannot be triggered by keyboard during that time.

Phase 7 question: can UJG Operability express a transition that is briefly unavailable after a related transition, and should Journey Mesh check for it?

Source: [00-desk-check.md](00-desk-check.md), F7 and H2.

## 3. Focus containment depends on state shared across the whole page (pending, Phase 6)

All focus traps on a page are kept in one shared list (`window._nc_focus_trap`), used by components from different library versions. Whether one dialog behaves correctly can therefore depend on which other dialogs are open, and on which library version those dialogs use. Describing a single dialog's focus behaviour on its own may not be enough.

Phase 7 question: does UJG or Journey Mesh need a way to describe nested or stacked surfaces, and which one owns keyboard input such as Escape?

Source: [00-desk-check.md](00-desk-check.md), H5 lead 4.

## 4. The Tab distance to the same control differs between versions (confirmed in Phase 1)

From a fresh Files page load, "Files settings" is 26 Tab presses away on 33 and 35, and 24 on 34. Chromium and Firefox agree. The control, its name and its role are the same; only the surrounding page differs.

A focus move recorded as "press Tab N times" therefore breaks across versions, even when nothing relevant to the journey changed. Recorded as "move focus forward until the control named X has focus", it survives.

Phase 7 question: does UJG Operability describe sequential focus moves by their target (accessible name and role), with any count only informative? Journey Mesh would then need a bounded "move until" step that reports BLOCKED when the target is not reached.

Source: [01-environment.md](01-environment.md), "Facts for later phases".

## 5. Where focus goes depends on whether the invoking element still exists (pending, Phases 5–6)

The APG dialog pattern returns focus to the invoking element, unless that element no longer exists; then focus goes to "another element that provides logical work flow". This happens routinely:

- deleting or moving a file removes the row that opened the dialog;
- a dialog opened from a menu item outlives the menu.

In the source, user status sets an explicit return target only for the menu invocation, which is the case where the invoker disappears.

So "focus returns to the invoker" is not a sufficient after-close check. A journey model needs to state whether the invoking element survives the transition, and if not, which destinations are acceptable.

R5 step 2 (35, Chromium, FM-08): focus went to `body` in all 31 runs. Step 3 confirmed this on 33, 34 and 35, in Chromium and Firefox: 181 of 181 runs. That happened both when the invoker stayed (Close button, Copy) and when it was removed (Move). In this case whether the invoker survives did not change the outcome. The check still needs that information to judge the result, because Copy and Move have different acceptable destinations.

Phase 8 question: can UJG express a return-focus postcondition that depends on the invoking element surviving, with a set of acceptable destinations rather than a single one?

Source: plan §4 (removed-invoker rule), FM-06, FM-08, FM-09.

## 6. Logical focus can differ from DOM focus (pending, Phase 6)

In unified search, DOM focus stays on the search input while the active result moves through `aria-activedescendant`. A check of DOM focus alone would miss where the user actually is.

Phase 8 question: does UJG Operability need to distinguish DOM focus from the active descendant when it describes focus moves and their results?

Source: [possible-directions.md](../possible-directions.md), second review (H10); FM-10.

## 7. "Focus is outside the open modal" is normal while it opens and closes (confirmed in Phase 2)

In every FM-01 run, focus is outside the open Files settings modal twice:

- for about 40 ms after it opens, until `focus-trap`'s delayed initial focus runs;
- for about 300 ms after it closes, because focus is already back on the invoker while the dialog fades out.

Both are expected, and the pre-registered classification treats them as UX, not APG. A checker that asserts "focus is inside the open modal" without knowing the dialog's lifecycle phase (entering, stable or leaving) would report a failure on every dialog. The harness therefore records the phase with every `outside-modal` flag, and checks focus only once the dialog is stable (present, no transition classes, plus 50 ms).

R5 (lead A) shows why the opening phase matters beyond false alarms. The Move or copy picker records its return target when its trap activates, about 170 ms (median) after the menu item that opened it was removed. Focus is on `body` during that gap, so `body` becomes the return target. This happened in 181 of 181 runs. The defect is decided in the opening phase but becomes visible only after closing.

Phase 8 question: does UJG Operability or Journey Mesh model surface lifecycle phases (opening, open, closing) and a "stable" condition, so that focus postconditions apply to the open phase only?

Source: [02-harness.md](02-harness.md), FM-01 baseline.

## 8. "The focused element was removed" needs a precise definition (confirmed in Phase 2)

On Nextcloud 35, tabbing through the header's unified search removes its "Close search" button through a Vue re-render. The re-render runs between `focusout` (whose `relatedTarget` is the next control) and `focusin`, a moment when `document.activeElement` is `body`. A detector that compares "was focused, now detached, `activeElement` is `body`" reports a focus loss the user never experiences.

The correct test is whether the element still held focus when it was removed. That is, focus had not already been handed to another element (as seen in `focusout.relatedTarget`). Sampling `activeElement` alone during a transition is not enough.

Phase 8 question: how should UJG or Journey Mesh define "focus lost because the focused element was removed" (H6 and H7, and the removed-invoker rule in FM-06 and FM-08), so that it can be observed without false positives from re-renders during a focus handover?

Source: [02-harness.md](02-harness.md), "Corrections made while building".

## Phase 2b additions (2026-11-30)

9. **Surface identity cannot rely on framework introspection.** *Confirmed (Phase 2b probe).* Production Vue 3 dialogs teleported to `body` expose no component or app reference. Only undocumented internal symbols reveal the framework, and the exact version is not recoverable at runtime. Journey Mesh and UJG Observability should recognise surfaces by DOM and accessibility contracts, and treat framework and version as build metadata.
10. **Movement keys depend on the widget.** *Confirmed (Phase 2b probe).* In a `role="menu"` the arrow keys move between items, and Tab leaves and closes the menu. A Tab-only "reach this control" step cannot express menu navigation. UJG Operability `MoveStep` chains need a per-widget move kind (arrows versus sequential Tab), and a journey must say which one a transition uses.
11. **Preconditions can cost real time.** *Pending (FM-07).* Password confirmation appears only if the last login or confirmation is older than 30 minutes, and a success resets that clock. A journey state that depends on elapsed session time needs an explicit, time-based precondition, and test planning needs its cost.
12. **The "active item" is not always the focused element.** *Confirmed for Enter on 33, 34 and 35, in Chromium and Firefox (lead L1, R5 steps 2 and 3). FM-06b was not run.* Files' Delete and Enter hotkeys act on the store's active row, not on the row with DOM focus. That row is set by arrow keys or the URL. Opening a row's "Move or copy" also makes that row active, so after the dialog closes, the row stays active while focus is on `body`. This logical selection is separate from DOM focus without using `aria-activedescendant`. Focus modelling needs a third notion beyond DOM focus and the active descendant.

## R5 additions (2026-11-30)

13. **One key can act on more than the focused widget.** *Confirmed on 33, 34 and 35, in Chromium and Firefox (lead L1, R5 steps 2 and 3): Enter on a row's Actions button, on a menu item and on "New" ran the active folder's default action, 10/10 in each of the 18 cells.* In Files, an ArrowDown on a row's Actions button, or on another non-input control, moves the file list's hidden active row. Once a row is active, Enter on any non-input control is taken by a capture-phase window hotkey and runs that row's action instead of the control's. (Corrected in step 1.3: arrows inside the open menu are stopped by the menu and do not leak.) A UJG Operability `MoveStep` or `ActivationStep` is modelled as acting on one widget. It needs a way to state, or a check to detect, side effects of the same keystroke on other widgets' state. *Also:* inside an editor, Tab edits content instead of moving focus. A harness or journey that reaches controls by Tab must know when focus is in an editable region (the Phase 2b probe typed into a fixture that way).
14. **Whether a standard key works depends on what has focus.** *Confirmed on 33, 34 and 35, in Chromium and Firefox (lead L2, R5 steps 2 and 3): Escape failed 10/10 in each pair from the initial focus in the filter field. After one Tab, it closed the picker 3/3 in each pair.* In a v9 NcModal, Escape closes the dialog unless focus is in a text field, because the global hotkey layer ignores inputs. A UJG Operability transition such as "Escape closes the dialog" is only valid in some focus contexts. Its materialization needs a precondition on the focused element's kind, and a check should test the key from the dialog's initial focus, not just from any focus.
