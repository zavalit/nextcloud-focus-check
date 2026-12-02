# Nextcloud keyboard focus spike: report

Nextcloud 33.0.11, 34.0.6 and 35.0.3, in Chromium and Firefox. Plan revision R5 ([plan.md](../plan.md)). Runs from 2026-11-30.

## Outcome

**All three leads are real defects. They reproduce on every tested version and browser, and none is already reported in this form.**

| Lead | Verdict | Duplicate status | Evidence |
|---|---|---|---|
| **A.** After the Files "Move or copy" picker closes (Close button, Copy or Move), keyboard focus is on `body`. Focus should be on the row's Actions button, or on the next row when Move removes the row. | **FAIL**, 10/10 in each of 18 cells | **RELATED**: the same library mechanism was fixed for the user-status dialog only ([server#43270](https://github.com/nextcloud/server/issues/43270)) | [evidence/A](evidence/A/README.md) |
| **L1.** Once a file row is "active" (one ArrowDown on a row's Actions button is enough), Enter on a menu button, a menu item or the "New" button runs that row's default action instead. Space still works. | **FAIL**, 10/10 in each of 18 cells; the Space control passes in all 6 | **RELATED**: [server#62245](https://github.com/nextcloud/server/issues/62245) had the same handler without an active row; its fix kept this case | [evidence/L1](evidence/L1/README.md) |
| **L2.** Escape does not close the Move or copy picker while focus is in its filter field, which is where focus starts. | **FAIL**, 10/10 in each of 6 cells; the control (one Tab, then Escape) passes in all 6 | **NOVEL** | [evidence/L2](evidence/L2/README.md) |

- **Totals.** 457 runs in 54 cells: 42 FAIL, 12 PASS (controls). Nothing was FLAKY, BLOCKED or INCONCLUSIVE.
- **Mechanism.** Each run shows the mechanism its lead predicts.
- **Same cause on all three versions.** The root cause is the same at all three release tags and in all shipped library versions. It is unchanged on the upstream default branches as of 2026-11-30.
- **Watch it.** [screencasts/index.html](screencasts/index.html) has one narrated video per scenario (35, Chromium), with keyboard focus, Files' active row and focus on `body` drawn on the page. These are demonstration runs, recorded separately and not counted in the verdicts.
- **Details.** Every cell: [results/matrix.md](../results/matrix.md). Step 3 summary: [notes/03-summary.md](../notes/03-summary.md). Root cause with permalinks: [notes/03-root-cause.md](../notes/03-root-cause.md).

### Why it matters to a keyboard user

- **A.** After moving, copying or just closing the picker, the next Tab starts again from the top of the page. In these runs the file row was about 50 Tab stops from there.
- **L1.** The menu doesn't open and Files opens a different item instead. Arrow keys set the active row from many places, and so does opening any row action. So users who try arrow keys on a row then find Enter "broken" across the page. If the active row is a text file, Enter opens it in the editor. That happened twice during Phase 2b (see the incident in [STATE.md](../STATE.md)).
- **L2.** The standard way to cancel a dialog fails from the dialog's initial focus. Escape works only after the user first Tabs away from the field.

## Method

- **Instances.** Official `nextcloud:<patch>-apache` Docker images pinned by digest, with SQLite and default settings. Test user `focus`; fixtures seeded by `scripts/seed-fixtures.mjs` ([docker/compose.yml](../docker/compose.yml), [fixtures/](../fixtures/)).
- **Browsers.** Playwright 1.65.1 in its Linux arm64 container, with Chromium 159.0.8154.6 and Firefox 159.0. Viewport 1440×900, en-US, UTC, light theme, `reducedMotion: no-preference`.
- **Input.** Only `page.keyboard`: trusted key events sent through the browser's automation protocol (CDP for Chromium, Juggler for Firefox). **This is not OS-level input.** No programmatic focus was used, and no injected script changed page state. Every step is reachable through the normal UI.
- **Observation.** A read-only tracer recorded focus events, `document.activeElement`, dialogs and their transitions, the focus-trap stack, the route and Files' active row. Checks read the page; they never change it.
- **Expectations fixed before any run.**
  - Sources: the WAI-ARIA APG [modal dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/#keyboardinteraction), [menu button](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/) and [menu](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/#keyboardinteraction) patterns, and WCAG 2.2 SC 2.1.1 for the Space control.
  - A cell is lead condition × version × browser. **PASS**: all of at least 3 runs meet the expectation. **FAIL**: all of at least 10 runs violate it.
- **Safety.** Copy and Move ran only in `Projects/focus-fixtures/`, which was reset before every run and checked after it. All 457 runs left the fixtures unchanged.
- **Traceability.** Every run records the git commit and a content hash of `docker/`, `fixtures/`, `scripts/` and `tests/`.
  - All step 3 runs: commit `38321f9`, hash `a818a7f1cb44`.
  - Step 2 runs: the same hash, at commit `8432c5c` before the specs were committed unchanged.
  - One step 1.4 run: commit `1eb4e4e`, hash `44725e45c4d1`.
- **Root cause.** Read at the release tags (server v33.0.11, v34.0.6, v35.0.3) and at the library versions each instance actually serves:
  - **Files (Vue 2):** `@nextcloud/vue` 8.42.0, vueuse 11.3.0, `focus-trap` 7.8.0.
  - **Picker (Vue 3):** `@nextcloud/dialogs` 7.6.0 on 33 and 34, and 8.0.0 on 35, with `@nextcloud/vue` 9.14.x and `focus-trap` 8.2.x.
- **Duplicates.** 39 queries in the pre-check and 35 in step 3 searched open and closed issues and pull requests in nextcloud/server, nextcloud-libraries/nextcloud-vue and nextcloud-libraries/nextcloud-dialogs, plus vueuse for L1's mechanism. Step 3 also covered [server#58380](https://github.com/nextcloud/server/issues/58380) and the issues it links. Every query and hit is in [duplicates.md](duplicates.md) and `duplicates-raw/`.

## Caveats

- **Automation input, not OS input.** Real keyboards go through the OS and the browser's input pipeline. These events enter one level below that. The mechanisms are page-level key handlers, so we expect the same result with a real keyboard, but that was not tested.
- **No assistive technology.** No screen reader, voice control or switch device was used. What a screen reader announces after focus falls to `body` was not recorded.
- **Playwright's browser builds** only: no stock Chrome, Edge or Safari. Timings come from an arm64 Docker VM on macOS. The verdicts don't depend on timing, but the millisecond figures do.
- **Default settings only.** The deletion warning is off by default, so A was tested on the Move or copy picker only, not on the delete confirmation.
- **L1 needs an active row.**
  - The runs set it with one ArrowDown on a row's Actions button.
  - Opening any row action sets it too (source: [FileEntryActions.vue L330-L341](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FileEntry/FileEntryActions.vue#L330-L341)). That path was observed (the route's file ID changes) but not tested as an L1 case.
  - For safety, Enter was pressed only when the active row was a folder.
- **The screenshots can't show focus on `body`.** The run records are the evidence for where focus went.
- **Patches due 2026-12-10** (33.0.12, 34.0.7, 35.0.4) were not tested.

## Deviations from the plan

- **Lead A on FM-08 only.** The delete confirmation (FM-06a) does not appear with default settings, so the owner dropped it (step 1.4).
- **L1 prediction corrected before any L1 run (step 1.3).** The first R5 text said arrows inside the open menu move the active row. They do not; arrows on the menu *button* do. The plan was corrected before the first L1 run.
- **L2 was added during the spike.** It was seen in 2 of 2 early Escape runs of lead A (step 1.4), before its classification was registered. Those runs are not counted. L2 was registered in the plan before any counted run. The early Escape condition of A stays in the matrix as one BLOCKED run (`FM-08 escape-middle`), and L2 replaces it.
- **35 in Chromium was not re-run in step 3.** Its step 2 runs meet the counts with the same harness content. That cell set includes one step 1.4 run on an older harness (Close button, r01). Without it, the cell is still FAIL 10/10.
- **Controls ran 3 times per cell in step 3,** as the owner asked.
- **Budget.** The tool-call budget was raised twice by the owner (to 150, then 250). About 205 were used.
- **Commits.** The owner made all commits. The agent's commits are blocked by the permission settings.

## Not run

These are predictions only. Their reasoning stays in [notes/00-desk-check.md](../notes/00-desk-check.md) and [notes/02b-inventory.md](../notes/02b-inventory.md).

- Files settings beyond FM-01. FM-01 passed in Phase 2. FM-02 to FM-04 were predicted to pass.
- The v9 opening-race timing sweeps: family B in FM-06b and FM-09.
- FM-06a (the delete confirmation; off by default, dropped by the owner).
- FM-06b (the Delete hotkey).
- FM-07 (the password prompt over the edit-account dialog).
- FM-09 (user status).
- FM-10 (unified search).
- FM-11 (quick probes).
- Reduced motion, stock Chrome, and the items deferred in R4.

**Seen but not pursued, as leads only:**
- **A and L1 together.** Opening "Move or copy" makes its row active. After Close or Copy, focus is on `body` and charlie.txt stays active, so the next Enter on a non-input control would probably open charlie.txt. Not tested (plan rule: no new cases).
- **Every v9 NcModal with focus in a text field** probably has L2's Escape behaviour. Not tested.
- **Delete from the row menu.** With default settings it deletes at once, and focus falls to `body`. There is no dialog, so the registered APG dialog rule does not apply.
- **The Viewer.** The Text editor keeps Tab, and one Escape did not close the Viewer (2 observations, no prediction).

## Recommendations for UJG and Journey Mesh

[recommendations.md](recommendations.md) condenses the 14 recommendation inputs into six points:

1. A focus postcondition after a transition, as a set of acceptable targets (A).
2. Surface lifecycle phases, with checks in the opening phase (A).
3. A dismiss step kind that is valid only in some focus contexts (L2).
4. Both Enter and Space on keyboard activations, keeping the canonical failure even when a fallback works (L1).
5. Observable "active item" state (L1).
6. Moves described by target, and surfaces discovered from what is served.

## Files

| Path | Content |
|---|---|
| [evidence/A/](evidence/A/README.md), [evidence/L1/](evidence/L1/README.md), [evidence/L2/](evidence/L2/README.md) | For each lead: steps, expected versus actual, trace excerpts, root cause. Representative runs (`runs/*/`: run record, screenshots, `trace.txt`). |
| [screencasts/index.html](screencasts/index.html), `screencasts/nc35-chromium/*.mp4` | Videos of the 9 scenarios (A: Close, Copy, Move; L1: 3 conditions plus the Space control; L2: Escape plus its control) with a focus overlay. Made by `screencast/` (`npm run screencast`, then `npm run screencast:convert`), outside the harness hash. `npm run try -- <id>` (for example `A-1`) opens one scenario in a visible browser to reproduce it by hand; run records in `../results/screencast-runs/` (git-ignored). |
| [duplicates.md](duplicates.md), `duplicates-raw/` | Duplicate search: every query and hit |
| [recommendations.md](recommendations.md) | Recommendations for UJG Operability and Journey Mesh |
| [../results/matrix.md](../results/matrix.md), [../results/summary.json](../results/summary.json) | Every cell |
| [../notes/03-summary.md](../notes/03-summary.md), [../notes/03-root-cause.md](../notes/03-root-cause.md) | Step 3 summary; root cause with permalinks |
| `../results/raw/` | All run records and screenshots (git-ignored, kept locally) |

**To reproduce one cell**, for example L2 on 34 in Firefox:

```sh
npm run up && node scripts/seed-fixtures.mjs --check
VERSIONS=34 BROWSERS=firefox MOTIONS=no-preference npm run pw -- --repeat-each=10 fm/lead-l2.spec.ts
npm run summarize
```

The specs are `tests/fm/lead-a.spec.ts`, `tests/fm/lead-l1.spec.ts` and `tests/fm/lead-l2.spec.ts`.
