# Spike state

Last updated: 2026-11-30 (Phase 2 done) · **Latest plan revision applied: R4** · Harness commit: **none**. The first local commit (C4) was declined by the permission prompt in this session; see "Open questions" · Harness content hash: **`6449f6f011ad…`** (`scripts/harness-version.mjs`)

**At the start of every session,** compare the plan revision in `plan.md` with the one above. If the plan is newer, read plan §12 first and do the catch-up tasks the current phase owns (plan §8).

## Phase status

The phases were renumbered in R3, so that discovery runs before confirmation. Plan §8 maps the old numbers to the new ones.

| Phase | Status | Ran under | Tool calls (budget) | Output |
|---|---|---|---|---|
| 0 Desk check | **Done** | R1 | 31 (35) | [notes/00-desk-check.md](notes/00-desk-check.md) |
| 1 Environment | **Done, gate passed** | R2 | 28 (35) | [notes/01-environment.md](notes/01-environment.md), [results/environment.json](results/environment.json), [results/runtime-gate.json](results/runtime-gate.json) |
| 2 Catch-up, harness and FM-01 | **Done** (C4 partly: no commit) | R3 | ~40 (65) | [notes/02-harness.md](notes/02-harness.md), [results/matrix.md](results/matrix.md), [results/summary.json](results/summary.json) |
| 2b Desk check for discovery (FM-05, C5), then review by the spike owner | **Next** | – | – (25) | – |
| 3 Check the Files settings predictions (35, Chromium) | Not started | – | – (30) | – |
| 4 Control runs across versions and browsers | Not started | – | – (10) | – |
| 5 Discovery A: deletion, account editing | Not started | – | – (35) | – |
| 6 Discovery B: move/copy, user status, unified search, quick probes | Not started | – | – (40) | – |
| 7 Confirm, root cause, duplicates | Not started | – | – (35) | – |
| 8 Report | Not started | – | – (25) | – |

## Catch-up tasks

These bring the outputs of completed phases up to plan R3. Details are in plan §8 (Phase 2 and Phase 5) and §12.

| ID | Brings up to date | Owner | Status |
|---|---|---|---|
| C1 | Phase 1 environment: `focus-admin` added to the hook and applied by a clean reinstall (`down -v`, `up`), then the Phase 1 exit check and gate re-run | Phase 2 | **Done.** The reinstall reproduced Phase 1 exactly. |
| C2 | Phase 1 seed: `Projects/focus-fixtures/`, with a reset mode that also empties the trash | Phase 2 | **Done.** `seed-fixtures.mjs --reset` and the importable `resetDestructive()`; the exit check verifies the folder and the empty trash. |
| C3 | Phase 1 gate: `focus-admin` login, the Accounts page, its own `storageState` | Phase 2 | **Done** on 3 versions × 2 browsers. The edit-account dialog exists on 34 and 35 only (Vue 2). |
| C4 | Phase 1 `environment.json`: the harness version (D3). Exclude `docker/local-test.env` from git, make the first local commit, and record the commit hash and a content hash | Phase 2 | **Partly done.** The ignore rule, the placeholder example and the content hash are done. **The commit was declined by the permission prompt**, so `commit: null`. |
| C5 | Phase 0 predictions for the discovery cases FM-06 to FM-11 | Phase 2b (FM-05), moved from Phase 5 in R4 | Open |

## Phase 2 results

Details: [notes/02-harness.md](notes/02-harness.md).

- **Catch-up.** C1 to C3 are done and C4 is partly done (see the table above). The reinstall reproduced Phase 1 exactly: Tab distances of 26, 24 and 26, initial focus on "General", focus returning to "Files settings", Vue 2.7.16, and matching digests.
- **Harness built.** It has these parts:
  - `tests/support/tracer.ts`, the read-only tracer with four passive detectors;
  - `tests/support/harness.ts`, with fixtures, the JSONL recorder, `tabTo`, `tabSequence`, `cycleOf`, `waitDialogStable` and `waitDialogGone`;
  - `tests/playwright.config.ts`, with projects for version × browser × motion;
  - `scripts/summarize.mjs`, which writes `results/summary.json` and `results/matrix.md` and applies the §4 classification;
  - `scripts/harness-version.mjs`.

  A self-test on a synthetic page makes all four detectors fire in Chromium and Firefox.
