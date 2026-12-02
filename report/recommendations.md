# Recommendations for UJG Operability and Journey Mesh

From the Nextcloud focus spike (plan R5, 2026-11-30). Read before writing:

- the UJG Operability module, Editor's Draft (`specs/spec-ujg/specs/ed/modules/operability/index.md`);
- [journey-mesh PR #33](https://github.com/openuji/journey-mesh/pull/33), "findings report", open as of 2026-11-30.

The 14 inputs these come from, with their evidence, are in [notes/recommendation-inputs.md](../notes/recommendation-inputs.md). The table at the end maps each input to a recommendation.

**What exists today, in short:**
- **Operability** describes how a Graph transition is performed: a TransitionMaterialization with a chain of MoveStep, ActivationStep and ShortcutStep. It uses FocusMoveKind and MoveKind values and a `materializationStartLocator`.
- **Operability's runner requirements:**
  - check the start locator first;
  - check after each MoveStep that the move happened;
  - check after the last step that the transition was taken;
  - never move focus programmatically;
  - perform the ActivationStep once with each activation gesture when several gestures are checked (statement 9).
- **PR #33** adds a findings observer. On a failed check it captures:
  - a screenshot;
  - the focused object, the expected object and the closest candidates;
  - the last confirmed State.

  A reporter then writes `issue.md`, `annotated.png` and `evidence.json` for each finding. A fallback materialization runs only after the canonical one fails.

## 1. Add a focus postcondition to a transition (lead A)

**Seen.** After the Move or copy picker closed, focus was on `body` in 181 of 181 runs, on 3 versions and 2 browsers. Each run took the transition the runner expected (picker closed, file copied or moved). Only where focus ended up was wrong.

**Gap.** Operability checks focus *before* a materialization (`materializationStartLocator`) and checks that the transition was *taken*. It does not state where focus must be *after* the transition.
- The next materialization's start-locator check would catch A, but only if the journey continues by keyboard from that state and its start locator is the expected element.
- A journey that ends after the dialog closes, or continues by pointer, never notices.

**Recommendation.**
- **UJG:** let a TransitionMaterialization (or the target State's keyboard entry) declare the **resulting focus**: a set of acceptable accessible-object locators, not a single one.
  - It should be able to depend on whether the invoking element survives the transition. Example: Close and Copy return focus to the Actions button. Move removes the row, so focus goes to the next row, the previous row, or the list.
  - `body` and "nowhere" are never acceptable.
- **Journey Mesh:** check it after the transition-taken check. PR #33's findings observer already captures what such a finding needs: focused object `body`, the expected set, and the closest candidates.

*Inputs: 5, and 7 for the timing below.*

## 2. Model the surface lifecycle, and check the opening phase (lead A, harness)

**Seen.**
- **A was decided while the picker opened.** The dialog's trap activated about 170 ms (median) after the menu item that opened it was removed, and it recorded `body` as its return target. The failure became visible only on close.
- **Focus is outside an opening or closing dialog for 40 to 400 ms in every run.** This is normal and expected. A checker that ignores lifecycle phases reports a failure on every dialog.
- **A detector that compares "was focused, now detached, `activeElement` is `body`" gives false positives.** They occur when a re-render happens during a focus handover. The correct test uses `focusout.relatedTarget`.
- **A key sent before a menu has finished opening lands on the trigger, not the menu.** In Files, such an ArrowDown changed the app's active row (lead L1). The harness had to wait for focus to be inside the open menu before sending arrow keys.

**Recommendation.**
- **UJG Observability or Operability:** name the phases of a surface instance (opening, open, closing, closed) and a **stable** condition. Focus postconditions apply in the *open* phase, or after *closed*.
- **Journey Mesh:**
  - wait for the target surface to be stable before the next MoveStep, and report BLOCKED if it never becomes stable;
  - record focus during the opening phase, so a finding like A can show *when* focus was lost, not only where it ended;
  - define "the focused element was removed" through `focusout.relatedTarget`, not by sampling `activeElement`.

*Inputs: 7, 8, 2 (an action briefly unavailable after Escape), 3 (one shared trap stack across library versions).*

## 3. Treat dismissal as its own step kind, valid only in some focus contexts (lead L2)

**Seen.** Escape did not close the Move or copy picker while focus was in its filter field, 60 of 60 runs. That field is the picker's *initial* focus. After one Tab to a button, Escape closed it, 18 of 18 runs. The cause is a library rule: the modal's Escape hotkey ignores text fields.

**Gap.**
- Escape-to-close is not an ActivationStep (it activates no focused control). It is also not a ShortcutStep in the usual sense: the key is not exposed through `aria-keyshortcuts` and not bound to one control.
- Nothing in a materialization says that the same key works from some focused elements and not from others.

**Recommendation.**
- **UJG Operability:** add a **dismiss** step kind, or a documented ShortcutStep use for the platform's standard dismiss key, that belongs to a surface rather than a control. Let a materialization state a precondition on the kind of focused element (text entry or not), when the platform convention differs by context.
- **Journey Mesh:** test a surface's dismiss transition from the surface's **initial focus**, through `materializationStartLocator`, and from at least one non-text control. A dismiss check that starts "from wherever focus happens to be" would have passed on this picker.

*Input: 14.*

## 4. Try each activation gesture, and report the canonical failure even when a fallback works (lead L1)

**Seen.** After one ArrowDown on a row, Enter on a menu button, on a menu item, and on the "New" button ran the active row's default action, 180 of 180 runs. Space on the same menu item worked, 18 of 18 runs.

**What exists.**
- Statement 9 already requires performing the ActivationStep once with each gesture when several are checked.
- The check that the transition was taken catches L1: the folder opened, and the menu or picker did not.

**Recommendation.**
- **Journey Mesh:** for keyboard ActivationSteps on buttons and menu items, perform both Enter and Space by default, as separate runs.
- **Findings when the canonical materialization fails and a fallback works** (PR #33 runs the fallback only after the canonical check fails):
  - Keep the canonical failure as a finding, and classify it separately. L1 is an APG failure, not a WCAG 2.1.1 failure, because Space works.
  - Report the transition that *was* taken. Here that is a route change into the active folder. A bare "not taken" is not enough. PR #33's "last confirmed State" and closest candidates are the right place for this.

*Input: 13 (first part).*

## 5. Make hidden "active item" state observable, and state it in preconditions (lead L1)

**Seen.** Files keeps an "active row" separate from DOM focus, and it does not expose it through `aria-activedescendant`.
- Arrow keys from a non-input control set it. So does opening a row's action.
- Enter on *any* non-input control then acts on that row instead of the focused control.

The same keystroke changed the state of a widget other than the one with focus.

**Gap.** Operability models a step as acting on one widget. Focus models know DOM focus and the active descendant, but not an application's own selection. A journey cannot state "no row is active" as a precondition, and a runner cannot see that an earlier MoveStep set one.

**Recommendation.**
- **UJG Observability:** allow an ObservationBinding for an **active item** (logical selection that is neither DOM focus nor the active descendant). Let materializations state preconditions on it.
- **Journey Mesh:**
  - record the active item at each checkpoint when a binding exists;
  - run keyboard materializations at least once **with an active item**, for example after an arrow key. Arrow keys earlier in a journey are the realistic way it gets set;
  - after each step, compare the observed state of widgets other than the target. An unexpected change is a finding ("one key, two effects").

*Inputs: 12, 13, 6.*

## 6. Describe moves by target, and discover surfaces from what is served (harness)

**Seen.**
- **Tab counts differ between versions.** The same control was 26 Tabs away on 33 and 35, and 24 on 34. Bounded "move until the control named X has focus" steps survived every version, and "Tab N times" would not have.
- **Menus need arrow keys.** Tab leaves and closes a menu.
- **One page mixes two major versions of the component library.** The repository's lockfile pointed to the wrong one.
- **Teleported Vue 3 dialogs expose no framework reference.**

**Recommendation.**
- **UJG Operability:** MoveSteps should identify their target by accessible role and name. Any count is informative only. FocusMoveKind already separates sequential (Tab) from directional (arrow) moves, so keep that per widget.
- **Journey Mesh:**
  - implement MoveSteps as bounded move-until-target, and report BLOCKED when the target is not reached or focus stops moving;
  - recognise surfaces through DOM and accessibility contracts;
  - treat framework and library versions as build metadata read from the served bundle, not from the repository root.

*Inputs: 4, 10, 1, 9. Input 11 (time-based preconditions, such as password confirmation after 30 minutes) is not covered by this spike's evidence and stays open.*

## Inputs and where they went

| Input (notes/recommendation-inputs.md) | Recommendation | Evidence |
|---|---|---|
| 1. Component version from what is served | 6 | Phase 0 |
| 2. Action briefly unavailable after Escape | 2 | source only (pending) |
| 3. Shared trap stack across library versions | 2 | source only (pending) |
| 4. Tab distance differs between versions | 6 | Phase 1 |
| 5. Return focus depends on whether the invoker survives | 1 | lead A, 181 runs |
| 6. Logical focus vs DOM focus (`aria-activedescendant`) | 5 | source only (pending) |
| 7. Focus outside the modal while opening and closing | 2 | Phase 2; lead A timing |
| 8. Precise definition of "focused element removed" | 2 | Phase 2 |
| 9. Surface identity without framework introspection | 6 | Phase 2b |
| 10. Movement keys depend on the widget | 6 | Phase 2b |
| 11. Time-based preconditions | open | source only (pending) |
| 12. The active item is not the focused element | 5 | lead L1 |
| 13. One key acts on more than the focused widget | 4, 5 | lead L1, 180 runs |
| 14. Whether a standard key works depends on focus | 3 | lead L2, 78 runs |
