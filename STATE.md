# Spike state

Plan **R5** (simplified) · Updated 2026-11-30 · Last commit `7420318` (Phase 2b, by the owner) · **Uncommitted:** the R5 plan, this file and the step 1.2 changes

Each session: read [plan.md](plan.md), then this file. The R1–R4 plan and the long version of this file are in commit `7420318`.

## Checklist

- [x] Phases 0 to 2b under R1–R4: [00-desk-check](notes/00-desk-check.md), [01-environment](notes/01-environment.md), [02-harness](notes/02-harness.md), [02b-inventory](notes/02b-inventory.md). FM-01 PASS on 35 with Chromium, under both motion settings.
- [x] 1.1 Phase 2b committed (`7420318`)
- [x] 1.2 nc35 restored; the exit check compares contents and mtimes; `tabTo` guard (self-test passes in Chromium and Firefox)
- [ ] 1.3 `arrowTo` waits for the open menu; checkpoints record the active row
- [ ] 1.4 First FM-06a Cancel run (Space on "Delete"), on a committed tree
- [ ] 1.5 Duplicate pre-check for A and L1, then the decision
- [ ] 2 Reproduce on 35 with Chromium
- [ ] 3 Confirm on 33, 34 and 35 in Chromium and Firefox; root cause; full duplicate search
- [ ] 4 Report

Tool calls under R5 so far: about 33, including the plan rewrite and the repair. The plan's 60-call estimate for steps 1 to 4 is now tight; the stop line stays at 90.

## Leads

| Lead | Status | Evidence |
|---|---|---|
| **A.** Focus goes to `body` after a dialog opened from a row menu | Predicted from source. The NcActions half (`closeMenu(false)`) was re-checked in source on 2026-11-30. | [02b-inventory](notes/02b-inventory.md) §3 |
| **L1.** Enter on a row menu item runs another file's action | Seen in 2 of 2 probe runs: in r01 and r03, Enter on "Delete folder" opened `todo.txt`. Mechanism traced in source (plan.md, "The two leads"). | `results/raw/35/chromium/no-preference/FM-05/vue3-detect/` |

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
- Outside inputs and modals, arrow keys move the file list's active row. The Enter and Delete hotkeys act on that row, not on the focused element.
- Commands:
  - `npm run up`
  - `node scripts/seed-fixtures.mjs --check`
  - `node scripts/seed-fixtures.mjs --reset`
  - `VERSIONS=35 BROWSERS=chromium MOTIONS=no-preference npm run pw -- --repeat-each=3 fm/<spec>`
  - `npm run summarize`

  A full `npm run seed` creates file versions; see the script header.
- **Commits.** The agent's `git commit` is denied by the permission prompt, so the owner commits.
- Patches due 2026-12-10 are not tested. Timings come from an arm64 Docker VM on macOS.

## Open questions

None.

## Recommendation inputs

[notes/recommendation-inputs.md](notes/recommendation-inputs.md) (13 entries). Add new ones as they appear.