- **FM-01 (35.0.3, Chromium, 3 runs × 2 motion preferences): PASS in both cells.** All 10 APG checks pass 3/3, and every Phase 0 prediction held:
  - initial focus is on "General", with `aria-current` and the visual class in agreement;
  - the Tab cycle has 22 stops, ends on "Close" and wraps, and Shift+Tab is its exact reverse;
  - Escape and the close button return focus to the same invoker element;
  - reduced motion makes no difference.

  Medians: first focus inside the dialog 42 ms after Enter; focus back on the invoker 5 to 12 ms after the close key; dialog removed at 303 ms.
- **Detector flags in FM-01.** Only `outside-modal`, twice per cycle: while entering (about 40 ms) and while leaving (about 300 ms). Both are pre-registered as UX. There were no body, late-focus or removed-focus flags, and no errors. The settings navigation is fully in view at 1440×900.
- **Harness correction.** The first build of the `focused-removed` detector gave a false positive: the unified search's "Close search" button is re-rendered away during a Tab handover. It is fixed. The runs made before the fix, and the runs before the self-test changes, are kept in `results/superseded/`. The results of record were made with harness `6449f6f011ad`.

## Phase 1 results

- **Exit check passed.** It ran on 33.0.11, 34.0.6 and 35.0.3, in both Chromium and Firefox. In every run, the test user reached `/apps/files/files` with no visible dialog and the same file list (`Projects`, `Reports`, `readme.txt`, `todo.txt`). There were no page or console errors.
- **Phase 1 gate passed.** Files settings runs on `@nextcloud/vue` 8.42.0, `focus-trap` 7.8.0 and Vue 2.7.16 on all three versions. The shipped bundle licenses show this. At runtime the dialog exposes `__vue__` and no `__vueParentComponent`, and its owner chain is `NcModal → NcDialog → NcAppSettingsDialog → FilesAppSettings`. **The Phase 0 predictions still apply.**
- **Images.** All three are pinned by digest, and the pulled digests match the Phase 0 Hub digests. Playwright is 1.65.1, with Chromium 159.0.8154.6 and Firefox 159.0, in the pinned arm64 Linux image.
- **D1** is applied through firstrunwizard's own per-user state (`firstrunwizard/show` set to the server version, the same value its close handler writes). **No app was disabled or installed, so there is no D1 deviation.**
- **D2** is done: user `focus`, non-admin, no groups.
- **New facts for later phases** (details in [notes/01-environment.md](notes/01-environment.md)):
  - The nested Vue 3 is 3.5.45 on 34 and 35.
  - 35 bundles `@nextcloud/dialogs` 8.0.0 and `@nextcloud/sharing` 1.0.0-beta.4.
  - The enabled app sets differ by version: 47, 50 and 51 apps.
  - The Tab distance to "Files settings" is 24 or 26 presses, depending on version.
  - The trap stack is empty at landing, so there is no sign of vue#8723.

## Plan revision R3 (second hypothesis review, 2026-11-30)

- **Files settings is reduced to control runs.** Phase 3 checks the Phase 0 predictions on 35 with Chromium. Phase 4 runs 60 control cells across versions and browsers, replacing the 264-cell matrix. No more permutations unless a prediction fails.
- **Discovery is now FM-05 to FM-11** (plan §7.2), with priorities:
  - **P0:** the source-guided inventory; file deletion with confirmation and removal of the focused row (FM-06); account editing with the password prompt over the edit dialog, a Vue 3 dialog on top of a Vue 2 one (FM-07).
  - **P1:** move or copy (FM-08); the user status dialog from the Dashboard and from the user menu (FM-09).
  - **P2:** unified search with the custom date range (FM-10); quick probes (FM-11).
  - **Deferred:** app passwords, the sharing sidebar, H8 and H11.
