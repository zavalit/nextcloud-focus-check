# R6: Prove a UJG model finds A, L1, L2 and B without being told about them

A separate spike after R5, started 2026-12-02 · Progress: [STATE2.md](STATE2.md) · R5 (complete): [plan.md](plan.md), [STATE.md](STATE.md).

## Context

**Project.** This plan runs in `/Users/zavalit/Projects/openuji/journey-mesh-vendors/nextcloud-focus-check`, a spike harness for keyboard focus in vanilla Nextcloud 33, 34 and 35. The R5 spike is complete ([STATE.md](STATE.md), [report/README.md](report/README.md)). It found three bugs, each failing 10/10 on all versions and browsers:
- **A:** after the "Move or copy" picker closes, focus is on `body`. Evidence: `report/evidence/A/`.
- **L1:** once a file row is "active", Enter on a row's Actions button or a menu item runs the active row's default action. Evidence: `report/evidence/L1/`.
- **L2:** Escape does not close the picker while focus is in its filter field, which is its initial focus. Evidence: `report/evidence/L2/`.
- **B (new):** Enter on a breadcrumb opens the active file. The owner saw this by hand. The crumb is `<a href role="button">` in `@nextcloud/vue` 8.42.0, so Space should do nothing either (predicted from source).

**Goal.** Show that the same bugs fall out of an ordinary UJG model of these screens: Graph topology plus its Surface, Observability and Operability bindings, none of which mentions a bug. A generic tool walks the real app from that model.

**What R6 can claim** (added 2026-12-02, before any walk): a generic tool, driven by a model that names no bug, reproduces the known bugs. R6 does not measure how many unknown bugs the approach would find: the modeler knew the bugs and modeled only the screens behind them. The should-pass checks are its test for false alarms.

**Owner decisions (do not reopen):**
1. **UJG stays platform-agnostic.** The spec provides Graph topology, Surface, Observability (the link to the running app) and modality IRIs such as `ujgobservability:keyboard`. Everything keyboard-specific is **tooling**, never spec: keys, gestures per role, the checks.
2. **Observability and Operability will be rewritten.** Use them as they are in ED. Log every gap or friction as a tweak; tweak them if something is still valuable. Do not invent replacement layers.
3. **The proof walks the real app** (nc35, Chromium, the fixtures). It is not a static check.
4. **Model only the screens behind the findings.** Use nested YAML-LD, composable, split into files joined by UJG `imports`.
5. **B is a low-priority lead.** R6 covers it; no separate harness run.
6. **K3 is UJG's own check** (added 2026-12-02, after step 4): an InvokingTransition's exit "resumes the source State", so the user must be at that State again (focus in it). No new postcondition is needed. The owner added the check to ED Operability as runner rule 8 (spec-ujg `07813cd`); T1 is closed.
7. **Dismissing a dialog** (added 2026-12-02; spec-ujg `0b493a3`): a dismiss is its own local Transition from the dialog's State into an exit (ED Graph, JourneyExit). The model has `#dismiss` (picker → closed) and `#dismiss-settings` (settings → closed), each with one ShortcutStep on the dialog carrying the Escape hint. `defaultExit` was tried and withdrawn the same day. T2 is closed. Five prediction rows were relabeled from "#close by dismiss" to `#dismiss`; their keys, stops and expected behavior are unchanged.
8. **Per-key verdicts are UJG's** (added 2026-12-02; spec-ujg `0b493a3`): every activation gesture performs an ActivationStep, a runner that checks several gestures performs the step once with each, and each materialization is its own claim. T5 is closed. A transition has at most one primary `TransitionMaterialization`; alternatives are `FallbackTransitionMaterialization`s, and this model needs none.
9. **Being at a member means focus** (added 2026-12-02, before any walk): with a keyboard "the user is at the object that has focus" (ED Operability), so `#row-neighbors` ("Go to file below/above") is taken only when focus moves into the neighboring row. Files instead moves a hidden active row and leaves focus where it was. That split is a finding (lead C), not something UJG must model: the model has no "current" event and no CSS locator, and the active row's class is only a safety guard in the app config. Walking a materialization after another one is a path of two transitions; which paths to walk is test coverage.

