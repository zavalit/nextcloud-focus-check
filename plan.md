# Spike: Nextcloud Focus Management Verification

Status: Phase 2 done (C4 partly: commit declined), Phase 2b next · Plan revision **R4** (2026-11-30; see §12 for what changed and the catch-up tasks) · Environment: [notes/01-environment.md](notes/01-environment.md) · Hypotheses: [possible-directions.md](possible-directions.md) · Desk check: [notes/00-desk-check.md](notes/00-desk-check.md) · Progress: [STATE.md](STATE.md)

## 1. Objective

Discover and reproduce previously unreported keyboard focus-management defects in vanilla Nextcloud Server across all currently supported community releases.

The results will inform the evolution of UJG Operability, Journey Mesh and a handcrafted focus-management discovery skill.

Do not assume that the suspected defects exist. A successful spike may conclude that no novel defect was found. Report that outcome explicitly.

**Where the effort goes.** Phase 0 predicts no APG or WCAG failure in Files settings, and Phase 1 confirmed the library versions those predictions rest on. Files settings is therefore tested by a small set of control runs (FM-01 to FM-04). Most of the remaining effort goes to discovery (FM-05 to FM-11), focused on two situations:

- focus responsibility passes between components, especially across Vue 2 and Vue 3;
- the element that had focus disappears or is replaced.

These are predictions and priorities, not results. Test them; do not treat them as conclusions.

## 2. Constraints

- Do not modify Nextcloud, UJG or Journey Mesh.
- Do not install additional Nextcloud apps. Any change to bundled defaults is listed under §3 and reported as a deviation.
- Do not submit or comment on upstream issues or pull requests.
- Do not fabricate findings or force negative results.
- Do not programmatically place or repair focus. Every focus change in a test step comes from genuine keyboard or pointer input sent through Playwright.
- Do not open dialogs, change component state, call application code or change the page clock from injected scripts. Every case must be reachable through the normal UI by a test account. A case that is not reachable that way is BLOCKED.
- Prefer failures under ordinary keyboard use to failures that need precise timing. Timing sweeps run only on dialogs that are already under test.

## 3. Decisions

| ID | Decision | Value |
|---|---|---|
| D1 | First-run wizard modal on first login | Applied in Phase 1 through the app's own per-user state (`firstrunwizard/show`). No app disabled, so no deviation. |
| D2 | Test account | Non-admin user `focus`, created with `occ`. Used for every case except FM-07. |
| D3 | Harness versioning | Local git commits at each phase boundary (no remote, no push), plus a content hash (fingerprint) of `docker/`, `fixtures/`, `scripts/` and `tests/`. Every result records both. Never commit credentials or sessions: `.auth/` is already ignored; `docker/local-test.env` is ignored too, with a placeholder copy, `docker/local-test.env.example`, committed instead. |
| D4 | Confirmation in stock browsers | Re-run Chromium failures against stock Google Chrome (`channel: 'chrome'`). List Firefox failures for manual confirmation by a human; the report states when this was not done. |
| D5 | Database | SQLite, one per instance. |
| D6 | Patches due 2026-12-10 (33.0.12, 34.0.7, 35.0.4) | Keep 33.0.11, 34.0.6 and 35.0.3, pinned by image digest. The report records the test dates and says that newer patches exist. |
| D7 | Classifications fixed before testing | See §4, "Pre-registered classifications". |
| D8 | Mixed Vue 2/Vue 3 dialog stacks (H5) | Test only if the stack can be reached through the normal UI (§2). Otherwise BLOCKED, with the inventory as evidence. |
| D9 | Admin test account | A second account, `focus-admin`, in the `admin` group, created with `occ`. Used only for FM-07, because editing accounts needs admin rights. |
| D10 | Getting the password prompt in FM-07 | Natural session ageing only. Phase 5 reads the trigger condition in the shipped `@nextcloud/password-confirmation`, then uses a `focus-admin` session old enough to need confirmation. No clock or session manipulation. If that is not possible, FM-07 is BLOCKED. |

D3 and D6 to D10 were decided by the spike owner on 2026-11-30.

## 4. Definitions

### Result classification

A matrix cell is case × condition × Nextcloud version × browser × motion preference.

- **PASS**: every run meets the expected behaviour (at least 3 runs; at least 10 if the cell was ever suspected).
- **FAIL**: every run (at least 10) violates the expected behaviour under the stated condition. A failure that occurs only at a given measured delay, but always occurs there, is FAIL for that condition and labelled *timing-dependent*.
- **FLAKY**: some but not all of at least 10 runs under identical conditions violate it. Report the rate.
- **BLOCKED**: could not be executed (environment, feature absent, shortcut did not fire, case not reachable through the normal UI). State the reason.
- **INCONCLUSIVE**: executed, but the evidence cannot separate a defect from a tooling artefact, or the expectation is ambiguous.

### Expectation source

Tag every check with one source:

