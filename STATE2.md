# R6 state: the UJG proof

Plan: [plan2.md](plan2.md) · Started 2026-12-02 · Built on R5 (complete; [STATE.md](STATE.md)), last commit `3eea28b`, harness hash `a818a7f1cb44` (unchanged) · **Uncommitted (for the owner to commit):** `plan.md` and `STATE.md` (R6 moved out, pointers left), `plan2.md`, this file, `package.json` (scripts `walk`, `walk:snapshot`, `walk:validate`, `walk:derive`), `ujg/`, `walker/`.

Each R6 session: read [plan2.md](plan2.md), then this file. The R5 rules in [plan.md](plan.md) and [STATE.md](STATE.md) still apply: the owner commits, nothing is posted upstream, and the harness hash must not change.

Goal: show that an ordinary UJG model of the screens behind the findings (Graph, Surface, Observability and Operability, with no bug named) lets a generic walker find A, L1, L2 and B on nc35 in Chromium. Budget about 120 tool calls; the owner sets the stop line.

## Lead B

Registered 2026-12-02, low priority, covered by R6 (no separate harness run). Enter on a breadcrumb opens the active file instead of going to the crumb's folder; the owner saw this by hand. The crumb is `<a href role="button">` in `@nextcloud/vue` 8.42.0, so Space should do nothing either. That was predicted from source, and the owner then saw it by hand on 2026-12-02 (not a walk result). Classes: B with Enter is a WCAG 2.1.1 candidate (no key works); B with Space is APG. Predictions: [plan2.md](plan2.md#pre-registered-predictions-registered-at-step-0-before-any-run).

## Checklist

- [x] 0 Plan and predictions registered: first as plan.md section R6, then moved into [plan2.md](plan2.md) at the owner's request (2026-12-02, before any walk). B registered above.
- [x] 1 Accessibility snapshots of nc35 → [walker/ax/](walker/ax/README.md) by `walker/snapshot.spec.ts` (`npm run walk:snapshot`; one throwaway run, 2026-12-02; fixture exit check `ok` afterwards). Captured: the folder page with its first 80 Tab stops, the open row menu, the picker with its stops, and the settings dialog with its stops.
- [x] 2 UJG model in [ujg/](ujg/files.yamlld): 9 nested YAML-LD documents joined by `imports`. Root `files.yamlld`; 4 version-free `graph/` documents; `surface/nc35`, `observability/nc35`, `observability/messages.en` and `operability/nc35-keyboard`. `node walker/validate.mjs` → **`conforms: true`** for the whole closure (modules core, graph, surface, l10n, observability, operability). Tweak log: [ujg/TWEAKS.md](ujg/TWEAKS.md) (what UJG gives for each bug; T1 to T12).
- [x] 3 [walker/web-adapter.json](walker/web-adapter.json) (every line cites its source: UJG, APG or the HTML Standard) and [walker/apps/nextcloud-35.json](walker/apps/nextcloud-35.json). The tool is written too: `load.mjs`, `validate.mjs`, `derive.mjs`, `walk.spec.ts`, `playwright.config.ts`, and [walker/predictions.json](walker/predictions.json) (the predictions as data). `report.mjs` is deferred to step 7, once the outcome format has met real runs.
- [x] 4 Honesty audit, 2026-12-02:
  - no key name in `ujg/` outside a ShortcutStep `keyHint` (only the 4 hints: ArrowDown, ArrowUp, Escape ×2);
  - no Nextcloud term in `walker/*.mjs`, `walk.spec.ts` or `web-adapter.json`. The grep covered nextcloud, nc33–35, Files, files-list, fileid, data-cy, focus-fixtures, single, Projects, "Move or copy", Actions, "Choose destination", crumb, picker, Text, the Nc components, fixture names and hooks, and `dir=`. App names reach the tool only through `walker/apps/` and the model.
  - Predictions: one change, marked in plan2.md (no Space check on "Files settings", a link; D1).
  - Harness hash still `a818a7f1cb44`.
  - Not run yet: derive into `walker/checks.json`, and any walk. A dry derive went to the scratchpad only: 83 checks (K4 48, K1 35; fresh 61, after forward 11, after backward 11), and every prediction row maps to at least one check. `npx playwright test -c walker/playwright.config.ts --list` loads the walker against that dry file (83 tests; 20 with a predicted FAIL).
  - **Stopped here for the owner's review and commit** (plan step 4).
