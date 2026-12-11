# R6 state: the UJG proof

Plan: [plan2.md](plan2.md) · Started 2026-12-02 · Built on R5 (complete; [STATE.md](STATE.md)), last commit `a0d7ce1` (step 6) · Harness hash `a818a7f1cb44` (unchanged) · Spec: spec-ujg `07813cd`, clean (`node walker/validate.mjs` prints it) · **Uncommitted (for the owner to commit, step 7):** `report/ujg-proof.md`, `report/ujg-proof/` (`results.md` and `outcomes.jsonl`, generated), `walker/report.mjs`, `ujg/TWEAKS.md` (T13, T11 walk note), this file. The walk's raw records stay git-ignored (`results/raw/35/chromium/no-preference/R6/`, 61 MB).

Each R6 session: read [plan2.md](plan2.md), then this file. The R5 rules in [plan.md](plan.md) and [STATE.md](STATE.md) still apply: the owner commits, nothing is posted upstream, and the harness hash must not change.

Goal and claim: plan2.md, "Goal" and "What R6 can claim". Budget about 120 tool calls; the owner sets the stop line.

## Lead B

Registered 2026-12-02, low priority, covered by R6 (no separate harness run). Enter on a breadcrumb opens the active file instead of going to the crumb's folder; the owner saw this by hand. The crumb is `<a href role="button">` in `@nextcloud/vue` 8.42.0, so Space should do nothing either. That was predicted from source, and the owner then saw it by hand on 2026-12-02 (not a walk result). Classes: B with Enter is a WCAG 2.1.1 candidate (no key works); B with Space is APG.

## Lead C

Registered 2026-12-02 (owner decision 9), before any walk. "Go to file below/above" (↓/↑) does not move focus: Files moves a hidden active row (a CSS class and the file id in the URL), focus stays where it was, and the accessibility tree does not change. Seen from `body` in step 1b (calibration, not a walk). In UJG terms `#row-neighbors` is not taken, because with a keyboard the user is at the object that has focus. Active row and focus are out of step, which is what L1 and B build on: Enter then acts on the active row, not on the focused control. Predictions: plan2.md (rows C).

## Checklist

- [x] 0 Plan and predictions registered: first as plan.md section R6, then moved into [plan2.md](plan2.md) at the owner's request (2026-12-02, before any walk). B registered above.
- [x] 1 Accessibility snapshots of nc35 → [walker/ax/](walker/ax/README.md) by `walker/snapshot.spec.ts` (one throwaway run; fixture exit check `ok`). Captured: the folder page with its first 80 Tab stops, the open row menu, the picker with its stops, and the settings dialog with its stops.
  - [x] 1b Calibration → [walker/ax/calibration.json](walker/ax/calibration.json) (`npm run walk:snapshot -- --grep calibration`; throwaway; only ↓ and ↑ pressed; fixtures `ok`):
    - ↓ on a fresh page (focus on `body`) gives the row `single` the class `files-list__row--active` and adds its file id to the URL; the table's accessibility tree does not change (T3);
    - ↑ marks `echo.txt` (as the BLOCKED prediction assumes);
    - the headings are "‹folder› - All files" for Projects, focus-fixtures and single;
    - the crumb hrefs (`/apps/files/files`, `/apps/files/files/94?dir=/Projects`) load unchanged.