**Standing project rules** (from STATE.md):
- Each R6 session reads this file, then [STATE2.md](STATE2.md).
- The owner makes all commits.
- Nothing is posted upstream.
- Predictions are written into this file before any run that counts.
- Do not change `docker/`, `fixtures/`, `scripts/` or `tests/`: they make up the harness content hash `a818a7f1cb44`. New code goes in `ujg/` and `walker/`, like `screencast/`.
- **Honesty rule for R6:** the model and the adapter cite only the Files UI and its help, APG, and accessibility snapshots of the running app. They do not cite the R5 root-cause notes.

## Environment and commands

- **Instances:** `npm run up`. nc35 is at `http://localhost:8035` on the host and `http://nc35` inside the `playwright` container, which mounts only this repository at `/work`. Credentials are in `docker/local-test.env` (git-ignored; account `FOCUS_USER`).
- **Fixtures:** `Projects/focus-fixtures/` contains `single/` (a folder, listed first) and `alpha.txt` to `echo.txt`.
  - Exit check only: `node scripts/seed-fixtures.mjs --check 35=http://localhost:8035`.
  - The walker calls `resetDestructive` and `exitCheck`, which `scripts/seed-fixtures.mjs` exports.
- **Start URL of the folder page:** `/apps/files/files?dir=/Projects/focus-fixtures`. `openFiles(page, rec, path)` is in `tests/support/harness.ts`.
- **UJG validator:** spec-ujg is at `/Users/zavalit/Projects/openuji/specs/spec-ujg`. Set up SHACL once: `pnpm --filter @openuji/web conformance:setup`, run in spec-ujg. It creates `apps/web/scripts/conformance/.venv/`, which is git-ignored and does not exist yet.
  - API: `validateDocument(text, { source: fileURL, format: 'yamlld' })` and `parseYaml` from `apps/web/scripts/conformance/processor.js`.
  - Relative `imports` are resolved through `file:` URLs.
- **Split between host and container.** `validate.mjs` and `derive.mjs` run on the host, because they need spec-ujg. The walk runs in the container and reads only `walker/checks.json`, which must therefore hold fully resolved checks.
- **Skills for modeling:** `ujg-ed-modeling` (Core, Graph and Surface), `ujg-ed-graph-modeling`, `ujg-ed-observability-modeling`, `ujg-ed-operability-modeling` and `ujg-ed-l10n-modeling`.

## Layer 1: UJG model (`ujg/`)

- **Shared conventions:**
  - Every document declares `@base: https://example.com/nc-files/`, so a fragment such as `"#row"` is the same IRI in every file.
  - Imports are relative file paths.
  - Every document lists only the ED contexts it uses.
- **Every Journey** has at least one entry, and the entry names its `state`.

### Graph (version-free)

| File | Contents |
|---|---|
| `files.yamlld` | Root `UJGDocument`; imports all other documents. Journey `#files`: its entry's `state` is CompositeState `#folder-page`, whose `subjourneys` are breadcrumbs, file list and navigation. They are co-present and independent. |
| `graph/breadcrumbs.yamlld` | State `#crumb`. StateCollection `#crumbs` with AdjacentTransition `#crumb-neighbors`. `#crumb` lists OutgoingTransition `#go-to-folder` (Command "Go to folder") with **`toEntry`** to `#files`' entry: every crumb enters the same entry, and only the folder shown differs. |
| `graph/file-list.yamlld` | State `#row`. StateCollection `#rows` with AdjacentTransition `#row-neighbors`. `#row` lists two entry transitions. **`#open-item`** is an OutgoingTransition with an **EntrySelector**, because folders enter `#files` while files open a viewer; `candidateJourneys` is `#files`, and the viewer is out of scope. **`#move-or-copy`** is an InvokingTransition into the picker. The Actions menu is not a State; it is the path in Operability. |
| `graph/move-or-copy.yamlld` | Picker journey: State `#picker`. Transitions `#close`, `#copy` and `#move`, each with a Command, go to the exits closed, copied and moved. Transition `#dismiss`, without a Command, also goes to closed (decision 7). |
| `graph/navigation.yamlld` | The navigation journey (a child of `#folder-page`) has State `#nav`, which lists InvokingTransition `#open-settings`. The settings journey has State `#settings` and Transition `#close-settings`, which goes to an exit; Transition `#dismiss-settings` goes to the same exit (decision 7). |

