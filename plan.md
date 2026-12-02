# Spike: Nextcloud focus management (simplified)

Plan revision **R5** (2026-11-30) · Progress: [STATE.md](STATE.md) · The R1–R4 plan (10 phases, FM-01 to FM-11) is in commit `7420318` (`git show 7420318:plan.md`); older notes cite its section numbers.

R6 (the UJG proof, 2026-12-02) is a separate spike: [plan2.md](plan2.md) and [STATE2.md](STATE2.md).

## Goal

Find out whether three leads (A, L1, L2) are real, previously unreported keyboard focus defects in Nextcloud 33.0.11, 34.0.6 and 35.0.3. "All are already known" and "none reproduces" are valid outcomes; the report says so explicitly. Findings feed UJG Operability, Journey Mesh and a focus-discovery skill through [notes/recommendation-inputs.md](notes/recommendation-inputs.md).

## The leads

Source lines and the Phase 2b reasoning: [notes/02b-inventory.md](notes/02b-inventory.md), §3 (A) and §5 (L1). The L1 mechanism below was traced after that note.

- **A. Focus is lost after a dialog opened from a file row menu.** Row menu items close the menu without returning focus (`close-after-click` → [`closeMenu(false)`](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcActions/NcActions.vue#L1427-L1462), `@nextcloud/vue` 8.42.0). The v9 dialog starts its focus trap only after its 250 ms fade ([NcModal 9.14.1](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L432-L437)) and records `document.activeElement`, by then `body`, as its return target. Surfaces: the delete confirmation (FM-06a) and the Move or copy picker (FM-08).
  *Prediction:* focus ends on `body` after Cancel, Escape, confirm, Copy and Move; 10/10 on all three versions.
  *Found in step 1.4:* the deletion warning is **off by default**: the user setting `show_dialog_deletion` defaults to `false` ([UserConfig.php](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/lib/Service/UserConfig.php#L41-L46), the same on 33). With defaults, menu Delete deletes at once, with no dialog. The owner dropped FM-06a on 2026-11-30, so A is tested on FM-08 only, with default settings.
- **L1. Enter runs the active file's action instead of the focused control's.** Once a file row is "active", Files' Enter hotkey ([FileEntry.vue L280-L304](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FileEntry.vue#L279-L304)) runs that row's default action for an Enter on any non-input control outside a modal ([`useHotKey`](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/composables/useHotKey/index.ts) ignores only inputs and visible modals). It goes through vueuse 11.3.0 `onKeyStroke`, which passes `passive = true` as `addEventListener`'s third argument, which means capture ([L67-L82](https://github.com/vueuse/vueuse/blob/v11.3.0/packages/core/onKeyStroke/index.ts#L67-L82)). So it runs before the focused control and cancels the key. A row becomes active through Files' own arrow-key navigation ([FilesListVirtual.vue L243](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FilesListVirtual.vue#L243-L246)). That includes an ArrowDown on a row's Actions button, which passes arrow keys on to the page ([NcActions L1623-L1632](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcActions/NcActions.vue#L1623-L1632)). Inside the open menu, NcActions stops them ([L1708-L1712](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcActions/NcActions.vue#L1708-L1712)).
  *Corrected in step 1.3, before any L1 run:* the first R5 text said that arrows inside the menu move the active row. 6 of 6 harness runs and the source show they do not. In Phase 2b the active row came from the ArrowDowns that the old `arrowTo` sent to the Actions button before the menu opened.
  *Prediction:* after an ArrowDown on a file row (focus on a non-input control in the row), Enter on a row's Actions button runs the active row's default action instead of opening the menu. With the menu opened by Space, Enter on a menu item does the same instead of running the item. Both 10/10. Space runs the item. *Impact check:* with a row active, Enter on "New" also runs the active row's action.
- **L2. Escape does not close the Move or copy picker while focus is in its filter field.** Focus starts in that field. Seen in 2 of 2 FM-08 Escape runs in step 1.4; those runs came before this classification was registered and count as a lead only. The mechanism is not yet traced; step 3 traces it in `@nextcloud/dialogs`. Added by the owner on 2026-11-30.
  *Prediction:* with focus in the empty filter field, Escape leaves the picker open, 10/10. After Tab to another control in the picker, Escape closes it.

## Rules

- Do not modify Nextcloud, install apps or post upstream. Do not fabricate or force results; a falsified prediction is a result.
- Test steps use only `page.keyboard` and `page.mouse` (trusted events through CDP or Juggler, not OS input; the report says so). No programmatic focus and no injected script that changes state. Every step must be reachable through the normal UI as user `focus`; otherwise the cell is BLOCKED.
- Activate row menu items with **Space** in lead A's runs, because of L1. If Space does not work, use `page.mouse` and say so.
- Destructive or editing actions only in `Projects/focus-fixtures/`, reset before every run (`resetDestructive()`). Never on root fixtures.
- **Do not add cases.** A new lead found during a run goes into STATE.md as a lead, not into the run list.

### Expectations and classification (fixed before any run)

Sources: **APG** is the WAI-ARIA APG [modal dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/#keyboardinteraction) pattern and, since R5, the [menu button](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/) and [menu](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/#keyboardinteraction) patterns. **WCAG** is a cited WCAG 2.2 success criterion. **UX** is an observation, never a FAIL.

- **A, Cancel, Escape or Copy.** The menu item no longer exists, so focus belongs on the row's Actions button [APG dialog]. `body` or nowhere: FAIL. Any other element: INCONCLUSIVE, with where focus went.
- **A, confirm or Move (the row is removed).** Acceptable: the next row; the previous row if the removed row was last; the file list; for an emptied folder, the empty-folder content, "New" or the current breadcrumb [APG dialog]. `body` or nowhere: FAIL. Anything else: INCONCLUSIVE.
- **L1.** Enter on a focused menu button opens its menu, and Enter on a focused menu item activates that item [APG menu button, menu]. Another action, or none: FAIL. If Space does not activate it either: also a WCAG 2.1.1 FAIL. The impact check is evidence for L1, not a separate verdict.
- **L2.** Escape closes a modal dialog [APG dialog]. With focus in the empty filter field, the picker staying open: FAIL. If the field contains text, Escape clearing it first is acceptable (UX). The control (Escape with focus elsewhere in the picker) is evidence for the root cause, not a separate verdict.

A cell is lead condition × version × browser. **PASS**: all of at least 3 runs meet the expectation. **FAIL**: all of at least 10 runs violate it. **FLAKY**: some of at least 10 runs violate it (give the rate). **BLOCKED**: cannot be run through the normal UI (say why). **INCONCLUSIVE**: a defect and a tooling artefact cannot be told apart.

Duplicate status, by root cause, not by version or surface: **NOVEL** (nothing in nextcloud/server, nextcloud-libraries/nextcloud-vue or nextcloud-libraries/nextcloud-dialogs tracks it), **DUPLICATE** (tracked, fix not in the tested version), **REGRESSION** (closed, fix shipped, still reproduces), **RELATED** (same symptom with a different cause, or the reverse), **FIXED-UPSTREAM-UNRELEASED**.

## Environment (unchanged since Phase 2)

- `docker/compose.yml`: official `nextcloud:<patch>-apache` images pinned by digest, SQLite, host ports 8033 to 8035. Patches 33.0.12, 34.0.7 and 35.0.4 are due 2026-12-10 and are not tested; the report gives the test dates.
- Fixtures: `fixtures/`, seeded by `npm run seed`. `node scripts/seed-fixtures.mjs --check` verifies listings, contents and mtimes on all three instances.
- Playwright 1.65.1 in its Linux arm64 container; Chromium and Firefox; 1440×900, en-US, UTC, light, `reducedMotion: no-preference`. Timings come from an arm64 Docker VM on macOS.
- Harness: `tests/support/` (read-only tracer with passive detectors, recorder, keyboard and dialog helpers) and `scripts/summarize.mjs`. Every run records the git commit and a content hash of `docker/`, `fixtures/`, `scripts/` and `tests/`. Commit before any run whose results the report will cite.

## Steps

1. **Prep** (35, Chromium)
   1. Commit Phase 2b. *Done: `7420318`.*
   2. Restore nc35's root fixtures (the Phase 2b probe typed into `todo.txt`). Make the exit check compare contents and mtimes. Make `tabTo` stop on editable elements and when Tab stops moving focus.
   3. Make `arrowTo` wait until focus is inside the open menu. Record the active row (the route's `fileid`) at checkpoints.
   4. Make one FM-06a Cancel run on a committed tree: Space on "Delete" for a file in `focus-fixtures/`. It records the dialog's Vue 3 identity and the first result for A.
   5. Run a duplicate pre-check for A, L1 and L2 (a few `gh search` queries per lead, in all three repositories) and write it to `report/duplicates.md`.

   **Decision:** if every lead is DUPLICATE, go to step 4.
2. **Reproduce** on 35 with Chromium; 3 runs per cell, 10 for any cell with a violation.
   - A: FM-08 with the picker's Close button, Copy, and Move to another folder (`tests/fm/lead-a.spec.ts`).
   - L2: Escape with focus in the picker's empty filter field; the control is Escape after Tab to another picker control.
   - L1, all after an ArrowDown on a file row:
     - Enter on that row's Actions button;
     - the menu opened with Space, then Enter on a menu item;
     - Space on the same item as the control;
     - the impact check.
3. **Confirm** every FAIL or FLAKY on 33, 34 and 35, in Chromium and Firefox, 10 runs each. Give the root cause with permalinks at the release tags and the shipped library versions. Run the full duplicate search: open and closed, both repositories, plus [server#58380](https://github.com/nextcloud/server/issues/58380) and the issues it links. Record every query and hit.
4. **Report** in `report/`:
   - `README.md`: outcome, method, caveats, deviations, each lead's verdict, and everything not run;
   - `evidence/<lead>/`: steps, expected versus actual, trace, screenshots;
   - `duplicates.md`;
   - `recommendations.md`: first read journey-mesh PR #33 and the UJG Operability module, then turn the recommendation inputs into a short list.

Budget: raised by the owner on 2026-11-30. Stop and report to the spike owner past 150 tool calls under R5 (about 72 were used by the end of step 1.4).

## Not run

The report lists these as predictions only. Their predictions and evidence stay in [notes/00-desk-check.md](notes/00-desk-check.md) and [notes/02b-inventory.md](notes/02b-inventory.md).

- Files settings beyond FM-01 (FM-01 passed; FM-02 to FM-04 were predicted to pass);
- the v9 opening-race timing sweeps (family B in FM-06b and FM-09);
- FM-06a (the deletion warning is off by default; dropped by the owner), FM-06b (the Delete hotkey), FM-07 (the password prompt over the edit-account dialog), FM-09 (user status), FM-10 (unified search) and FM-11 (quick probes);
- reduced motion, stock Chrome and the deferred items of R4.