- **The H1-v9 timing sweep** runs only on dialogs already under test: deletion confirmation (FM-06) and user status (FM-09).
- **New pre-registered classifications** (plan §4):
  - when the invoking element is removed: an APG FAIL if focus ends on `body`, otherwise a list of acceptable destinations;
  - a dialog opened from a menu returns focus to the menu's trigger;
  - in nested dialogs, Escape closes only the top one;
  - logical focus (`aria-activedescendant`) is observed, not judged;
  - late focus changes have their own rule.

  A new duplicate status, REGRESSION, covers a closed issue whose fix is present but the defect still reproduces.
- **Harness additions** (plan §6), built in Phase 2:
  - passive detectors for focus moving to `body`, late focus changes, focus outside every open modal, and removal of the focused element;
  - dialog detection beyond `.modal-mask`;
  - the length of `window._nc_focus_trap` at each checkpoint.
- **Corrections to the second review**, checked at v35.0.3 (details in [possible-directions.md](possible-directions.md), second review):
  - Account editing needs an admin account. The plan adds `focus-admin` (D9, proposed).
  - In the edit-account dialog, Save is only `aria-disabled`, not disabled. H8 therefore does not apply there.
  - The difference in user status return focus is probably intentional (the menu item disappears; the Dashboard button does not).
  - Unified search is a Vue 2 app, so FM-10 tests competing traps from the same library version, not a mixed stack.

## Decisions taken

- Phase 1:
  - The runner reaches the instances by service name (`http://ncXX`). The host reaches them through 127.0.0.1:8033 to 8035.
  - Throwaway credentials are kept in `docker/local-test.env`.
  - Login through the UI is setup only and may use locator fills. Test steps keep to `page.keyboard` and `page.mouse` (now in plan §6).
  - The default app stays the stock Dashboard. The harness opens `/apps/files` directly.
- Earlier decisions are unchanged:
  - Target versions and digests (D6).
  - The Files library versions (confirmed).
  - H1 and H4 falsified on paper for Files settings.
  - Mixed stacks only when reachable through the normal UI (D8).
  - The pre-registered classifications (D7, now extended).

- Phase 2:
  - FM cases run on the Playwright Test runner (`npm run pw`, with `VERSIONS`, `BROWSERS` and `MOTIONS`), with `workers: 1` and `retries: 0`. Repeats are explicit (`--repeat-each`). Run IDs `rNN` continue to count up in each cell's folder, so the 10 re-runs extend an existing cell.
  - The tracer samples `activeElement` on every frame for the whole run, a superset of the §6 window. The detectors are armed after the first trusted input.
  - The session is checked before each test and renewed through the UI login when needed (setup only).
  - Superseded raw runs are kept, never deleted: `results/superseded/<reason>/`. Self-test output goes to `results/selftest/`. Both are git-ignored, like `results/raw/`.

## Owner decisions (2026-11-30)

- **D3:** local git commits at each phase boundary (no remote, no push), **and** a content hash of the harness files. Every result records both.
- **D9:** yes. The hook creates `focus-admin` (admin group), used only for FM-07.
- **D10:** yes. The password prompt is obtained only by natural session ageing (waiting), with no clock or session manipulation.

## Open questions for the spike owner

1. **D3 commit.** The first local commit was declined by the permission prompt in this session, as it was in Phase 1. Please either allow `git commit` for this project, or make the commit yourself from the project folder: `git add -A && git commit -m "Spike harness through Phase 2"`. `.gitignore` already excludes `docker/local-test.env`, `.auth/`, `results/raw/`, `results/logs/`, `results/selftest/` and `results/superseded/`. Until then, results are traceable through the content hash only.