### Surface (`surface/nc35.yamlld`)

One `Surface` for each State, CompositeState and Command above, through `graphNode`. No SurfaceInstances are authored; they are runtime occurrences.

### Observability (`observability/nc35.yamlld`, plus `observability/messages.en.yamlld` for L10n)

- **`ObservationEvent`s:**
  - *presence*.
  - *activation*: `requiredInputModalityProfiles` holds one profile with `inputModalities: ujgobservability:keyboard`. This is the spec's hook for checking the keyboard.
  - ~~*current*~~: none (decision 9). The user is at an instance when focus is inside it.
- **`ObservationBinding`s:**
  - *presence* for every State and CompositeState Surface.
  - *activation* for the Command Surfaces that are walked: "Go to folder", "Open", "Move or copy", the picker's "Close", "Files settings" and the settings "Close". "Copy" and "Move" get presence only.
- **`AccessibleLocator`s:**
  - role, `accessibleName` (a MessageMeta) and `contextLocators` (for example, menu item "Move or copy" inside a menu inside a row; button "Actions" inside a row).
  - `SurfaceInstanceResolver`s for rows, crumbs and the current folder.
- ~~`CustomLocator`s~~: none (decision 9). The folder key comes from the page heading; the active row's class is a safety guard in the app config.

### Operability (`operability/nc35-keyboard.yamlld`)

Keyboard materializations. Every entry transition names its `materializationSourceState`.

| Transition | Steps |
|---|---|
| `#move-or-copy` (source `#row`) | MoveStep `nextStop` to "Actions" → ActivationStep → MoveStep `nextItem` to "Move or copy" → ActivationStep |
| `#go-to-folder` (source `#crumb`), `#open-item` (source `#row`), `#open-settings` (source `#nav`) | MoveStep `nextStop` to the control → ActivationStep |
| `#close`, `#close-settings` | MoveStep `nextStop` to "Close" → ActivationStep |
| `#dismiss`, `#dismiss-settings` | A single `ShortcutStep` on the dialog, with the hint `Escape` in `extensions` (APG dialog; decision 7) |
| `#row-neighbors` | `materializationDirection` forward and backward. One `ShortcutStep` each, with the hint ArrowDown or ArrowUp. Source: Files' published help, Settings → Keyboard shortcuts → "Go to file below/above" (`apps/files/src/components/FilesAppSettings/FilesAppSettingsShortcuts.vue` at v35.0.3) |

- `#crumb-neighbors`, `#copy` and `#move` are not materialized. Copy and Move would need the picker's own folder navigation.
- Enter-to-open is not in Files' published help, so it is **not** in the model.

**Model rule:** key names appear only as ShortcutStep `extensions` hints.

## Layer 2: the tool (`walker/`, outside the harness hash)

**Platform adapter** (`web-adapter.json`; app-agnostic; cite the APG section for each line):
- `nextStop`/`previousStop` = Tab/Shift+Tab, bounded move-until-target (`tabTo`).
- `nextItem`/`previousItem` = arrow keys inside the widget (`arrowTo`).
- ActivationStep gestures by accessible role: button and menu item take Enter and Space; link takes Enter.
- ~~An element with an `href` must land on that href when activated.~~ Removed after the smoke run (D13): the destination binding decides; the href is recorded as evidence.
- A ShortcutStep performs its hint.
- The runner never fills in a missing detail (ED).

