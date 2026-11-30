# Spike state

Plan **R5** (simplified; L1 corrected in step 1.3) · Updated 2026-11-30 · Last commit `8432c5c` (step 1.5, by the owner) · **Uncommitted:** step 2: `tests/fm/lead-a.spec.ts` (changed), `tests/fm/lead-l1.spec.ts` and `tests/fm/lead-l2.spec.ts` (new), `results/summary.json`, `results/matrix.md` and this file. Commit the three specs unchanged: every step 2 run recorded commit `8432c5c` and content hash `a818a7f1cb44`, which matches the tree only with these files as they are.

Each session: read [plan.md](plan.md), then this file. The R1–R4 plan and the long version of this file are in commit `7420318`.

## Checklist

- [x] Phases 0 to 2b under R1–R4: [00-desk-check](notes/00-desk-check.md), [01-environment](notes/01-environment.md), [02-harness](notes/02-harness.md), [02b-inventory](notes/02b-inventory.md). FM-01 PASS on 35 with Chromium, under both motion settings.
- [x] 1.1 Phase 2b committed (`7420318`)
- [x] 1.2 nc35 restored; the exit check compares contents and mtimes; `tabTo` guard (self-test passes in Chromium and Firefox)
- [x] 1.3 `arrowTo` (now in `harness.ts`) waits for the open menu. The tracer records the active row and the route as events and at checkpoints. New harness check `tests/selftest/arrowto.spec.ts`: 6/6 runs pass in Chromium and Firefox (menu open after 112 to 208 ms, no early ArrowDown, nothing activated), fixtures unchanged. The Phase 2b probe is now `test.skip`.
- [x] 1.4 First lead-A run (35, Chromium). Harness commit `1eb4e4e` plus the uncommitted `tests/fm/lead-a.spec.ts`; the content hash in each run matches the tree once that file is committed unchanged.
  - **FM-06a r01, BLOCKED (premise wrong).** The deletion warning is off by default (`show_dialog_deletion` default `false`). Space on "Delete file" deleted charlie.txt at once with no dialog, and focus fell to `body`. The folder was reset afterwards. That spec was replaced by `lead-a.spec.ts`.
  - **FM-08 close-button-middle r01: A-return-focus FAIL (1 of 1, not yet a verdict).** After the picker's Close button, focus was on `body`, while the row's Actions button still existed. Trace: Space +0; picker added +126 ms (focus still on the menu item); menu item removed, focus on `body` +201 ms; picker trap active and focus in its filter field +417 ms. Fixtures unchanged.
  - **FM-08 escape-middle r01: BLOCKED.** Escape did not close the picker (lead L2). A first run that misclassified the still-open dialog as INCONCLUSIVE is in `results/superseded/fm08-escape-r01-dialog-open-misclassified/`.
  - **Vue 3 detection settled for `spawnDialog`:** the picker is Vue 3.5.45 (nested copy), detected through `__vue_app__` on its mount container.