## Risks

- If Tab does nothing on a page, check vue#8723 (a hidden v9 modal) before suspecting the harness.
- Patches 33.0.12, 34.0.7 and 35.0.4 are due 2026-12-10. Keep the pinned versions and record the test dates (D6).
- The timing results come from an arm64 Docker VM on macOS. Report this with any timing result.
- Destructive cases (FM-06, FM-08) depend on the seed script fully resetting `Projects/focus-fixtures/` and the trash before every run. `resetDestructive()` throws if its exit check fails.
- **Vue 3 runtime detection is unproven.** Vue 3 sets `__vueParentComponent` only in development or devtools builds. The tracer falls back to `__vue_app__`, but a teleported v9 NcModal may show `method: 'none'`. FM-05 must check this on a real Vue 3 dialog, and use the bundle licences and component chain as a fallback.
- **D4.** Stock Google Chrome (`channel: 'chrome'`) may not be installable in the arm64 Linux Playwright image. Check before Phase 7.

## Next action

**Phase 2b: desk check for discovery** (plan §8; budget 25 tool calls). No discovery case is run yet.

1. Run FM-05: search the v35.0.3 source for the patterns in plan §7.2, and trace each hit to a workflow reachable by `focus` or `focus-admin`.
2. Do C5: give every case FM-06 to FM-11 a prediction with cited source lines, the shipped library version and a falsifying condition. The *from source, unverified* predictions in plan §7.2 are the starting point.
3. Settle Vue 3 detection (see Risks): open the deletion confirmation through the normal UI, cancel it, and check what the tracer reports. Fix the detection, or fall back to the bundle licences and the component chain.
4. Write `notes/05-inventory.md`, update this file, and **stop for the spike owner's review** before Phase 3.

After the review, start Phase 3 on 35.0.3 with Chromium (plan §8; budget 30 tool calls):

1. Before running, extend `scripts/summarize.mjs` to bin timing conditions by **measured** delay (`openToNextKey`, in-page), not by intended delay.
2. Write and run these cases, 3 runs per cell:
   - **FM-04:** variants A (keyboard activation of a lower nav link, focus sampled 0 to 1000 ms, then Tab), B (PageDown and ArrowDown) and C (`mouse.wheel` over the content).
   - **FM-02:** 22 cells × 2 motion preferences, covering the opening race, the control, the closing race (Enter at 0 to 350 ms, Tab at 0 to 200 ms) and rapid cycles.
   - **FM-03:** `press('?')` and `press('Shift+Slash')`, starting from a row's name link, never a checkbox.
3. Re-run every non-PASS cell 10 more times. Add the cell key to `results/suspected.json`.
4. Compare each result with its Phase 0 prediction (held or not held). Record H5 evidence in `notes/h5-interactions.md`.
5. Run `npm run summarize`, update `STATE.md`, and commit if allowed (D3).

Environment:

- The containers are running. Start them with `npm run up`, seed with `npm run seed`, and repeat the gate with `npm run gate`.
- Run the tests with `VERSIONS=35 BROWSERS=chromium MOTIONS=… npm run pw -- --repeat-each=3 fm/<spec>`.
- Reset the destructive folder with `node scripts/seed-fixtures.mjs --reset`.
- Phase 0 source clones are gone. Download again only the files a phase needs.

## Recommendation inputs

See [notes/recommendation-inputs.md](notes/recommendation-inputs.md). It has 8 entries:

- entries 1 and 4 are confirmed;
- entries 2 and 3 are pending;
- entries 5 (where focus goes depends on whether the invoker still exists) and 6 (logical focus versus DOM focus) were added in the plan revision and are pending;
- entries 7 (focus outside a modal is normal while it is entering or leaving, so checks need lifecycle phases) and 8 (a precise definition of "the focused element was removed") were added in Phase 2 and are confirmed.