**Checks** (one fresh page load per check):
- **K1, ED Operability's runner rules:**
  - check each step;
  - check before each ActivationStep that the user is at a matching object;
  - check that the transition was taken, through the destination's ObservationBinding;
  - perform each ActivationStep once per gesture;
  - ~~plus the adapter's href rule~~ (removed, D13).
- **K2, siblings stay put** (Graph's CompositeState independence): a materialization aimed at one child journey must not make a sibling take a transition. K2 is supporting evidence only: it rests on the model's claim that the children are independent, and K1 carries each finding without it.
  - Attribution is through instance keys. Example: the new folder equals the key of a row that was on the page, so `#open-item` was taken.
- **K3, the source State resumes** (ED Operability runner rule 8, spec-ujg `07813cd`; Graph: an invoked journey's exit "resumes the source State"; owner decision 6):
  - After the exit, the user must be at the source State again: focus is inside the instance that its Surface binding locates.
  - After an OutgoingTransition, the same check is a UX observation only.
- **K4, a shortcut works from anywhere** (ShortcutStep: "acts on that object without the user reaching it first"):
  - A materialization that starts with a ShortcutStep must work from every focus stop inside its source State's Surface (the first instance), starting with the initial focus.
  - The sweep is capped at 12 stops.
- **Coverage rule** (added 2026-12-02, before any walk; owner). It names no lead or app, and derive applies it to any model:
  1. **Every materialization once.** A materialization whose source State is on the start page runs fresh. Any other is reached first by a passing fresh path into its source State (for example, `#move-or-copy` before `#close`).
  2. **Every two-step path that stays on the same page.** Take each start-page materialization A whose transition keeps the user on the same instance of the start State: an AdjacentTransition, or a local Transition into a State of the same Journey. Every start-page materialization B then runs again after A. A is performed once from the initial focus, whatever its own result; its result is its own check.
  3. **Every focus stop of a shortcut's source.** A materialization that starts with a ShortcutStep runs from every focus stop inside its source State's Surface (first instance), starting with the initial focus, capped at 12 stops (K4).
- **What the rule yields in this model:**
  - rule 2's A: only `#row-neighbors` forward and backward, because every other start-page transition opens a dialog (`#move-or-copy`, `#open-settings`) or another folder (`#go-to-folder`, `#open-item`);
  - the configurations: fresh, after `#row-neighbors` forward, after `#row-neighbors` backward.
- **Gestures:** vary one ActivationStep at a time, in step order. Earlier steps use a gesture that already passed in the same configuration.
- **Order:** K4 sweeps, then fresh K1, then the other configurations.

**App config** (`apps/nextcloud-35.json`):
- the start URL;
- fixture hooks;
- **safe members:** `single` for rows, and `Projects` for crumbs (D3).
- **guard** (decision 9): Files keeps a hidden active row, marked by the class `files-list__row--active`. Any activation while a row outside the safe members carries that class is BLOCKED, because Text would open and lock the file (STATE.md incident). The guard is app config, not model.

**Generic safety:** never type while focus is in an editable region (the existing `tabTo` guard), and reset the fixtures and run the exit check after every check.

**Files:**

| File | Purpose |
|---|---|
| `load.mjs` | Uses `parseYaml`, follows imports, indexes by IRI |
| `validate.mjs` | Validation (host) |
| `derive.mjs` | Writes `checks.json` (host). Each check holds: id, law, materialization IRI, configuration, gesture, start stop, resolved steps (kind, key, target role, name and context), expectations (destination locator and presence, href, source-State locator) |
| `walk.spec.ts` | Uses the harness `test` fixture (login, Recorder, tracer) and `press`, `tabTo`, `arrowTo`, `waitDialogStable`, `waitDialogGone`, `openFiles`, `cycleOf` from `tests/support/harness.ts`. Records go to `results/raw/35/chromium/no-preference/R6/`. |
| `playwright.config.ts` | Copied from `screencast/playwright.config.ts`, without video |
| `report.mjs` | Builds the report |

Add an npm script `walk`, modeled on `screencast`: `docker compose -f docker/compose.yml run --rm -e VERSIONS -e BROWSERS playwright npx playwright test -c walker/playwright.config.ts`.

## Pre-registered predictions (registered at step 0, before any run)

| Bug | Check | Materialization, configuration | Expected |
|---|---|---|---|
| A | K3 | `#close` by button, fresh; `#dismiss` from each non-text stop | Focus on `body`, not inside a `#row` |
| L1 | K1 | `#move-or-copy`, Enter on "Actions", after `#row-neighbors` forward | No menu; `#open-item` taken (opens `single`) |
| L1 | K1 | `#move-or-copy`, Space on "Actions" then Enter on "Move or copy", same configuration | No picker; `#open-item` taken |
| L2 | K4 | `#dismiss` from the initial focus (filter field) | Picker still open |
| B | K1, K2 | `#go-to-folder` to "Projects", Enter, after `#row-neighbors` forward | Lands on `single`, not Projects; attributed to the file list |
| B | K1 | `#go-to-folder`, Space, every configuration (role button) | Nothing happens |
| L1-like | K1, K2 | `#open-settings`, Enter, after `#row-neighbors` forward | No dialog; `#open-item` taken |
| C (new, decision 9) | K4 | `#row-neighbors` forward and backward, from each stop inside a row | Focus stays where it was; only the hidden active row moves (seen from `body` in step 1b) |
| C | K1 | `#row-neighbors` after the configuration's arrow key | N/A: focus is in no row |
| none (D16, step 5) | K4 | `#row-neighbors` forward and backward, from the initial focus (stop 0) | N/A: the initial focus is `body`, outside any row (D12) |
| none | BLOCKED | Every activation after `#row-neighbors` backward | `echo.txt` is the active row (guard), which is not a safe member |

Classes: A, L1 and L2 are APG. B with Enter is a WCAG 2.1.1 candidate (no key works). B with Space is APG. C comes from UJG itself: a member move puts the user, and so focus, in the neighboring row, as Files' own help ("Go to file below/above") promises.

- **Should pass:**
  - every other K1 check, including Space on "Actions", "Move or copy" ~~and "Files settings"~~ in every configuration. If step 1 shows another control with role button that is really a link (like the crumb), add its Space check to the FAIL predictions before the freeze;
    - *Deviation after step 1 (2026-12-02):* "Files settings" is a link (`<a href="#">`, role link) in the snapshot, and links take Enter only (APG Link pattern), so there is no Space check for it. Step 1 found no other modeled control with role button that is really a link: the crumbs "All files" and "Projects" are (B's Space row covers them), and so are the two skip links, which are not modeled.
  - K4 of `#dismiss` from stops that are not text fields;
  - fresh `#open-settings`, with K3 of `#close-settings` and K3 and K4 of `#dismiss-settings` (the FM-01 control).
- **Possible, triaged by hand:**
  - K3 UX after `#go-to-folder` or `#open-item`;
  - ~~K4 of `#row-neighbors` from the row checkbox (hotkeys ignore inputs)~~: superseded by C, which predicts FAIL from every stop.

## Steps

0. **Record the plan in the repository.** *Done 2026-12-02:* registered with its predictions as plan.md section R6, then moved into this file at the owner's request (same day, before any walk). B is registered and the checklist started in STATE2.md.
1. **Snapshot** (throwaway, not a verdict run). Capture accessibility snapshots on nc35 of:
   - the folder page;
   - the open Actions menu;
   - the picker;
   - the settings dialog.

   Write them to `walker/ax/`. All roles and names in the model come from these snapshots.

   *Step 1b (added 2026-12-02, throwaway):* a calibration snapshot, `walker/ax/calibration.json`. It covers what ↓ and ↑ change on a fresh page, the headings of other folders, and whether crumb hrefs survive navigation. Only arrow keys are pressed.
2. **Write the UJG model** (Layer 1). Run `node walker/validate.mjs` until it reports `conforms: true` for `ujg/files.yamlld` and its import closure.
3. **Write `web-adapter.json` and the app config.** Cite APG sections and Files' help.
4. **Honesty audit.**
   - grep: no key names in `ujg/` outside ShortcutStep `extensions`;
   - grep: no Nextcloud terms in `walker/*.mjs`, `walk.spec.ts` or `web-adapter.json`.
   - Update the predictions in this file only where step 1's snapshots changed a role or a name, and log each change as a deviation.
   - **Stop for the owner's review and commit.**
5. **Derive.** Run `node walker/derive.mjs` to produce `walker/checks.json`. Confirm that every predicted row has a check. **The owner commits.**
6. **Walk:** `VERSIONS=35 BROWSERS=chromium npm run walk`. Run every check once. Run each predicted FAIL and any surprise 2 more times.
7. **Report** in `report/ujg-proof.md`:
   - each finding with its check, materialization and lead;
   - surprises triaged (a new lead or a false positive, with its cause);
   - **tweaks for the rewrite**, each with the place in the model that needed it:
     - T1: closed: the check is ED runner rule 8 (decision 6, spec-ujg `07813cd`);
     - T2: closed: a dismiss is its own Transition (decision 7);
     - T3: closed: not a UJG gap (decision 9); Files' hidden active row is app behavior, and its split from focus is lead C;
     - T4: sibling side effects of a step (K2);
     - T5: closed by the spec: each gesture and each materialization is its own claim (decision 8);
     - T6: the cost of a MessageMeta for every name;
     - T7 to T12: found while modeling, see `ujg/TWEAKS.md`.

   Update STATE2.md.
8. **Optional:** the same Graph on 33, 34 and Firefox. Only `surface/`, `observability/` and `operability/` may change.

**Budget:** about 120 tool calls. The owner sets the stop line.

## Counting rule (added 2026-12-02, before any walk)

A predicted FAIL counts as found only if both hold:
1. **Its run shows the predicted mechanism:**
   - A: focus on `body` after the exit;
   - L1: no menu or picker, and the folder became `single` (`#open-item` attributed);
   - L2: the picker still present at the end of the destination wait, with focus in the filter field;
   - B with Enter: the folder became `single`, not Projects;
   - B with Space: neither the URL nor the folder changed;
   - C: focus is in the row where the stop was (or nowhere), not in its neighbor.
2. **The control for the same machinery passes in the same walk:**
   - path and picker recognition: fresh `#move-or-copy` K1 (Enter);
   - folder recognition: fresh `#go-to-folder` K1 with Enter;
   - the K3 machinery: K3 of `#close-settings` (FM-01), and a `#row-neighbors` sweep reaching stop 1 (focus in a row recognized);
   - dismiss recognition: K4 of `#dismiss` from a non-text stop.

If the control fails, the FAIL is INCONCLUSIVE until the walker is fixed. Every walker fix is logged, re-derived and committed, and the whole walk runs again.

## Verification

- `walker/checks.json` records the spec-ujg commit it was derived against (`meta.spec`), and `node walker/validate.mjs` prints it.

- `node walker/validate.mjs` reports `conforms: true` for the whole import closure.
- `walker/checks.json` is committed before the first walk, and every prediction row maps to a check.
- The walk: every predicted FAIL fails 3/3, every predicted PASS passes, the predicted BLOCKED checks block, and the fixture exit check is clean after every run.
- `node -e "import('./scripts/harness-version.mjs').then(m => console.log(m.contentHash().sha256.slice(0, 12)))"` still prints `a818a7f1cb44`.