- [x] 2 UJG model in [ujg/](ujg/files.yamlld): 9 nested YAML-LD documents joined by `imports`. Root `files.yamlld`; 4 version-free `graph/` documents; `surface/nc35`, `observability/nc35`, `observability/messages.en` and `operability/nc35-keyboard`. `node walker/validate.mjs` → **`conforms: true`** against spec-ujg `07813cd` (before that, `0b493a3`). Tweak log: [ujg/TWEAKS.md](ujg/TWEAKS.md).
- [x] 3 [walker/web-adapter.json](walker/web-adapter.json) (every line cites its source: ED, APG or the HTML Standard) and [walker/apps/nextcloud-35.json](walker/apps/nextcloud-35.json). The tool is written too: `load.mjs`, `validate.mjs`, `derive.mjs`, `walk.spec.ts`, `playwright.config.ts`, and [walker/predictions.json](walker/predictions.json) (the predictions as data). `report.mjs` is deferred to step 7, once the outcome format has met real runs.
- [x] 4 Honesty audit (last re-run 2026-12-02, after D9):
  - the only key names in `ujg/` are ShortcutStep `keyHint`s: ArrowDown, ArrowUp, and Escape ×2;
  - no Nextcloud term in `walker/*.mjs`, `walk.spec.ts` or `web-adapter.json`. The grep covered nextcloud, nc33–35, Files, files-list, fileid, data-cy, focus-fixtures, single, Projects, "Move or copy", Actions, "Choose destination", crumb, picker, Text, the Nc components, fixture names and hooks, and `dir=`. App names reach the tool only through `walker/apps/` and the model;
  - predictions: one change (D1) and one relabeling (D9), both marked in plan2.md; the counting rule is added (plan2.md);
  - harness hash still `a818a7f1cb44`;
  - not run yet: derive into `walker/checks.json`, and any walk. A dry derive went to the scratchpad only: 83 checks, and every prediction row maps to at least one check. `npx playwright test -c walker/playwright.config.ts --list` loads the walker against that dry file;
  - **stopped for the owner's review and commit** (plan step 4).
- [x] 4b Smoke run of the controls (`WALK_PREDICTED=pass WALK_TAG=R6-SMOKE`, 26 checks whose laws are all predicted PASS; records and outcomes under `R6-SMOKE/`, apart from the walk), 2026-12-02. **25 of 26 PASS**, fixtures `ok` after each:
  - row names, crumbs, the folder heading, the menu, the picker, the settings dialog and the "after ↓" configuration all work;
  - K3 of `#close-settings` passes by button (Enter, Space) and by `#dismiss-settings` from all 12 stops, so Escape works on the settings switches;
  - the one failure was the href rule on fresh Enter on Projects (D13). Rerun after the fix: PASS (r02), fixtures `ok`. **All 26 controls pass.**
  - Observation, not a check: after going up to Projects, the folder you came from becomes the hidden active row while focus is on `body`, the same split as lead C.
- [x] 5 Derive → [walker/checks.json](walker/checks.json) (`node walker/derive.mjs`, 2026-12-02). The owner committed it in `2c6607b` before the walk (`4b416a7` had left it out).
  - `node walker/validate.mjs`: `conforms: true`, spec-ujg `07813cd38484`, clean; `meta.spec` in checks.json records the same commit, and `meta` holds the sha256 of every model source, the adapter, the app config and the predictions (`d44de3ca4628`);
  - **83 checks**: K4 48, K1 35; fresh 61, after ↓ 11, after ↑ 11. Same count as the dry derive at step 4;
  - coverage both ways: each of the 21 prediction rows maps to at least one check, and every check carries a prediction (the first derive left 2 checks with none: D16);
  - the walker lists all 83 checks from this file (`npx playwright test -c walker/playwright.config.ts --list`); harness hash still `a818a7f1cb44`.