- [ ] 5 Derive `walker/checks.json` (`node walker/derive.mjs`); every prediction row has a check. **The owner commits.**
- [ ] 6 Walk on 35, Chromium; run each predicted FAIL and each surprise 2 more times
- [ ] 7 Report → `report/ujg-proof.md`, with the tweaks in `ujg/TWEAKS.md`
- [ ] 8 Optional: the same Graph on 33, 34 and Firefox

## Owner decisions after step 4 (2026-12-02)

Recorded in plan2.md as decisions 6 and 7. Neither changes a prediction or a check.
- **K3 is UJG's own check.** An InvokingTransition's exit "resumes the source State", so the user is at that State again (focus in it). T1 is closed.
- **`defaultExit`.** The owner will propose `defaultExit` on Journey, parallel to `defaultEntry`, for leaving a Journey without naming a key (T2). The model keeps the Escape hint until it is in ED.

## Deviations

Each was decided before any walk.
- **D1, prediction (from the snapshot):** "Files settings" is `<a href="#">` with role link, not a button. Links take Enter only (APG Link pattern), so the should-pass "Space on Files settings" is withdrawn (marked in plan2.md). APG would make a control that opens a dialog a button; this is noted, not tested.
- **D2, model (from the snapshot):** the row menu is outside the row in the accessibility tree (`menu "Actions"` comes after `main`), so "Move or copy" is located inside that menu only, not "inside a menu inside a row". The picker is `dialog "Choose destination"`. The folder is identified by the page heading `"<folder> - All files"` (level 1); no `aria-current` crumb is visible in the snapshot.
- **D3, app config:** the walker acts on the crumb `Projects` as well as the row `single` (the plan listed only `single`). B's prediction already used Projects. The root crumb's heading was not snapshotted, so the folder binding might not recognize it.
- **D4, tool:** `walk.spec.ts` uses the harness `test` fixture, `press`, `active`, `waitDialogStable` and `waitDialogGone`, but not `openFiles`, `tabTo`, `arrowTo` or `cycleOf`:
  - `openFiles` waits for a Nextcloud row selector;
  - `tabTo` and `arrowTo` match the tracer's simplified name with a regex, while the walker matches Playwright's computed role, name and context. The walker keeps their guards: stop in an editable region, detect a captured key, and wait until focus is in the menu;
  - wrap detection uses tracer element ids instead of `cycleOf`.
- **D5, order:** K4 sweeps of materializations off the start page (`#close` and `#close-settings` dismiss) run after fresh K1, because they are reached by a passing fresh path.
- **D6, gestures:** when one ActivationStep varies, later steps use the same gesture if their role takes it, and otherwise their role's first gesture (the plan fixed only the earlier steps). Space on a menu item is optional in the APG menu pattern, so its failure would be UX.
- **D7, adapter:** the href rule exempts same-document fragment links (`href="#"`, the skip links). A member move with no neighbor in its direction (for example, forward from the last row) is N/A.
- **D8, model:** `label` is a Graph term, so Surface, Observability and Operability documents list the Graph context (T10). Instance keys use a `${name}` feature convention (T7). A located MoveStep is performed as move-until-target (T8).
- **Confirmed, no change:**
  - The help lists "↓ Go to file below" and "↑ Go to file above", as the plan assumed.
  - Picker stop 0 (the filter) is the only text field among its first 12 stops, so A's "non-text stops" are stops 1 to 11.
  - Most settings stops are switches and radios (inputs, not text fields), so the "should pass" K4 prediction for `#close-settings` stands as written.

Tool calls under R6: about 70 so far.
