# Spike state

Plan **R5** (simplified; L1 corrected in step 1.3) · Updated 2026-11-30 · Last commit `0d6b4e5` (step 1.4, by the owner) · **Uncommitted:** the owner's decisions in the plan (L2 registered, budget, FM-06a dropped) and step 1.5 (`report/duplicates.md`)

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
- [ ] 2 Reproduce on 35 with Chromium
- [ ] 3 Confirm on 33, 34 and 35 in Chromium and Firefox; root cause; full duplicate search
- [ ] 4 Report

Tool calls under R5 so far: about 95 (1.1 and 1.2: about 33; 1.3: about 22; 1.4: about 17; 1.5 with the plan decisions: about 23). The stop line is now 150 (owner, 2026-11-30).

## Leads

| Lead | Status | Evidence |
|---|---|---|
| **A.** Focus goes to `body` after a dialog opened from a row menu | **Held in 1 of 1 run** (FM-08, Close button, 35, Chromium). The trace shows the mechanism: focus on `body` before the picker's trap activates. Not yet a verdict (10 runs needed). With defaults it applies to FM-08 only (see step 1.4). | [02b-inventory](notes/02b-inventory.md) §3, `results/raw/35/chromium/no-preference/FM-08/` |
| **L2.** Escape does not close the Move or copy picker while focus is in its filter field (its initial focus) | Seen 2 of 2 (FM-08 Escape runs, before registration). **Pursued** (owner, 2026-11-30); classification registered in the plan. Mechanism from source: NcModal 9.14.1 registers Escape through `useHotKey` without `allowInInput`, so Escape in a text field is ignored; unchanged on `main`. Likely affects every v9 modal whose focus is in a text field; not added as cases. | `results/raw/35/chromium/no-preference/FM-08/escape-middle/`, [report/duplicates.md](report/duplicates.md) |

Duplicate pre-check (1.5): A is RELATED (server#43270: same mechanism, fixed for user status only), L1 is RELATED (vue#9164 and vueuse#5620: the same capture-phase registration, on NcModal's Escape; server#28942: Files arrow keys not scoped to focus), and L2 has no prior art.
| **L1.** Enter runs the active file's action instead of the focused control's | Seen in 2 of 2 probe runs: in r01 and r03, Enter on "Delete folder" opened `todo.txt`. Mechanism traced in source. **Corrected in 1.3:** arrows *inside* the open menu do not move the active row (6/6 harness runs; NcActions stops them). In Phase 2b the row was moved by ArrowDowns sent to the Actions button before the menu opened (r03: 4 presses, 4th row = `todo.txt`). The prediction was rewritten before any L1 run (plan.md). | `results/raw/35/chromium/no-preference/FM-05/vue3-detect/`, `results/selftest/35/*/no-preference/HARNESS/arrowto/` |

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

## Open questions

None.

## Recommendation inputs

[notes/recommendation-inputs.md](notes/recommendation-inputs.md) (14 entries). Add new ones as they appear.