- [x] 6 Walk on nc35, Chromium, 2026-12-02, against `walker/checks.json` as committed in `2c6607b` (checks hash `a6f44142808c` in every outcome). Records: `results/raw/35/chromium/no-preference/R6/` (`outcomes.jsonl` plus one folder per check).
  - **Full walk (r01):** `VERSIONS=35 BROWSERS=chromium npm run walk`, 25 min. 83 checks: **26 PASS, 28 FAIL, 9 BLOCKED, 20 N/A, 0 ERROR**. Playwright's 28 failed tests are exactly the 28 FAIL verdicts. The fixture exit check was `ok` after each of the 71 checks that loaded a page; the other 12 are K4 stops after a sweep ended, which load no page.
  - **Reruns (r02, r03):** `WALK_PREDICTED=fail … npm run walk -- --repeat-each=2`, 27 min: the 42 checks with a predicted FAIL, which include the surprises (C stops 5 to 11), twice each. Fixtures `ok` after every page load, no ERROR. 167 outcomes in all.
  - **Against the predictions:**
    - every predicted FAIL failed 3/3: A-button 2/2 checks, A-dismiss 11/11, L2 1/1, L1-actions 1/1, L1-item 1/1, B-enter (K1 and K2) 1/1, B-space 2/2, L1-like (K1 and K2) 1/1, and C at stops 1 to 4, 8/8;
    - every predicted PASS passed: the other 24 K1 checks, `#dismiss` K4 from stops 1 to 11, and the settings controls (K1, K3 by button and by dismiss, K4 from all 12 stops);
    - the 9 predicted BLOCKED checks blocked (`echo.txt` active after ↑), and the predicted N/A came out N/A (C-stop0 2/2, C-config 4/4);
    - **one surprise, 14 checks:** C at stops 5 to 11 gave N/A 3/3, not FAIL. See S1 below.
  - **Counting rule:**
    - (1) every run shows its lead's mechanism: A 39/39 runs (focus on `body` after the picker's exit); L1 6/6 (no menu, or no picker, and `#open-item` attributed: the folder became `single`; L1-item ran with Space on "Actions"); L2 3/3 (picker still open, focus in "Filter file list"); B with Enter 3/3 (folder `single`, `#open-item` attributed); B with Space 6/6 (URL and folder unchanged); L1-like 3/3 (no dialog, folder `single`); C 24/24 (after ↓/↑ focus is still in the row of the stop, `single` or `alpha.txt`);
    - (2) every control passed in the same walk (r01): fresh `#move-or-copy` K1 with Enter; fresh `#go-to-folder` K1 with Enter (Projects reached); K3 of `#close-settings` (Enter and Space); the `#row-neighbors` sweep reached stop 1 and recognized the user at `single`; K4 of `#dismiss` from stops 1 to 11;
    - **so A, L1, L2, B (Enter and Space), L1-like and C count as found.** No result is INCONCLUSIVE, and the walker was not changed.
  - **Surprises and observations, triaged:**
    - **S1, prediction encoding, not a finding:** plan2.md row C says "from each stop inside a row", but `walker/predictions.json` encoded it as stops 1 to 11 without checking how many stops a row has. A row has 4 Tab stops (checkbox, name, "Sharing options", "Actions"; already visible in `walker/ax/folder-page.stops.json`). Stop 5 leaves the row, so the walker ends the sweep there (N/A in r01, r02 and r03, each with its own page load) and stops 6 to 11 are N/A without a page load. Neither a new lead nor a false positive. The prediction is left as registered, and C counts on stops 1 to 4.
    - **S2, walker evidence, no verdict affected:** when the walker's own MoveStep Tabs into the crumbs, it records "`#crumb-neighbors` taken (focus moved from outside into Projects)". A member move needs a member to start from, so this is an attribution error. It affects no verdict: K2 looks only at sibling Journeys, and `#crumb-neighbors` is in the same Journey as `#go-to-folder`. Not fixed, because a walker fix means a full re-walk (counting rule); the owner decides. For the report.
    - **K3 UX after an OutgoingTransition (POSSIBLE, by hand):** after `#go-to-folder` (to Projects) and `#open-item` (into `single`) focus is on `body` in all 6 runs where the transition was taken. This is a UX note (focus is not placed in the new folder), not a finding.
    - **C detail:** from the row checkbox (stop 1), ↓/↑ change nothing, and the URL keeps no file id (shortcuts ignore inputs). From stops 2 to 4 the hidden active row moves (a file id enters the URL). Focus stays where it was in both cases.
  - Verification: the harness hash is still `a818a7f1cb44`, and the working tree is clean apart from this file.
