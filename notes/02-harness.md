# Phase 2: catch-up, harness and FM-01 baseline

Date: 2026-11-30 · Plan revision **R3** · Nextcloud 35.0.3, Chromium 159.0.8154.6 (Playwright 1.65.1, arm64 Linux container) · Harness content hash **`6449f6f011ad…`** (23 files), git commit **none** (see C4) · Machine-readable: [results/environment.json](../results/environment.json), [results/runtime-gate.json](../results/runtime-gate.json), [results/summary.json](../results/summary.json), [results/matrix.md](../results/matrix.md)

## Catch-up tasks

| ID | Result |
|---|---|
| C1 | **Done.** The hook creates `focus-admin` (group `admin`, English, first-run wizard marked shown). The instances were rebuilt from clean volumes (`down -v`, `npm run up`; log in `results/logs/c1-reinstall.log`). The reinstall reproduced Phase 1 exactly: the same root listing, a Tab distance to "Files settings" of 26, 24 and 26, initial focus on "General", Escape returning focus to "Files settings", and the same Vue 2.7.16 chain, in both browsers. The image digests still match the pins. |
| C2 | **Done.** `fixtures/Projects/focus-fixtures/` has `alpha`, `bravo`, `charlie`, `delta` and `echo.txt`, plus `single/only.txt`. `node scripts/seed-fixtures.mjs --reset [35=http://nc35]` deletes the folder, empties the trash (WebDAV `DELETE` on `trashbin/<user>/trash`), uploads it again, resets the folder modification times and runs the exit check. Tests can import `resetDestructive(base)`. The exit check now verifies the root listing (unchanged), both destructive folders, and an empty trash after a reset. It passed on all three versions. |
| C3 | **Done.** The gate (`tests/phase1/landing-and-gate.mjs`) adds an admin pass. On all three versions and in both browsers, `focus-admin` logs in, saves `.auth/ncXX-<browser>-admin.json` and reaches `/settings/users` with the `focus` and `focus-admin` rows visible. The edit-account dialog is opened with the keyboard only (row "Toggle account actions menu" → Enter → "Edit" → Enter). **It exists on 34 and 35 and not on 33**, as expected. On 34 and 35 it is Vue 2.7.16: `NcModal → NcDialog → EditUserDialog → UserList`. On 33, "Edit" switches the row to inline editing. Source check: `EditUserDialog.vue` returns 404 at v33.0.11. |
| C4 | **Partly done.** `docker/local-test.env` is in `.gitignore`, and `docker/local-test.env.example` holds placeholders. A credential scan found no secret in any file that would be committed. `scripts/harness-version.mjs` computes the content hash, which `environment.json` and every run record. **The first local commit was declined by the permission prompt in this session** (as in Phase 1), so `commit` is `null` everywhere. Results stay traceable through the content hash. |

## Harness

| File | Role |
|---|---|
| `tests/support/tracer.ts` | Read-only in-page tracer (plan §6), injected with `addInitScript` |
| `tests/support/harness.ts` | Fixtures, recorder, keyboard helpers (`press`, `tabTo`, `tabSequence`, `cycleOf`), dialog helpers (`waitDialogStable`, `waitDialogGone`), `openFiles` |
| `tests/playwright.config.ts` | Projects `nc<version>-<browser>-<motion>`, built from `VERSIONS`, `BROWSERS` (chromium, firefox, chrome) and `MOTIONS`; `workers: 1`, `retries: 0`, `trace: retain-on-failure` |
| `tests/fm/fm01.spec.ts` | FM-01 |
| `tests/selftest/tracer.spec.ts` | Detector self-test on a synthetic page (no Nextcloud) |
| `scripts/summarize.mjs` | Writes `results/summary.json` and `results/matrix.md` |
| `scripts/harness-version.mjs` | Commit plus content hash (D3) |

Run: `VERSIONS=35 BROWSERS=chromium MOTIONS=no-preference,reduce npm run pw -- --repeat-each=3 fm/fm01`, then `npm run summarize`.

### How the plan's requirements are implemented

- **Input.** Test steps use `page.keyboard` only. The recorder writes the input method into each run's `meta` line. Setup uses `page.goto`, plus locator fills for login only.
- **Login.** `storageState` comes from `.auth/`. Before each test, the session is checked with an OCS request. If it is missing or expired, the harness logs in again through the UI.
- **Tracer.** It records:
  - `focusin` and `focusout` (capture phase), window blur and focus;
  - `keydown`, `pointerdown` and `wheel`, captured on `window` so their timestamps come first;
  - `scroll` (capture phase on `document`, tagged `dialog__content` or `app-settings__content>div`);
  - dialog added, removed and Vue transition class changes, through a `MutationObserver` on `document`;
  - `aria-hidden`, `inert` and `aria-modal` changes on dialogs and on children of `body`;
  - errors and unhandled rejections.

  Every event carries a `performance.now()` timestamp. Element identity is kept in a `WeakMap`, never in DOM attributes.
- **`activeElement` sampling.** The tracer samples it on **every** animation frame for the whole run and logs each change, together with the trap-stack length and `document.hasFocus()`. This covers the plan's window ("from the opening key until 1 s after stable or removed") and more. `waitDialogGone` waits 1 s after removal before a checkpoint.
- **Passive detectors.** They are armed after the first trusted input:
  - `focus-on-body`: episodes, reported as transient if shorter than 100 ms, otherwise persistent;
  - `outside-modal`: reported with the dialog's phase (entering, stable or leaving);
  - `late-focus`: a focus change more than 500 ms after the last input;
  - `focused-removed`.

  The self-test makes all four fire in Chromium and Firefox (`results/selftest/`).