- **APG**: explicit in the [WAI-ARIA APG modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/#keyboardinteraction). This includes its rule for closing a dialog: focus returns to the invoking element unless that element no longer exists, in which case focus goes to another element that provides a logical work flow.
- **WCAG**: an explicit WCAG 2.2 success criterion. Cite it.
- **UX**: context-dependent judgment. A UX-only deviation is reported as an observation, never as FAIL.

### Pre-registered classifications

These are fixed before the relevant browser runs, so the results cannot influence them.

Files settings (FM-01 to FM-04):

- **Stale `aria-current` in settings navigation.** If a navigation link's visual "current" styling and its `aria-current` agree, a mismatch between them and the section shown in the content is UX. If the visual styling and `aria-current` disagree, it is a WCAG 1.3.1 FAIL.
- **Tab at d = 0 in FM-02.** Classify by whether focus is inside the dialog, not by its position in the Tab order. `focus-trap`'s delayed initial focus can absorb the first Tab.
- **Focus on a background control while a dialog fades out after Escape.** UX.
- **Enter on the invoker within about 300 ms of Escape does nothing (H2).** UX, timing-dependent.

Discovery (FM-05 to FM-11):

- **The invoking element was removed (FM-06 confirm, FM-08 move).** This is the APG case where the invoking element no longer exists. Acceptable destinations:
  - the next row;
  - the previous row, if the removed row was last;
  - the file list itself;
  - if the folder is now empty, the empty-folder content, the "New" button or the current breadcrumb.

  Focus on `body`, on the document, or nowhere in the page is an APG FAIL. Any other destination is INCONCLUSIVE, with a description of where focus went and why it may or may not be logical.
- **A dialog opened from a menu item is cancelled or dismissed with Escape.** The menu item no longer exists once the menu closes, so the expected destination is the menu's trigger button [APG]. `body` is a FAIL; any other element is INCONCLUSIVE.
- **Nested dialogs.** Escape closes only the topmost dialog [APG]. Closing an underlying dialog, or both dialogs, is a FAIL. Escape doing nothing while a dialog is still opening is UX.
- **Logical versus DOM focus.** A widget that uses `aria-activedescendant` keeps DOM focus on its input while the active option moves. Judge only DOM focus; record the active descendant as an observation.
- **Delayed focus change.** A focus change more than 500 ms after the last user input, not caused by that input, is UX. It is an APG FAIL if it moves focus out of an open modal dialog, and it is always flagged if focus goes to `body`.
- **A hidden `@nextcloud/vue` 9 modal that blocks Tab across the page.** Duplicate of vue#8723. Its fix (PR #9067) is merged but unreleased, so the status is FIXED-UPSTREAM-UNRELEASED.

### Duplicate status

Tracked separately from the result:

- **NOVEL**: no open or closed issue or PR in nextcloud/server or nextcloud-libraries/nextcloud-vue tracks the same root cause.
- **DUPLICATE**: the same root cause is tracked in an open issue, or in a closed issue whose fix is not in the tested version (link).
- **REGRESSION**: a closed issue has the same root cause, its fix is in the tested version, but the defect still reproduces (link). Not novel, but worth reporting.
- **RELATED**: same symptom with a different root cause, or the reverse (link).
- **FIXED-UPSTREAM-UNRELEASED**: the fix is merged after the library version Nextcloud ships.
- **N/A**: no defect.

A different invocation surface of a tracked root cause is not novel. Deduplicate by root cause, not per Nextcloud version.

## 5. Environment

### Versions

Nextcloud targets, confirmed in Phase 0 on 2026-11-30: **33.0.11, 34.0.6 and 35.0.3**. Nextcloud 32 is end of life. For patches due after that date, see D6.

Library versions, from the lockfiles at each release tag:

| Code under test | Build | Vue | `@nextcloud/vue` | `focus-trap` |
|---|---|---|---|---|
| Files, Settings (including account management), core header and unified search | `build/frontend-legacy` (webpack) | 2.7.16 | **8.42.0** | **7.8.0** |
| Vue 3 apps, such as user status | root (Vite) | 3.5.44 | 9.14.0 (33, 34), 9.14.1 (35) | 8.2.3 (33), 8.2.4 (34, 35) |
| Vue 3 dialogs bundled inside legacy apps: `@nextcloud/dialogs` (8.0.0 on 35), `@nextcloud/password-confirmation`, `@nextcloud/sharing` (35 only) | nested | 3.5.44 (33), 3.5.45 (34, 35) | 9.13.1 to 9.14.1 | 8.2.x |

- **Confirmed at runtime:** only the Files row, in Phase 1, on all three versions ([notes/01-environment.md](notes/01-environment.md)).
- **From source only:** the Settings, core and unified-search entries in `build/frontend-legacy/webpack.modules.cjs`, and user status mounting Vue 3 apps with `createApp`. FM-05 confirms the Vue version of every surface it tests at runtime.

A Vue 2 dialog element exposes `__vue__`; a Vue 3 one exposes `__vueParentComponent`. Vue 2 and Vue 3 dialogs can appear on the same page.

### Topology

- `docker/compose.yml` defines three independent services, `nc33`, `nc34` and `nc35`, from official `nextcloud:<exact-patch>-apache` images pinned by digest. Each service uses SQLite and its own volume, on host ports 8033, 8034 and 8035. The runner reaches them by service name (`http://ncXX`).
- One post-installation hook, `docker/hooks/post-installation/10-setup.sh`, is applied identically to all three. It sets English language and locale, creates the test accounts (D2, D9), sets an empty skeleton directory and applies D1. The running instances were installed under R2, before D9 existed; catch-up task C1 rebuilds them from the updated hook (§12).
- `scripts/seed-fixtures.mjs` uploads the same small tree from `fixtures/` through WebDAV. The root file list stays as confirmed in Phase 1 (`Projects`, `Reports`, `readme.txt`, `todo.txt`).
- **Destructive cases** (FM-06, FM-08) use a dedicated folder, `Projects/focus-fixtures/`, with at least 4 files plus a subfolder containing exactly 1 file. The seed script resets that folder before every run and empties the test user's trash. Catch-up task C2 adds this: the R2 seed script only uploads files and checks the root listing.
- Playwright runs in the official `mcr.microsoft.com/playwright:v1.65.1` Linux image on the same Docker network, not on the macOS host. Timings come from an arm64 Docker VM on macOS; report this with any timing result.

### Browser context

Use the same settings everywhere:

- Viewport 1440×900, which must keep NcAppSettingsDialog navigation visible; verify this in Phase 2.
- `deviceScaleFactor` 1, locale `en-US`, timezone UTC, light colour scheme, headless.
- `reducedMotion` is a matrix axis (`no-preference` and `reduce`) for FM-01 and FM-02 only. Phase 0 found no reduced-motion rules in NcModal or the server CSS, so the results should be identical. Any difference is a finding.
- Log in once per account and instance through the UI and reuse `storageState`.

### Recorded versions

Write these to `results/environment.json`:

- Nextcloud (`occ status`) and Docker image digests.
- `@nextcloud/vue`, `vue` and `focus-trap` from the lockfiles at each tag and from the shipped bundles.
- The Vue version of every dialog the harness encounters, detected at runtime.
- Playwright and browser versions (`browser.version()`).
- Docker, host OS and the harness version (D3).

## 6. Harness requirements

- **Input.** Test steps use only `page.keyboard` and `page.mouse`. These send trusted events (`isTrusted: true`) through CDP or Juggler, not OS-level input; the report must say so. Never use `element.focus()`, locator `click()` or `dispatchEvent` in a test step. Setup steps such as logging in may use locator fills.
- **Reaching controls.** `tabTo(name, { reverse, max })` presses Tab (or Shift+Tab) until the active element's accessible name matches, up to `max` presses. If it fails, the case is BLOCKED. Never hard-code Tab counts. If Tab does nothing anywhere on a page, check vue#8723 before suspecting the harness.
- **Focus tracer.** `tests/support/tracer.ts` is injected with `addInitScript`. It only reads: it never calls `preventDefault`, `focus` or `blur`. It timestamps everything with `performance.now()`:
  - `focusin` and `focusout` (capture phase, on `document`), window `blur`, and `keydown` (key, code, modifiers, `isTrusted`);
  - `scroll` on **both** `.dialog__content` and `.app-settings__content > div` (the H4 test needs both);
  - the lifecycle of every dialog (any `[role="dialog"]` or `[role="alertdialog"]`, `.modal-mask`, and the file picker), through a `MutationObserver`: node added or removed, Vue transition classes added or removed, and the dialog's Vue version;
  - the length of `window._nc_focus_trap` at every checkpoint (read only);
  - `document.activeElement` on every animation frame, from the opening key until 1 s after the dialog is stable or removed;
  - page errors and console errors. Errors raised by the focus-trap code are a lead for H5.
- **Passive detectors.** These run in every case and the summary flags them:
  - focus moves to `body` or nowhere;
  - a focus change more than 500 ms after the last user input (H12);
  - focus lands outside every open modal dialog;
  - the element that had focus is removed from the page (H6, H7).
- **Element descriptors.** Each descriptor records tag, id, role and accessible name. The name is approximated in the page and confirmed with `locator.ariaSnapshot()` at checkpoints. It also records `aria-modal`, `aria-hidden` or `inert` on ancestors, `tabindex`, `aria-activedescendant`, whether the element is inside a dialog, and a short CSS path.
- **Navigation state.** At checkpoints, record each settings navigation link's `aria-current` and its visual "current" class (D7).
- **Stable dialog.** The dialog is present, no Vue transition classes remain on the modal wrapper, and 50 ms have passed. The first `focusin` inside the dialog is recorded as the observed trap activation time.
- **Timing.** Node schedules the delays, but the analysis uses the in-page time between the opening keydown and the next keydown. Bin results by measured delay, not intended delay.
- **Output.**
  - One JSONL file per run at `results/raw/<version>/<browser>/<motion>/<case>/<condition>/<run>.jsonl`.
  - Checkpoint screenshots are saved for every run but viewed only for non-PASS cells.
  - Playwright traces use `retain-on-failure`.
  - `scripts/summarize.mjs` writes `results/summary.json` and `results/matrix.md`, including the passive-detector flags. Analysis reads these summaries, not raw traces.
- **Repeats.** Every cell runs 3 times. Any non-PASS cell runs 10 more times before it is classified. Passing control cells stay in the matrix.

## 7. Test cases

The expectation source is shown in brackets. Each case states its prediction and where the prediction comes from.

### 7.1 Files settings: control runs (FM-01 to FM-04)

Phase 3 runs these in full on 35.0.3 with Chromium, to check the Phase 0 predictions. Phase 4 runs a reduced set of control runs on every version and browser (§8). Do not add more permutations unless a prediction fails. Evidence for each prediction is in [notes/00-desk-check.md](notes/00-desk-check.md).

#### FM-01: Basic modal focus lifecycle

Runs under both motion preferences.

1. Open `/apps/files` and wait for the file list. Run `tabTo('Files settings')`.
2. Press Enter and wait for the dialog to be stable. Record initial focus. Check that it is inside the dialog [APG] and note which element has it [UX].
3. Press Tab up to 40 times. Every target is inside the dialog and the sequence wraps [APG]. Repeat with Shift+Tab [APG].
4. Press Escape. The dialog closes [APG] and focus is on the invoking element [APG].
5. Reopen the dialog, run `tabTo(/close/i, { reverse: true })` and press Enter. Focus is on the invoking element [APG].

*Prediction:* PASS. Initial focus lands on the first navigation link, "General". The last element in the Tab order is the close button.

#### FM-02: Opening and closing race (H1, H2)

Runs under both motion preferences. Set up as in FM-01 step 1.

- **Opening race.** Press Enter, then after d ∈ {0, 50, 250, 500} ms press Tab, Shift+Tab or Escape, each in separate runs.
  - After Tab or Shift+Tab: wait for stable, press Escape and check the return target [APG]. Check that focus did not reach background controls while the dialog was displayed [APG, timing-qualified]. Classify d = 0 by the rule in §4.
  - After Escape: check whether the dialog closes. If it does not, check whether a second Escape after stable closes it, and check the return target [APG].
- **Control.** No input until the dialog is stable, then Escape [APG].
- **Closing race (H2).** From a stable dialog, press Escape. Then press Enter after d ∈ {0, 50, 200, 300, 350} ms, or Tab after d ∈ {0, 50, 200} ms, each in separate runs. Record whether a background control activates while the dialog is still visible [UX], the final focus, and whether a reopened dialog restores focus correctly [APG].
- **Rapid cycles.** Open and close the dialog 3 times in quick succession.

*Prediction:* the opening race PASSes at every delay. In the closing race, focus returns to the invoker while the dialog is still fading [UX], and Enter within about 300 ms of Escape is swallowed [UX, timing-dependent].

#### FM-03: Keyboard shortcut invocation (H3)

1. Move focus with `tabTo` onto a non-input element in the file list, such as a row's name link. Never start on a checkbox or other input: the shortcut is ignored there.
2. Press `?` in two ways, in separate runs: `press('?')` and `press('Shift+Slash')`. If neither opens the dialog, the case is BLOCKED with the reason.
3. Record initial focus, the content scroll position, and `scrollTop` of `.dialog__wrapper` and `.modal-container__content`. Check whether "Keyboard shortcuts" is in view. Try to reach that section with Tab; if Tab cannot, check whether its navigation link plus Enter can.
4. Press Escape. Focus returns to the element that had focus before `?` [APG].

Classify `aria-current` with the rule in §4.

*Prediction:* both key variants open the dialog, with Keyboard shortcuts in view and focus and `aria-current` on "General". Escape PASSes.

#### FM-04: Focus loss when scrolling (H4)

Open Files settings and reach a navigation link with Tab.

- **A. Keyboard activation.** Press Enter on a lower navigation link. Sample focus from 0 to 1000 ms, then press Tab once. Check that focus is not lost to `body` [WCAG 2.4.3] and stays inside the dialog [APG].
- **B. Keyboard scroll.** With a navigation link focused, press PageDown and ArrowDown. Record which container scrolls and whether focus changes.
- **C. Pointer scroll.** Focus a navigation link with the keyboard, then use `mouse.wheel` over the content area. Record any blur, then the Tab and Shift+Tab targets.

After each variant, press Escape and check the return target [APG].

*Prediction:* no blur in any variant. The prediction is falsified if the tracer sees `scroll` events on the inner `div`.

### 7.2 Discovery (FM-05 to FM-11)

Run each case on 35.0.3 with Chromium first. Promote anything suspected to all versions where the workflow exists, and to both browsers. The source facts behind each prediction are in [possible-directions.md](possible-directions.md), "Second review". Where those facts came only from this plan revision and not from a full desk check, the prediction is marked *from source, unverified*.

#### FM-05: Source-guided inventory and desk check for discovery

Budget: at most 25 tool calls. FM-05 runs in Phase 2b, together with catch-up task C5 (§8).

1. Search the v35.0.3 source for:
   - `confirmPassword`, `DialogBuilder`, `getFilePickerBuilder`, `spawnDialog`;
   - `createFocusTrap`, `setReturnFocus`, `.focus()`, `.blur()`, `autofocus`;
   - `aria-activedescendant`, `afterEnter`, `beforeLeave`.
2. Trace each hit to a workflow that `focus` (or `focus-admin`, for FM-07) can reach through the normal UI. Reject hits that cannot be reached, or whose defect is already fixed in the tested version, and record why.
3. For each surface tested in FM-06 to FM-11, record:
   - its build (legacy or root);
   - its Vue version, detected at runtime;
   - its component (NcModal, NcDialog, `@nextcloud/dialogs`, file picker, own trap);
   - the Nextcloud versions where it exists.

Write `notes/05-inventory.md`. FM-05 replaces the earlier "dialogs reachable from Files" inventory.

#### FM-06: File deletion, confirmation and completion (P0: H6, H9, H1-v9)

Run as user `focus` on all three versions. Confirmation is shown by default (`show_dialog_deletion` is not `false`). Files is a Vue 2 app, and it opens a Vue 3 `@nextcloud/dialogs` dialog through `OC.dialogs.confirmDestructive`.

- **Invocation:**
  - (a) row actions menu → Delete;
  - (b) the Delete key with the row focused. Check which element in the row must have focus; inputs, including checkboxes, may be ignored.
- **Outcomes:** Cancel button, Escape, and confirm.
- **Positions:** the first, middle and last file in `Projects/focus-fixtures/`, and the only file in its single-file subfolder.
- **Expectations:**
  - On cancel or Escape, focus returns to the invoker [APG]. When the dialog was opened from the menu, the menu item no longer exists, so focus goes to the row's actions button (§4).
  - On confirm, the invoking row no longer exists. Classify the destination with the removed-invoker rule in §4.
- **Timing sweep (H1-v9).** Invocation (b) only, on the middle file, outcome Cancel. Run d ∈ {0, 50, 100, 150, 200, 250, 500} ms × {Tab, Shift+Tab, Escape}, plus a control.
- **Optional variant [UX].** If Files settings offers a user setting to turn off the deletion warning, turn it off through the UI, then delete with the Delete key. There is no dialog, so the APG rule does not apply; record where focus goes.

*Prediction (from source, unverified):* the confirmation dialog activates its trap only after its opening animation, so the timing sweep may show the H1-v9 failure. Where focus goes after confirm is open. Watch for row replacement in the file list (H7).

#### FM-07: Account editing with password confirmation (P0: H5, H9)

Run as `focus-admin` (D9) on 34 and 35. `EditUserDialog.vue` does not exist on 33.0.11; FM-05 looks for the equivalent workflow there, and if none exists, 33 is BLOCKED for this case. Get the password prompt as described in D10.

Steps: Settings → Accounts → a row's edit action → change a field such as the display name → Save. The password prompt (Vue 3) then opens over the edit dialog (Vue 2). Cases:

1. Escape at d ∈ {0, 100, 250} ms after the prompt starts opening.
2. Escape after both dialogs are stable. Only the prompt closes [APG]. Record where focus goes: Save in the edit dialog is expected [APG].
3. The prompt's Cancel button.
4. A wrong password, then Cancel or Escape.
5. The correct password. The edit dialog closes after saving, and focus goes to the invoking edit action, or to its menu trigger if the action was a menu item [APG, §4].
6. Tab and Shift+Tab inside the prompt stay inside it [APG].

Record the length of `window._nc_focus_trap` and any console errors at each step.

*Prediction (from source, unverified):*

- While saving, the edit form becomes `inert`, but Save is outside the form and only `aria-disabled`, so it stays a valid place to return focus.
- The edit dialog cannot be closed while saving (`noClose`). Escape during the prompt's opening animation may therefore do nothing in either dialog [UX].
- After the prompt is stable, Escape should close only the prompt.

#### FM-08: Move or copy (P1: H6, H9, H12)

Run as `focus`. Row actions menu → "Move or copy" opens the Vue 3 file picker, which loads folders asynchronously.

- Record initial focus before and after the folder list loads. A focus change caused by loading counts under the delayed-focus rule in §4.
- Check Tab and Shift+Tab containment, Escape and Cancel. The return target is the row's actions button (§4).
- **Copy:** the row stays, so focus returns to the actions button.
- **Move to another folder:** the row disappears from the current folder, so use the removed-invoker rule in §4.

#### FM-09: User status dialog (P1: H1-v9, H5)

Run as `focus`. User status is a Vue 3 app, using `@nextcloud/vue` 9 NcModal, opened from two places:

- **Dashboard status button.** The return target is left to `focus-trap`. That is enough while the button still exists after closing.
- **User menu → status entry.** A Vue 3 app mounted inside the Vue 2 header menu. The return target is set explicitly to the user-menu toggle, because the menu item disappears when the menu closes. This is the fix for server#43270.

Tests:

- The H1-v9 timing sweep from the Dashboard button: d ∈ {0, 50, 100, 150, 200, 250, 500} ms × {Tab, Shift+Tab, Escape}, plus a control.
- Return focus after Escape, after Cancel, and after saving a new status. Check whether the Dashboard button is re-rendered, which would make it a removed or replaced target (H7).
- From the user menu: whether the header menu's trap is still on `window._nc_focus_trap` when the dialog opens. If it is, that is a naturally reachable mixed stack (H5, D8).

A failure here is classified against server#43270 first: DUPLICATE, REGRESSION or NOVEL.

#### FM-10: Unified search and custom date range (P2: H9, H10)

Run as `focus`. According to the build entries, unified search is in the legacy (Vue 2) build. It keeps its own focus trap and Escape handler, and opens a separate NcModal for a custom date range. These are two traps from the same library version.

Check:

- Escape in the date-range dialog closes only that dialog [APG];
- focus returns to the filter control that opened it [APG];
- a second Escape then closes search;
- results navigation, recording `aria-activedescendant` under the §4 rule.

#### FM-11: Quick probes

Run a single probe of each: open, cycle with Tab and Shift+Tab, press Escape, check the return target. Promote at most 2 suspected failures.

1. New menu → New folder dialog (regression check for server#43659)
2. File row actions menu → Rename, then Escape
3. File row actions menu open and close
4. Details sidebar open and close
5. App menu or navigation overflow menu

#### Deferred

Test these only if the Phase 6 budget remains; otherwise list them in the report as not tested:

- personal security → creating an app password;
- the sharing sidebar's menus and dialogs (35 uses the `@nextcloud/sharing` beta);
- H8, a focused control that becomes disabled;
- H11, lost navigation context after in-app navigation or going back.

## 8. Phases

Each phase ends by updating `STATE.md`: phase status, decisions taken, open questions and the next action. Every new session starts by reading `plan.md`, `possible-directions.md` and `STATE.md`. Suggested sessions: phase 2; phase 2b; phases 3–4; phase 5; phase 6; phase 7; phase 8.

Record anything relevant to deliverable 7 in [notes/recommendation-inputs.md](notes/recommendation-inputs.md) as soon as it appears.

### Keeping completed phases in sync with plan revisions

The plan changes as results come in. Completed phases are never edited or quietly reinterpreted. Instead:

1. **Every revision gets an ID and an entry in §12.** The entry lists what changed and, for each completed phase, either *no impact* or the catch-up tasks it creates. Status and progress updates are not revisions.
2. **A catch-up task** (C1, C2, …) names:
   - the work that brings a completed phase's output up to the current revision;
   - the phase that owns that work;
   - how to check that it is done.

   Catch-up tasks run at the start of their owning phase, before its own work.
3. **`STATE.md` records** the plan revision each phase ran under, and the status of every catch-up task.
4. **At the start of every session,** compare the plan revision with the latest one recorded in `STATE.md`. If the plan is newer, read §12 first and do the catch-up tasks the current phase owns.
5. **Notes from completed phases stay as written.** If they use older phase or case numbers, read them with the mapping below.

**Mapping from the numbering in R1 and R2 to R3:**

| R1 and R2 | R3 |
|---|---|
| Phase 5 (confirm, root cause, duplicates) | Phase 7 |
| Phase 6 (FM-05 discovery) | Phases 5 and 6 |
| Phase 7 (report) | Phase 8 |
| FM-05 Priority A (Vue 3 timing sweep) | The timing sweeps in FM-06 and FM-09 |
| FM-05 Priority B (mixed stacks) | FM-07 and FM-09 |
| FM-05 Priority C (quick probes) | FM-11, and parts of FM-08 to FM-10 |

### Phase 0: Check sources first (done)

Done on 2026-11-30 using 31 of 35 tool calls. Output: [notes/00-desk-check.md](notes/00-desk-check.md).

### Phase 1: Environment (done)

Done on 2026-11-30 under plan R2, using 28 of 35 tool calls. The gate passed. Output: [notes/01-environment.md](notes/01-environment.md). Its environment does not yet include the R3 additions; catch-up tasks C1 to C4 bring it up to date.

### Phase 2: Catch-up, harness and FM-01 baseline (35.0.3, Chromium)

Do the catch-up tasks first (§12):

- **C1. Rebuild the environment from the updated hook.** Add `focus-admin` (D9) to the post-installation hook. The hook runs only once, at installation, so do not add the account by hand: the running instances must match the deployment files (deliverable 1). Instead:
  1. Remove the volumes and reinstall (`docker compose -f docker/compose.yml down -v`, then `npm run up`).
  2. Re-run the seed, the Phase 1 exit check and the gate.

  The images are pinned by digest, so the reinstall should reproduce the Phase 1 results. Record any difference.
- **C2. Destructive fixtures.** Extend the seed script with `Projects/focus-fixtures/` (§5), and add a reset mode that deletes and re-uploads that folder and empties the test user's trash. Extend the exit check to verify the folder's contents. The root listing stays unchanged.
- **C3. Admin access.** Extend the gate so that `focus-admin`:
  - logs in on all three versions;
  - reaches Settings → Accounts;
  - gets its own `storageState`.

  Record whether the edit-account dialog exists; it is expected on 34 and 35 only.
- **C4. Harness version (D3).**
  1. Add `docker/local-test.env` to `.gitignore` and commit `docker/local-test.env.example` with placeholder values.
  2. Make the first local commit.
  3. Write the commit hash and the content hash of `docker/`, `fixtures/`, `scripts/` and `tests/` to `results/environment.json`.

Then build the tracer, including the passive detectors (§6), plus the keyboard helpers, dialog helpers, recorder, summarizer and FM-01.

Exit: C1 to C4 are done and recorded in `STATE.md`. FM-01 has run 3 times, and its summary, including the detector flags, can be read without opening raw traces.

### Phase 2b: Desk check for discovery (FM-05 and C5)

Added in R4. The new hypotheses get their predictions before any more effort goes into Files settings, so the spike owner can see early whether discovery has promising cases.

Run FM-05 (§7.2), together with catch-up task C5:

- **C5. Predictions for the discovery cases.** Phase 0 made predictions only for H1 to H5 in Files settings. Give every case FM-06 to FM-11 a prediction to the same standard:
  - cited source lines at the release tag;
  - the library version that actually ships;
  - a condition that would falsify the prediction.

  The predictions marked *from source, unverified* in §7.2 are the starting point.
- **Vue 3 detection.** Settle the Phase 2 risk that the tracer may not detect Vue 3 dialogs. Open one real Vue 3 dialog through the normal UI, for example the deletion confirmation followed by Cancel. Check what the tracer reports, then either fix the detection or fall back to the bundle licences and the component chain.
- **No discovery case runs yet.** Use the browser only to open and identify dialogs.

Write everything in `notes/02b-inventory.md`.

Exit:

- every case FM-06 to FM-11 has a falsifiable prediction, or is BLOCKED with the reason;
- Vue 3 detection is settled;
- **the spike owner has reviewed the predictions before Phase 3 starts.** If no case looks promising, the owner may stop the spike or change the plan.

### Phase 3: Check the Files settings predictions (35.0.3, Chromium)

Run FM-04, FM-02 (22 cells × 2 motion preferences) and FM-03. Compare every result with its Phase 0 prediction and record whether it held. Record H5 evidence in `notes/h5-interactions.md`.

Exit: every prediction is marked held or not held. Every suspected failure has been re-run 10 times.

### Phase 4: Control runs across versions and browsers

Freeze the harness (D3). Run the reduced set on 33, 34 and 35, in Chromium and Firefox:

- FM-01 under both motion preferences;
- FM-02 control, Tab at d = 0, Escape at d = 0, and Enter after Escape at d = 0 and at d = 350 ms;
- FM-03 with `Shift+Slash`;
- FM-04 A and C.

That is 10 cells per version and browser, 60 in total.

**Gate.** If Phase 3 or 4 produces a FAIL, or a prediction does not hold, record it for Phase 7. Either way, work on Files settings ends here.

Exit: `results/matrix.md` has every Files settings cell classified.

### Phase 5: Discovery A (FM-06, FM-07)

FM-05 and C5 were done in Phase 2b. Start from the predictions in `notes/02b-inventory.md`.

Run FM-06 and FM-07 on 35.0.3 with Chromium. Promote anything suspected to all relevant versions and both browsers. Re-run every suspected failure 10 times.

### Phase 6: Discovery B (FM-08 to FM-11, deferred items if budget remains)

Same procedure as Phase 5.

### Phase 7: Confirm, find root causes, check for duplicates

For every FAIL or FLAKY result from any phase:

- The 10 re-runs are complete.
- It is re-confirmed in stock Chrome (D4).
- It has a source-level root cause with permalinks at the release tags, against the library version that actually ships (§5).
- It has a duplicate search.

**Duplicate search.** Use `gh search issues` and `gh search prs` in both repositories, open and closed, with limited `--json` fields. Also check [server#58380](https://github.com/nextcloud/server/issues/58380) (Accessibility initiative 2026, closed) and the issues linked from it. Search by symptom, component and suspected root cause, for example:

- `focus trap`, `return focus`, `restore focus`, `focus lost`, `blur`, `activeElement`
- `NcModal focus`, `NcDialog focus`, `NcAppSettingsDialog`, `afterEnter`, `trap stack`, `_nc_focus_trap`, `nested modal`, `Escape closes wrong modal`
- `delete focus`, `focus after delete`, `confirmDestructive`, `DialogBuilder`, `file picker focus`
- `password confirmation focus`, `confirmPassword`, `edit account dialog`
- `user status focus`, `unified search focus`, `date range`
- `Files settings`, `keyboard shortcuts`

Record every query run and every hit examined in `report/duplicates.md`, including empty results.

### Phase 8: Report

Only now, read journey-mesh PR #33 and the UJG Operability module (skill `ujg-ed-operability-modeling`). Then turn `notes/recommendation-inputs.md` into recommendations and produce the deliverables in §9.

## 9. Deliverables

```
report/
  README.md            Outcome (states explicitly if no novel defect was found), method, caveats, deviations,
                       each prediction with whether it held, and the deferred items not tested
  matrix.md            Results by case × version × browser × motion
  evidence/<ID>/       steps.md, expected-vs-actual.md, trace.jsonl, screenshots/, playwright-trace.zip
  root-cause.md        Root cause per defect, with source permalinks
  duplicates.md        Queries, hits, links, duplicate status
  recommendations.md   Short list of missing UJG and Journey Mesh capabilities
docker/  fixtures/  scripts/  tests/  results/
                       Reproducible deployment and standalone Playwright tests
```

Each evidence bundle states:

- Nextcloud version, browser, motion preference, test account and condition;
- the Vue and `@nextcloud/vue` version of each dialog involved;
- measured timing and reproducibility (n/10);
- expected behaviour with its source tag (APG, WCAG or UX);
- actual behaviour and the impact on users.

## 10. Context and budget rules

- Read summaries, not raw JSONL. View screenshots only for non-PASS cells.
- Grep large source files and read only the relevant line ranges.
- Run `gh` with `--json` and limited fields. Open full threads only for likely duplicates.
- Tool-call budget per phase, rebalanced towards discovery after Phase 1:

  | Phase | 0 | 1 | 2 | 2b | 3 | 4 | 5 | 6 | 7 | 8 | Total |
  |---|---|---|---|---|---|---|---|---|---|---|---|
  | Tool calls | 31 (done) | 28 (done) | ~40 (done) | 25 | 30 | 10 | 35 | 40 | 35 | 25 | ~300 |

  Phase 2 included the catch-up tasks C1 to C4. Phase 2b's 25 calls moved from Phase 5.

- If a phase exceeds its budget by 50%, stop, update `STATE.md` and report to the spike owner before continuing.

## 11. References

- WAI-ARIA APG modal dialog pattern: https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/#keyboardinteraction
- Build entries for the legacy (Vue 2) apps: https://github.com/nextcloud/server/blob/v35.0.3/build/frontend-legacy/webpack.modules.cjs

Files settings chain (Vue 2):

- https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/views/FilesNavigation.vue
- https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/views/FilesAppSettings.vue (identical on all three tags)
- NcModal, trap activation at mount: https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcModal/NcModal.vue#L765-L771 and https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcModal/NcModal.vue#L948-L972
- NcAppSettingsDialog, scroll-driven blur: https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcAppSettingsDialog/NcAppSettingsDialog.vue#L103-L108

Discovery targets (v35.0.3):

- Deletion: https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/actions/deleteUtils.ts#L136-L170 and https://github.com/nextcloud/server/blob/v35.0.3/core/src/OC/dialogs.js#L96-L128
- Account editing: https://github.com/nextcloud/server/blob/v35.0.3/apps/settings/src/components/Users/EditUserDialog.vue (absent on 33.0.11)
- User status: https://github.com/nextcloud/server/blob/v35.0.3/apps/user_status/src/components/SetStatusModal.vue#L185-L196 and https://github.com/nextcloud/server/blob/v35.0.3/apps/user_status/src/menu.js
- Unified search: https://github.com/nextcloud/server/blob/v35.0.3/core/src/components/UnifiedSearch/UnifiedSearchModal.vue and https://github.com/nextcloud/server/blob/v35.0.3/core/src/components/UnifiedSearch/CustomDateRangeModal.vue
- NcModal v9, trap activation after the animation: https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L392-L437

Other:

- https://github.com/openuji/journey-mesh/pull/33
- Existing reports: Server #43270 and #43659; Server #58380 (Accessibility initiative 2026); Vue #8723 (open), #7946 and #3088; Vue PR #9067 (merged, unreleased) and PR #9101 (in 9.14.0; backported to 8.42.0 as #9108).

## 12. Revision log

The rules for applying revisions to completed phases are in §8, "Keeping completed phases in sync with plan revisions".

| Rev | Date | Trigger | Main changes | Impact on completed phases |
|---|---|---|---|---|
| R1 | 2026-11-30 | First plan review | Phases, harness rules, classifications, budgets | None; no phase had run. |
| R2 | 2026-11-30 | Phase 0 desk check | Files library versions corrected to 8.42.0; FM-02 reduced; FM-05 sorted by Vue version; D6 to D8; first pre-registered classifications | Phase 0 ran under R1, and its own findings caused R2, so no catch-up is needed. |
| R3 | 2026-11-30 | Phase 1 results and a second hypothesis review | Files settings reduced to control runs; discovery FM-05 to FM-11; H6 to H12; D9, D10; passive detectors; phases renumbered | **Phase 0:** the new discovery cases have no desk-check predictions → **C5** (Phase 5). **Phase 1:** the environment lacks `focus-admin`, the destructive fixtures, the admin gate and a harness version → **C1 to C4** (Phase 2). |
| R4 | 2026-11-30 | Phase 2 done; spike owner asked to see the new predictions early | FM-05 and C5 move from Phase 5 to a new Phase 2b, before Phase 3, ending with a review by the spike owner. Phase 2b also settles Vue 3 runtime detection. 25 calls move from Phase 5 to Phase 2b. | None. Phases 0 to 2 are unaffected; only the owner of C5 changes. |

### Catch-up tasks

| ID | From | Brings up to date | Owner | Done when |
|---|---|---|---|---|
| C1 | R3 | Phase 1 environment: `focus-admin` in the hook, applied by a clean reinstall | Phase 2 | Reinstall done; Phase 1 exit check and gate pass again |
| C2 | R3 | Phase 1 seed: destructive fixtures with a reset mode | Phase 2 | The exit check verifies `Projects/focus-fixtures/` |
| C3 | R3 | Phase 1 gate: admin login and the Accounts page | Phase 2 | `focus-admin` passes on all three versions and has its own `storageState` |
| C4 | R3 | Phase 1 `environment.json`: harness version (D3) | Phase 2 | It records a commit hash and a content hash; `docker/local-test.env` is not in git |
| C5 | R3 | Phase 0 predictions for the discovery cases | Phase 2b (FM-05), moved from Phase 5 in R4 | Every FM-06 to FM-11 case has a falsifiable prediction, or is BLOCKED |