- [x] 7 Report → [report/ujg-proof.md](report/ujg-proof.md), 2026-12-02. Written for the owner and for UJG spec readers planning the Observability and Operability rewrite.
  - **Generated part:** [walker/report.mjs](walker/report.mjs) (`npm run walk:report`; generic, and the step-4 honesty grep is clean on it) writes [report/ujg-proof/results.md](report/ujg-proof/results.md) and a committed copy of the outcomes, [report/ujg-proof/outcomes.jsonl](report/ujg-proof/outcomes.jsonl) (167 outcomes, 346 KB). It contains a table per prediction row, the should-pass tally, the surprises, every run of every predicted FAIL, and every check. It confirms that the checks hash in the outcomes matches `walker/checks.json`.
  - **Should-pass laws (the test for false alarms):** 62 in all. 53 passed in every run, 9 were moot (their checks were BLOCKED, as predicted), and none failed.
  - **The report covers:**
    - the outcome and what R6 can and cannot claim;
    - one row per finding (A, L1, L2, B with Enter, B with Space, L1-like, C), each with its law, materialization, configuration, result and mechanism;
    - L1 worked through, from the model to the verdict;
    - method and controls;
    - S1, S2 and the K3 UX note, triaged;
    - the tweaks T1 to T13, each with its place in the model and what the walk showed;
    - caveats, deviations, and the commands to reproduce.
  - **New tweak T13 (from the walk):** ED requires focus at the destination only after an invoked Journey's exit (runner rule 8). After an OutgoingTransition into an entry it says nothing, so focus on `body` after a folder change (6/6 runs) is UX only. Logged in [ujg/TWEAKS.md](ujg/TWEAKS.md), with the walk's evidence for T11: picker exits cannot be told apart.
  - Not done: duplicate searches for B, C and L1-like (nothing is posted upstream), and the S2 walker fix (the owner decides).
- [ ] 8 Optional: the same Graph on 33, 34 and Firefox

## Owner decisions after step 4 (2026-12-02)

Recorded in plan2.md as decisions 6 to 9. Decisions 6 to 8 change no expected behavior. Decision 9 adds lead C and leaves the other predictions as they were.
- **6, K3 is UJG's own check.** An InvokingTransition's exit "resumes the source State", so the user is at that State again (focus in it). The owner added the check to ED as Operability runner rule 8 (spec-ujg `07813cd`). T1 is closed.
- **7, dismissing a dialog.** The spec (`0b493a3`) models a dismiss as its own local Transition into an exit. The model has `#dismiss` and `#dismiss-settings`, each with one ShortcutStep carrying the Escape hint. `defaultExit` was tried and withdrawn the same day. T2 is closed.
- **9, being at a member means focus.** ↓'s intent is that focus moves to the next row; Files' hidden active row is app behavior, not something UJG must model. The model drops the "current" event and the CSS locator (T3 closed), the class becomes a safety guard in the app config, and the old T13 ("situations") is withdrawn: walking ↓ and then another materialization is a path of two transitions, and which paths to walk is test coverage.
- **8, per-key verdicts are UJG's.** The spec (`0b493a3`) has the runner check each gesture on its own and treats each materialization as its own claim; there is at most one primary materialization per transition. T5 is closed.

## Deviations

Each was decided before any walk.
- **D1, prediction (from the snapshot):** "Files settings" is `<a href="#">` with role link, not a button. Links take Enter only (APG Link pattern), so the should-pass "Space on Files settings" is withdrawn (marked in plan2.md). APG would make a control that opens a dialog a button; this is noted, not tested.
- **D2, model (from the snapshot):** the row menu is outside the row in the accessibility tree (`menu "Actions"` comes after `main`), so "Move or copy" is located inside that menu only, not "inside a menu inside a row". The picker is `dialog "Choose destination"`. The folder is identified by the page heading "‹folder› - All files" (level 1), confirmed for three folders in step 1b.
- **D3, app config:** the walker acts on the crumb `Projects` as well as the row `single` (the plan listed only `single`). B's prediction already used Projects. The root folder's heading was not snapshotted, so the folder binding might not recognize it.
- **D4, tool:** `walk.spec.ts` uses the harness `test` fixture, `press`, `active`, `waitDialogStable` and `waitDialogGone`, but not `openFiles`, `tabTo`, `arrowTo` or `cycleOf`:
  - `openFiles` waits for a Nextcloud row selector;
  - `tabTo` and `arrowTo` match the tracer's simplified name with a regex, while the walker matches Playwright's computed role, name and context. The walker keeps their guards: stop in an editable region, detect a captured key, and wait until focus is in the menu;
  - wrap detection uses tracer element ids instead of `cycleOf`.