- **Checkpoints.** Each checkpoint records:
  - the active element, with tag, id, role, approximate name, `tabindex`, `aria-activedescendant`, `aria-current`, `aria-modal`, `aria-hidden` and `inert` on ancestors, dialog membership and CSS path, confirmed with `locator(':focus').ariaSnapshot()`;
  - the trap-stack length;
  - every dialog, with visibility, opacity, transition classes and Vue ownership;
  - the settings navigation links, with `aria-current`, the visual `--active` class and whether they are in the viewport;
  - the four scroll positions;
  - a screenshot (`results/raw/…/<run>-NN-<checkpoint>.png`).
- **Checks.** Every check carries a source tag. APG and WCAG violations are soft assertions, so the Playwright trace is kept. UX checks have `pass: null` and never fail a run.
- **Classification.** The summarizer applies §4: PASS needs at least 3 runs, or at least 10 for cells listed in `results/suspected.json`; FAIL and FLAKY need at least 10 runs; a violation with fewer runs is SUSPECTED. Detectors appear per cell, as leads.

### Corrections made while building

1. The detector records first overwrote the recorder's `kind` field. The field was renamed to `detector`.
2. **`focused-removed` false positive.** Tabbing through the header on 35, the unified search's "Close search" button is removed by a Vue re-render. The re-render runs *between* `focusout` (with `relatedTarget` = Notifications) and `focusin`, when `activeElement` is `body`. The user never loses focus. The detector now stops tracking an element once `focusout` names another element as `relatedTarget`.

   The six FM-01 runs made before this fix had identical check results (all PASS). They are kept in `results/superseded/fm01-aeb42cf3ecbb-detector-false-positive/`. A further six runs, made before the self-test changes, are in `results/superseded/fm01-08afc0d6b12b-pre-selftest-harness/`. The results of record were made with harness `6449f6f011ad`.

### Known limits

- **Vue 3 detection.** Vue 3 sets `__vueParentComponent` only in development builds or builds with devtools enabled. The tracer falls back to `__vue_app__` on the mount container. A *teleported* Vue 3 modal (v9 NcModal) may have neither, and is then reported as `method: 'none'`. **FM-05 must check this on a real Vue 3 dialog** (for example the deletion confirmation) before relying on runtime Vue detection there. Bundle licences and the component chain remain the fallback evidence.
- **Binning by measured delay** for the timing sweeps (FM-02) is not built yet. Each run already records `openToNextKey` (in-page time from the opening key to the next key). Phase 3 adds the bins.
- **D4, stock Chrome.** `channel: 'chrome'` is wired up but untested. It is unverified whether Google Chrome can be installed in the arm64 Linux Playwright image. Check this before Phase 7.

## FM-01 baseline (35.0.3, Chromium, 3 runs × 2 motion preferences)

**Both cells PASS** (10 APG checks, 3/3 each). Every Phase 0 prediction held:

| Prediction (desk check) | Observed | Held |
|---|---|---|
| Initial focus inside the dialog, on the first nav link "General" (F5, F8) | "General" 6/6, with `aria-current="true"` and the visual `--active` class in agreement | yes |
| The close button is last in the Tab order (F8) | The Tab cycle has 22 stops: 6 nav links, then 15 section controls (from "Sort favorites first" to "How to access files using WebDAV"), then "Close". It wraps to "General". Shift+Tab gives the exact reverse (6/6). | yes |
| Escape closes the dialog and returns focus to the invoker (F3 to F5) | 6/6. The return target is the same element (handle identity), not just the same name. | yes |
| The close button returns focus to the invoker | 6/6 | yes |
| No difference with reduced motion (F14) | Identical checks, order and detector pattern. Timings are within noise. | yes |
| Vue 2.7.16 dialog (Phase 1 gate) | `__vue__`, 2.7.16, 6/6 dialogs | yes |

Timing medians, in-page, from the key:

| Measure | no-preference | reduce |
|---|---|---|
| Dialog node added | 31 ms | 24 ms |
| First focus inside the dialog (observed trap activation plus delayed initial focus) | 42 ms | 43 ms |
| Focus returned to invoker after the close key | 5 ms | 12 ms |
| Dialog node removed after the close key | 303 ms | 303 ms |

These timings come from an arm64 Docker VM on macOS.

**Detector flags.** Every run shows `outside-modal` exactly twice per open and close cycle:

- *entering:* focus is still on the invoker for about 40 ms, until the delayed initial focus;
- *leaving:* focus is back on the invoker while the dialog fades out for about 300 ms.

Both match the pre-registered UX classification (plan §4), which is not an APG failure. There were no `focus-on-body`, `late-focus` or `focused-removed` flags, no page or console errors, and 3 console warnings per cell (the viewer app's MIME configuration).

**Viewport.** At 1440×900, all 6 settings navigation links are in the viewport (6/6 runs), as plan §5 requires.

**Scroll.** Tabbing into the lower section controls scrolls `.dialog__content` (25 to 28 events per cell). The inner `.app-settings__content > div` scrolled 0 times, which is consistent with H4 being falsified on paper (F11). FM-04 tests this on purpose.

## Facts for later phases

- **FM-02 (Phase 3).** The closing race window is real. The dialog node stays in the page for about 303 ms after Escape, while focus is already back on the invoker after 5 to 12 ms. That is where H2's swallowed reopen should appear.
- **FM-10 (Phase 6).** The header's unified search re-renders while focus passes through it: the "Close search" button disappears when focus leaves the search field. This is not a defect, but FM-10 should expect DOM churn there.
- **FM-07 (Phase 5).** The admin "Edit" item sits in the row actions menu on 34 and 35, about 20 to 23 Tab presses from page load to the first row's toggle. The dialog is Vue 2, so the password prompt over it would be the Vue 3-over-Vue 2 stack.