- [x] 1.5 Duplicate pre-check for A, L1 and L2 → [report/duplicates.md](report/duplicates.md). 39 queries in 3 repositories (plus vueuse for L1's mechanism); 15 hits read in detail. **No lead is a duplicate**: A and L1 are RELATED, and L2 has no prior art. **Decision: continue with step 2.**
- [x] 2 Reproduce on 35 with Chromium → [Step 2 results](#step-2-results-35-chromium). **Every lead reproduces as predicted**: A, L1 and L2 are FAIL 10/10 or more; both controls pass.
- [ ] 3 Confirm on 33, 34 and 35 in Chromium and Firefox; root cause; full duplicate search. **Needs owner decisions first** (see Open questions).
- [ ] 4 Report

Tool calls under R5 so far: about 120 (1.1 and 1.2: about 33; 1.3: about 22; 1.4: about 17; 1.5 with the plan decisions: about 23; 2: about 25). The stop line is 150 (owner, 2026-11-30).

## Step 2 results (35, Chromium)

76 runs on nc35 (35.0.3) in Playwright's Chromium, 2026-11-30 16:41 to 17:34 UTC, all with commit `8432c5c` plus the uncommitted specs (content hash `a818a7f1cb44`). The one exception is close-button r01 from step 1.4, which had its own harness. Each cell is also listed in `results/matrix.md`.

| Lead, condition | Runs | Result | What happened, in every run |
|---|---|---|---|
| A, FM-08, Close button | 11 | **FAIL** 11/11 | Focus on `body`. The row's Actions button was still on the page. |
| A, FM-08, Copy to `single` | 10 | **FAIL** 10/10 | Focus on `body`. The copy was on the server. |
| A, FM-08, Move to `single` | 10 | **FAIL** 10/10 | Focus on `body`, not on delta.txt's row or the list. The move was on the server. |
| L1, Enter on the row's Actions button | 10 | **FAIL** 10/10 | Files opened the active row, the folder `single`. No menu opened. |
| L1, Enter on the menu item "Move or copy" | 10 | **FAIL** 10/10 | Files opened `single`. No picker opened. |
| L1, Space on the same item (control) | 3 | PASS | The picker opened, so this is no WCAG 2.1.1 failure. |
| L1, Enter on "New" (impact check, evidence) | 10 | FAIL 10/10 | Files opened `single`. Focus stayed on "New" and no menu opened. |
| L2, Escape in the empty filter field | 10 | **FAIL** 10/10 | The picker was still open 3 s later, with focus still in the field. |
| L2, one Tab (to "All files"), then Escape (control, evidence) | 3 | PASS | The picker closed. Focus then went to `body` (lead A's mechanism). |

- **Clean runs.** No run was BLOCKED, and every failing run failed in the way its lead predicts; no other kind of violation occurred. Fixtures were unchanged after all 76 runs. Copy and Move runs recorded the server listing, then reset the folder.
- **Choices fixed before the first run** (in the spec headers):
  - Copy and Move go to `focus-fixtures/single/`.
  - For Move, "the next row" means delta.txt's row element or a control inside it.
  - L1 presses Enter only when the active row is the folder `single`. The default action of a text file would open it in Text, which locks it; see the incident below. The first ArrowDown on charlie.txt's Actions button made `single` active, with focus still on the button, in 40 of 40 L1 runs.
- **Smoke runs.** The first run of each condition (r01; r02 for the Close button) used the final specs and counts.
- **New lead, not a case.** Opening "Move or copy" makes its row the active row: the route `fileid` is charlie.txt in 21/21 Close and Copy runs and in 3/3 L1 Space runs. After Move, no row is active. So after Close or Copy, focus is on `body` while charlie.txt is active, and the next Enter on a non-input control would probably open charlie.txt. That combines A and L1. It was not tested.

## Leads

| Lead | Status | Evidence |
|---|---|---|
| **A.** Focus goes to `body` after a dialog opened from a row menu | **FAIL on 35, Chromium (step 2)** with the Close button (11/11), Copy (10/10) and Move (10/10). Focus went to `body` whether the Actions button stayed (Close, Copy) or was removed (Move). The 1.4 trace shows the mechanism: focus is on `body` before the picker's trap activates. With defaults, A applies to FM-08 only (see step 1.4). | [02b-inventory](notes/02b-inventory.md) §3, `results/raw/35/chromium/no-preference/FM-08/` |
| **L1.** Enter runs the active file's action instead of the focused control's | **FAIL on 35, Chromium (step 2).** Enter on the row's Actions button and Enter on a menu item both ran the active row's default action, 10/10 each. Space on the item worked 3/3, so there is no WCAG 2.1.1 failure. Impact check: Enter on "New" did the same, 10/10. Before registration, the Phase 2b probe saw it in 2 of 2 runs. The mechanism is traced in source. **Corrected in 1.3:** arrows *inside* the open menu do not move the active row; the prediction was rewritten before any L1 run (plan.md). | `results/raw/35/chromium/no-preference/L1/`, `results/raw/35/chromium/no-preference/FM-05/vue3-detect/`, `results/selftest/35/*/no-preference/HARNESS/arrowto/` |
| **L2.** Escape does not close the Move or copy picker while focus is in its filter field (its initial focus) | **FAIL on 35, Chromium (step 2):** 10/10. Control: after one Tab, Escape closed the picker 3/3. That fits the mechanism found in source: NcModal 9.14.1 registers Escape through `useHotKey` without `allowInInput`, so Escape in a text field is ignored. This is unchanged on `main`. Step 3 traces it in `@nextcloud/dialogs`. It likely affects every v9 modal whose focus is in a text field; those are not added as cases. | `results/raw/35/chromium/no-preference/L2/`, `results/raw/35/chromium/no-preference/FM-08/escape-middle/`, [report/duplicates.md](report/duplicates.md) |

Duplicate pre-check (1.5):
- A is RELATED: server#43270 has the same mechanism, fixed for user status only.
- L1 is RELATED: vue#9164 and vueuse#5620 report the same capture-phase registration, on NcModal's Escape; server#28942 reports that Files' arrow keys are not scoped to focus.
- L2 has no prior art.

Seen but not pursued (n = 2, no prediction): in the Viewer, the Text editor keeps Tab, and one Escape did not close the Viewer.

## Corrections to the Phase 2b notes

The notes stay as written; these points replace parts of them.

- **Inventory §5, L1, "likely cause":** confirmed and refined; see plan.md, lead L1. The `todo.txt` recommendation link is not the cause: r01 had none.
- **Inventory §5, L2, r02 BLOCKED:** r02 reached the same row as the other runs. `arrowTo` sent all 20 ArrowDowns to the Actions button before the menu opened (+216 ms). Step 1.3 fixes this.
- **Inventory §3, FM-07 step 6 "open":** Phase 2's C3 already showed that the edit dialog opens from the row menu's "Edit" item. FM-07 is not run under R5.
- **Inventory §3, FM-07 cross-version risk:** `focus-trap` 7.8.0 does have `_setPausedState` (index.js L49, L1202), so no TypeError is expected. Not run under R5.
- **Vue 3 detection** was verified only on the teleported user-status dialog. Step 1.4 checks the `spawnDialog` dialogs.

## Incident: the Phase 2b probe edited a root fixture (fixed in 1.2)

- **What happened.** In r01 (11:08 UTC) and r03 (11:11 UTC), Enter on "Delete folder" opened `todo.txt` in the Viewer (L1). The probe's `tabTo(/Cancel/)` then pressed Tab 10 times in Text's plain-text editor. Each run typed 10 tab characters, which Text saved: the file grew from 29 to 39 to 49 bytes. Versions were saved at 11:08:46 (29 B) and 11:11:13 (39 B). From r02 on, a recommendation link for `todo.txt` was an extra Tab stop on 35. Text also held a `files_lock` app lock on the file from 11:08:45, with no timeout.
- **Repair** on nc35:
  1. `occ text:reset 107` closed the orphaned Text session and released the lock.
  2. `node scripts/seed-fixtures.mjs 35=http://localhost:8035` restored the file.
  3. `occ versions:cleanup focus` removed the versions. That also deleted the two versions above; their sizes and times are recorded here.

  Afterwards `--check` passes on all three instances, no lock remains, and the recommendations API returns `[]` on all three.
- **Prevention.**
  - The exit check now compares contents and mtimes.
  - `tabTo` stops in editable regions and when Tab stops moving focus.
  - Destructive or editing actions are allowed only in `focus-fixtures/` (plan rules).

## Facts for the next steps

- Activate row menu items with **Space** (L1). Reach items with arrow keys only after focus is inside the menu; Tab closes a `role="menu"`.
- Arrow keys move the file list's active row when focus is on a non-input control outside modals and outside an open menu (the Actions button counts; NcActions stops arrows inside its menu). With no active row, the first ArrowDown makes the **first** row active, not the focused one. The Enter and Delete hotkeys act on that row, not on the focused element.
- Commands:
  - `npm run up`
  - `node scripts/seed-fixtures.mjs --check`
  - `node scripts/seed-fixtures.mjs --reset`
  - `VERSIONS=35 BROWSERS=chromium MOTIONS=no-preference npm run pw -- --repeat-each=3 fm/<spec>`
  - `npm run summarize`

  A full `npm run seed` creates file versions; see the script header.
- **Commits.** The agent's `git commit` is denied by the permission prompt, so the owner commits.
- Patches due 2026-12-10 are not tested. Timings come from an arm64 Docker VM on macOS.

## Owner decisions (2026-11-30)

- **Pursue every current lead that can match:** A (on FM-08), L1 and L2. L2's classification is registered in the plan before any L2 run that counts.
- **Budget raised;** the stop line is 150 tool calls under R5.
- **FM-06a dropped** (the deletion warning is off by default). A is tested on FM-08 only.

Not pursued, because no registered expectation source covers them:
- With defaults, Delete in the row menu removes the row and focus falls to `body`. There is no dialog, so the APG dialog rule does not apply.
- In the Viewer, the Text editor keeps Tab. Editors commonly do, and one Escape is not enough evidence of a keyboard trap.

## Open questions (for the owner, before step 3)

1. **Budget.** Step 3 would use more than the 30 tool calls left before the stop line of 150.
   - Runs: 7 failing cells (6 verdict cells plus the L1 impact check) × 3 versions × 2 browsers × 10 runs = 420, minus the 70 done = 350 runs.
   - Time: step 2 averaged about 42 s per run including resets, so about 4 hours.
   - The runs need few tool calls. The root-cause permalinks and the full duplicate search need many more.
   - Raise the stop line, or narrow step 3?
2. **Scope.** Does step 3 include the L1 impact check (evidence, not a verdict) and the two controls (3 runs per version and browser, 36 runs)? The plan says "every FAIL or FLAKY". The controls would show whether the cause is the same on every version.
3. **The new lead** (Step 2 results: the active row after "Move or copy"). Keep it as a lead only? It would combine A and L1 into one keystroke that opens a file.

## Recommendation inputs

[notes/recommendation-inputs.md](notes/recommendation-inputs.md) (14 entries). Add new ones as they appear.