- **D5, order:** K4 sweeps of materializations off the start page (`#dismiss`, `#dismiss-settings`) run after fresh K1, because they are reached by a passing fresh path.
- **D6, gestures:** when one ActivationStep varies, later steps use the same gesture if their role takes it, and otherwise their role's first gesture (the plan fixed only the earlier steps). Space on a menu item is optional in the APG menu pattern, so its failure would be UX.
- **D7, adapter:** the href rule exempted same-document fragment links (`href="#"`, the skip links); the rule itself was removed in D13. A member move with no neighbor in its direction (for example, forward from the last row) is N/A.
- **D8, model:** `label` is a Graph term, so Surface, Observability and Operability documents list the Graph context (T10). Instance keys use a `${name}` feature convention (T7). A located MoveStep is performed as move-until-target (T8). Following ED runner rule 3, a located MoveStep always presses at least once.
- **D9, model and predictions (decision 7):** the second materializations of `#close` and `#close-settings` (Escape) became the Transitions `#dismiss` and `#dismiss-settings`. Prediction rows L2, A-dismiss, close-dismiss-K4, settings-K3-dismiss and settings-K4 now name `#mat-dismiss` and `#mat-dismiss-settings`; the keys, stops and expected outcomes are unchanged.
- **D10, app config (from step 1b):** the active row's CSS class is evidenced by calibration.json, not only by R5's tracer. Since decision 9 it is used only by the app config's guard.
- **D11, configurations (decision 9):** the "after ↓/↑" configurations press the key once from the initial focus, whatever its own result. They no longer wait for a passing K4 stop, because under decision 9 no stop is expected to pass (C). For L1, B and L1-like this is the same key press as before: ↓ from `body`, which step 1b showed makes `single` the active row.
- **D12, model and walker (decision 9):** `#current`, `#bind-row-current` and `#loc-row-highlight` are removed. The walker recognizes the user at a member by focus, and a member move passes only if focus lands in the neighboring member. K2 attribution compares the destination's key with the keys of the source State's instances on the page instead of a "current" row. A K4 stop 0 outside the source State's Surface is N/A. For a member move the walker starts from the first member with a neighbor in that direction, since no activation is involved.
- **D13, adapter (after the smoke run):** the href rule is removed from the verdicts; the href is still recorded. In the smoke run, fresh Enter on the Projects crumb did reach Projects (`#go-to-folder` attributed, K1 otherwise met). But Files puts the id of the folder you came from into the URL (`/apps/files/files/2880?dir=/Projects` against the href `/apps/files/files/94?dir=/Projects`) and makes that folder the hidden active row, so the URL never equals the href. That was a false FAIL on a control. B does not need the rule: the folder check decides it. The B rows now say "lands on `single`, not Projects"; the expected FAIL is unchanged.
- **D14, plan (owner):** the coverage rule is stated generically in plan2.md (every materialization once; every two-step path that stays on the same page; every focus stop of a shortcut's source), and derive selects the two-step paths by that rule (an AdjacentTransition, or a local Transition into a State of the same Journey) instead of "AdjacentTransition that starts with a shortcut". In this model it yields the same configurations and the same 83 checks.
- **D15, spec `07813cd` (owner):** ED Operability runner rule 8 now covers K3 (the user must be at the resumed source occurrence). The model re-validates against `07813cd`, and K3 is labeled "ED runner rule 8" in the tool. No check or prediction changes.
- **D16, prediction (step 5, before any walk):** the first derive left `K4.row-neighbors-forward.fresh.stop00` and `K4.row-neighbors-backward.fresh.stop00` with no prediction, because row C starts at stop 1. Stop 0 is the initial focus, which is `body` (step 1b; `walker/ax/folder-page.stops.json`), outside any row, so the walker reports N/A there (D12; `walk.spec.ts`, "the initial focus is not inside"). That N/A does not end the sweep, so stops 1 to 11 still run. New row C-stop0 (N/A, no lead) in `walker/predictions.json` and plan2.md. No check changes, and the other predictions are unchanged.
- **Confirmed, no change:**
  - the help lists "↓ Go to file below" and "↑ Go to file above", as the plan assumed;
  - picker stop 0 (the filter) is the only text field among its first 12 stops, so A's "non-text stops" are stops 1 to 11;
  - most settings stops are switches and radios (inputs, not text fields), so the "should pass" K4 prediction for `#dismiss-settings` stands as written.

Tool calls under R6: about 195 so far: 25 in step 5, 20 in step 6, 25 in step 7 (over the plan's 120; the owner sets the stop line).
