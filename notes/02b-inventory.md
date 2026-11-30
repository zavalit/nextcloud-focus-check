# Phase 2b: Discovery inventory and predictions (FM-05, C5)

Date: 2026-11-30 · Plan revision **R4** · Harness commit at start: `4e18b5a` · Budget: 25 tool calls

Sections 1 to 4 were written **from source only, before any dialog was opened in a browser in this phase**. Section 5 (Vue 3 detection) was written after the browser probe. Nothing in sections 1 to 4 was changed after the probe, except where marked *[post-probe]*.

## 0. Method and sources

Sparse clones at the release tags (not kept; re-download if needed):

| Repository | Tag | Why |
|---|---|---|
| nextcloud/server | v35.0.3 (plus v33.0.11 and v34.0.6 for presence checks) | Application code, both lockfiles |
| nextcloud-libraries/nextcloud-dialogs | v8.0.0 | `DialogBuilder`, file picker (ships in 35) |
| nextcloud-libraries/nextcloud-password-confirmation | v6.2.1 | Password prompt (ships in 33, 34, 35) |
| nextcloud-libraries/nextcloud-vue | v9.14.1 (diffed against v9.13.1) | v9 `NcModal`, `NcDialog`, `spawnDialog` |
| nextcloud-libraries/nextcloud-vue | v8.42.0 | `NcActions`, `actionText` mixin, `getTrapStack` |
| focus-trap/focus-trap | v8.2.4 | Activation, return target, initial focus |

**Not read in this phase, and therefore marked as assumptions where used:** `focus-trap` 7.8.0 (its `checkFocusIn` and `_setPausedState` behaviour is assumed to match 8.2.4), `@nextcloud/dialogs` 7.6.0 (ships in 33 and 34), `NcHeaderMenu` 8.42.0, `NcPopover` 8.42.0, the Files virtual list.

**Shipped versions** come from the v35.0.3 lockfiles (`build/frontend-legacy/package-lock.json` and the root one) and from `results/environment.json` for 33 and 34. One new fact: the legacy build hoists **`focus-trap` 8.2.4** at its top level, next to `@nextcloud/vue/node_modules/focus-trap` 7.8.0. Code in the legacy build that imports `focus-trap` directly gets 8.2.4.

## 1. Surfaces under test

| Surface | Case | Build | Vue | Component chain | `@nextcloud/vue` | `focus-trap` | Exists on |
|---|---|---|---|---|---|---|---|
| File row actions menu | FM-06a, FM-08, FM-11.3 | legacy | 2.7.16 | `FileEntryActions` → `NcActions` → `NcPopover` | 8.42.0 | 7.8.0 | 33, 34, 35 |
| Deletion confirmation | FM-06 | nested in legacy | 3.5.45 (35) | `OC.dialogs.confirmDestructive` → `DialogBuilder` → `spawnDialog(GenericDialog)` → `NcDialog` → `NcModal` | 9.14.1 (35, 34), 9.14.0 (33) | 8.2.4 (35) | 33, 34, 35; `@nextcloud/dialogs` 8.0.0 on 35, 7.6.0 on 33 and 34 |
| File picker ("Move or copy") | FM-08 | nested in legacy | 3.5.45 (35) | `getFilePickerBuilder` → `spawnDialog(FilePicker)` → `NcDialog` → `NcModal` | as above | as above | 33, 34, 35 |
| Edit-account dialog | FM-07 | legacy | 2.7.16 | `EditUserDialog` → `NcDialog` → `NcModal` | 8.42.0 | 7.8.0 | 34, 35 (absent on 33) |
| Password prompt | FM-07 | nested in legacy | 3.5.x | `confirmPassword` → `spawnDialog(PasswordDialog)` → `NcDialog` → `NcModal` | **9.13.1** (all) | 8.2.x | 33, 34, 35 (6.2.1 everywhere) |
| User status dialog | FM-09 | root (Vite) | 3.5.44/45 | `UserStatus` → async `SetStatusModal` → `NcModal`, **teleported to `body`** | 9.14.0 (33, 34), 9.14.1 (35) | 8.2.3 (33), 8.2.4 (34, 35) | 33, 34, 35 |
| User menu | FM-09 | legacy | 2.7.16 | `NcHeaderMenu` (not read) | 8.42.0 | 7.8.0 | 33, 34, 35 |
| Unified search | FM-10 | legacy | 2.7.16 | `UnifiedSearchModal` with its **own** `createFocusTrap` | – | **8.2.4** (direct import) | own trap on **35 only** |
| Custom date range | FM-10 | legacy | 2.7.16 | `CustomDateRangeModal` → `NcModal` | 8.42.0 | 7.8.0 | 33, 34, 35 |
| New folder dialog | FM-11.1 | legacy | 2.7.16 | `spawnDialog(NewNodeDialog)` (8.42.0's `spawnDialog`) → `NcDialog` | 8.42.0 | 7.8.0 | not checked on 33/34 |
| Rename | FM-11.2 | legacy | 2.7.16 | inline input, no dialog | 8.42.0 | – | – |
| App menu | FM-11.5 | legacy | 2.7.16 | `AppMenu`, `AppMenuActions` with explicit `setReturnFocus` | 8.42.0 | 7.8.0 | not checked on 33/34 |

Vue versions in this table come from the lockfiles. Runtime detection is section 5.

## 2. FM-05 search results and dispositions

Searched `apps/files/src`, `apps/settings/src`, `apps/user_status/src`, `apps/dashboard/src` and `core/src` at v35.0.3, excluding tests.

| Pattern | Hits | Disposition |
|---|---|---|
| `confirmPassword` | `EditUserDialog` L119; `UserRow` L328, L363; `EncryptionSettings`; `BackgroundJob`; `WebAuthnAddDevice`, `WebAuthnSection`; `DeclarativeSection`; `EmailService`; `AdminTwoFactor`, `GroupSelect` (header mode) | **FM-07:** `EditUserDialog`. **Rejected:** encryption and background jobs (change instance configuration), WebAuthn (needs an authenticator; emulating one is not normal UI), declarative settings (no bundled app uses them in our sets; not checked further), admin two-factor and group delegation (admin-only, no dialog under the prompt). **Not traced (budget):** `UserRow` L328/L363, `EmailService` (reachable by `focus` from Personal info; a single prompt, no nested stack). |
| `DialogBuilder` | `core/src/OC/dialogs.js` L105, L139, L338; `openLocallyAction` | **FM-06:** L105 (`confirmDestructive`). **Rejected:** `openLocallyAction` (needs the desktop client). L139 and L338 not traced. |
| `getFilePickerBuilder` | `moveOrCopyAction` L279; `folderSearch`; `TransferOwnershipDialogue`; `ReferenceFileWidget`; `AvatarSection`; `dialogs.js` L267 | **FM-08:** `moveOrCopyAction`. Others reachable but not planned (same picker component; would duplicate FM-08's root cause). |
| `spawnDialog` | `newNodeDialog` L44; `TemplatePicker`; `store/renaming.ts` L178, L193; `EncryptionSettings`; `dialogs.js` L180; `AccountMenuProfileEntry`; `PublicPageMenu` | **FM-11.1:** `newNodeDialog`. **Lead for FM-11.2:** `renaming.ts` L178/L193 opens dialogs during rename (not traced). **Rejected:** templates (none configured), public page (not a test account), encryption. |
| `createFocusTrap` | `UnifiedSearchModal` L945 | **FM-10.** |
| `setReturnFocus` | `SetStatusModal` L12, L191; `AppMenu` L15, L310; `AppMenuActions` L93, L143, L276; `UnifiedSearchModal` L885, L970 | FM-09, FM-11.5, FM-10. |
| `aria-activedescendant` | `UnifiedSearchInput` L45; `UnifiedSearchModal` L426, L676, L693, L841, L1427, L1441; `SearchResult` L95; `views/UnifiedSearch.vue` L72 | FM-10, observation only (§4). |
| `afterEnter`, `beforeLeave` | none in server code | Only inside `NcModal` v9 (L436–L437). |
| `autofocus` | `FileEntryName` L18; `EmailSectionEntry`; `PublicShareAuth` | FM-11.2 (rename). |
| `.focus()` | 19 files; most in unified search, `AppMenuActions`, `FileEntryName`, `NewNodeDialog`, `actionsMixin` L61 (submenus only) | **No `.focus()` in Files runs after a deletion, a move or a closed dialog.** |
| `.blur()` | `UnifiedSearchInput` L225, L246 | FM-10. |

## 3. Predictions (C5)

Each prediction names the shipped code, the expected classification under plan §4, and what would falsify it. "T_act" means the in-page time from the opening keydown to the v9 trap's activation; from source it is the 250 ms fade plus one `nextTick` (and, for user status, the first-open chunk load).

### Shared mechanism A: menu item with `close-after-click` → v9 dialog → return target is `body`

1. Files menu items set `:close-after-click="!isValidMenu(action)"` ([FileEntryActions.vue L44, L73](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FileEntry/FileEntryActions.vue#L44); 3 occurrences on 33, 34 and 35). `onActionClick` only sets the active node and awaits the action ([L330-L342](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FileEntry/FileEntryActions.vue#L330-L342)).
2. With `closeAfterClick`, the item calls `parent.closeMenu(false)` ([actionText.js v8.42.0 L84-L91](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/mixins/actionText.js#L84-L91)). `closeMenu(false)` waits one tick, clears the popover's trap **without** returning focus, and does not focus the trigger ([NcActions.vue v8.42.0 L1427-L1462](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcActions/NcActions.vue#L1427-L1462)). The focused menu item then leaves the DOM, so focus falls to `body`.
3. The v9 dialog starts its trap only in `@afterEnter`, after the 250 ms fade ([NcModal.vue v9.14.1 L432-L437](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L432-L437), [L833-L836](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L833-L836), [L396-L417](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L396-L417)). `focus-trap` records `document.activeElement` as the return target when it activates ([index.js v8.2.4 L1100](https://github.com/focus-trap/focus-trap/blob/v8.2.4/index.js#L1100)) and uses it unless `setReturnFocus` is given ([L512-L517](https://github.com/focus-trap/focus-trap/blob/v8.2.4/index.js#L512-L517)). Neither `GenericDialog` nor `FilePicker` in `@nextcloud/dialogs` 8.0.0 passes `setReturnFocus` (no hit in `lib/`).
4. By then focus has been on `body` for about 250 ms, so the recorded return target is `body`.

**Prediction A:** after Cancel or Escape, focus is on `body`. Deterministic, not timing-dependent, expected 10/10. **APG FAIL** under the §4 menu rule. Applies to FM-06a and FM-08 on 35. On 33 and 34 the menu half is identical; the dialog half depends on `@nextcloud/dialogs` 7.6.0 also omitting `setReturnFocus` (not read).

**Falsified if** focus returns to the row's actions button or to any element other than `body`; or if the tracer shows the menu item, or the trigger, still focused at the dialog's first `focusin`.

### FM-06: file deletion

**(a) Row actions menu → Delete.**

- Cancel or Escape: Prediction A, **APG FAIL** (`body`).
- Confirm: focus is already on `body` before the row goes. Removed-invoker rule: **APG FAIL** (`body`). Same root cause as Cancel; report once.
- Escape before T_act still closes the dialog: the trap stack is empty once the menu's trap is cleared, and the v9 Escape handler accepts `trapStack.at(-1) === focusTrap` when both are `undefined` ([NcModal.vue L245-L250](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L245-L250)). Focus is `body` either way.
- **Optional variant (warning off):** applies to the menu path only (see (b)). There is no dialog, so focus goes to `body` when the menu closes. UX observation only.

**(b) Delete key.**

- **Which row is acted on.** The hotkey is registered on the document ([useHotKeys.ts L36-L42](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/composables/useHotKeys.ts#L36-L42)) and acts on `activeStore.activeNode` ([actionUtils.ts L34-L41](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/utils/actionUtils.ts#L34-L41)), **not on the row that has DOM focus**. The active node is set by arrow keys ([FilesListVirtual.vue L243, L419-L449, L455-L470](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FilesListVirtual.vue#L419-L470)), by the `fileid` route ([L280-L287](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FilesListVirtual.vue#L280-L287)), by a menu action and by the sidebar. `setActiveNode` does not move DOM focus. No `focusin` handler sets it in `FileEntry.vue` (searched, not proven absent in every mixin).
  - *Harness consequence:* FM-06b must make the row active with the arrow keys first. `tabTo` alone is not enough.
  - *Observation (H10, UX):* after Tab to row X and ArrowDown, the active row (X+1) and DOM focus (X) differ. Delete then targets X+1. Record what is announced and what is deleted. UX, never FAIL (§4: judge DOM focus only).
- **The hotkey always confirms**, whatever `show_dialog_deletion` says ([deleteAction.ts L59-L60](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/actions/deleteAction.ts#L59-L60); same on 33 and 34).
- **Control (no input until stable), Cancel or Escape:** no menu is involved, so the trap records the element that had focus when Delete was pressed. **PASS** predicted.
- **H1-v9 timing sweep (Tab or Shift+Tab at d < T_act):** the dialog's container is appended to `body` and has no trap yet, so Tab moves to the next background control. At T_act the trap records that control as the return target and pulls focus to the dialog's first tabbable element ([index.js L330-L352](https://github.com/focus-trap/focus-trap/blob/v8.2.4/index.js#L330-L352)). Prediction: for measured d below T_act, (i) focus is on a background control while the dialog is shown for about T_act − d ms (**APG FAIL, timing-qualified**), and (ii) after Escape, focus returns to that background control, not to the invoker (**APG FAIL, timing-dependent**). For d ≥ T_act plus one task: PASS. Escape at d < T_act closes the dialog before any focus move: PASS.
  **Falsified if** a Tab at d = 0, 50 or 100 ms never reaches a background element, or if focus returns to the invoker after it did.
- **Confirm (first, middle, last, only file):** Files has no code that places focus after a deletion. On confirm the trap first returns focus to the invoker, then the row is removed after the WebDAV request. Two outcomes, both pre-classified:
  1. the row element is removed → `body` → **APG FAIL** (predicted);
  2. the virtual list reuses the element for the next item (H7) → focus lands "on the next row" by accident → acceptable under §4 → PASS, with an H7 observation (no focus event, the descriptor's name changes).

  The prediction is outcome 1. The row key in the virtual list was not read. The only-file subfolder (empty afterwards) has the same prediction.

### FM-07: account editing with the password prompt (34, 35)

Chain: `EditUserDialog` (Vue 2 `NcDialog` 8.42.0; `:noClose="saving"` L12, form `:inert="saving"` L18, Save only `aria-disabled` L34) → Save → `confirmPassword()` ([L119](https://github.com/nextcloud/server/blob/v35.0.3/apps/settings/src/components/Users/EditUserDialog.vue#L119)) → `spawnDialog(PasswordDialog)` ([password-confirmation.ts v6.2.1 L92-L104](https://github.com/nextcloud-libraries/nextcloud-password-confirmation/blob/v6.2.1/src/password-confirmation.ts#L92-L104)) → `NcDialog` → `NcModal` **9.13.1**. The 9.13.1 → 9.14.1 diff of `NcModal` changes no focus logic.

**D10 trigger.** The prompt appears only if more than 30 minutes have passed since the session's last login or confirmation ([is-required.ts L18-L31](https://github.com/nextcloud-libraries/nextcloud-password-confirmation/blob/v6.2.1/src/is-required.ts#L18-L31)). A successful confirmation resets that clock ([password-confirmation.ts L80, L245](https://github.com/nextcloud-libraries/nextcloud-password-confirmation/blob/v6.2.1/src/password-confirmation.ts#L245)). Consequences:

- FM-07 must not renew the `focus-admin` session through the UI login (the harness does this by default; it needs a switch).
- Order the steps: every Cancel, Escape and wrong-password case first, the correct password last. **Each correct-password run costs a new 30-minute wait.** Three runs of step 5 take at least 1.5 hours; ten re-runs, 5 hours.

Predictions:

1. **Mount handover (H5).** `PasswordDialog` focuses its field in `onMounted` ([PasswordDialog.vue L31, L95-L97](https://github.com/nextcloud-libraries/nextcloud-password-confirmation/blob/v6.2.1/src/components/PasswordDialog.vue#L95-L97)), about 250 ms before its own trap starts. At that moment the edit dialog's 7.8.0 trap is still the active one, so it pulls focus back to its most recently focused node (Save). At T_act the prompt's trap records Save as its return target, pauses the 7.8.0 trap and moves focus into the prompt. Expected: a focusin on the field, then on Save in the same task, then back into the prompt about 250 ms later. **UX observation** (outside the top modal while entering). *Assumes 7.8.0's `checkFocusIn` matches 8.2.4.* **Falsified if** the field keeps focus from mount with no bounce.
2. **Escape at d ∈ {0, 100, 250} ms** (before T_act): the prompt ignores it (its trap is not on top, [NcModal.vue L245-L250](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L245-L250)). The edit dialog's own handler sees its trap on top but cannot close (`noClose`). Nothing closes: **UX** (§4 nested rule). **Falsified if** the edit dialog closes (that would be **APG FAIL**), or the prompt closes at d = 0.
3. **Escape after both are stable:** only the prompt closes. Focus returns to Save, which stays focusable because it is only `aria-disabled`. **PASS.** **Falsified if** focus lands on `body` or the edit dialog closes.
4. **Cancel button:** as 3. **PASS.**
5. **Wrong password, then Cancel or Escape:** focus stays in the prompt after the error, then as 3. **PASS.**
6. **Correct password:** the prompt returns focus to Save, saving finishes and the edit dialog closes. Its 7.8.0 trap returns focus to whatever had focus when it activated. **Open:** how `UserList`/`UserRow` opens `EditUserDialog` (inline button or menu item) was not traced. If it is a `close-after-click` menu item, the v8 trap activates within a microtask of mount, likely **before** the menu closes, so the return target may be the removed menu item → `body` (**APG FAIL**) rather than Prediction A's mechanism. Classify by §4.
7. **Tab and Shift+Tab in the prompt:** contained (**PASS**). **Falsified if** Tab reaches the edit dialog.

**Cross-version stack risk:** the 8.2.4 trap pauses the 7.8.0 trap by calling its `_setPausedState` ([index.js L19-L35, L47-L58](https://github.com/focus-trap/focus-trap/blob/v8.2.4/index.js#L19-L58)). If 7.8.0 lacks it, activation throws, the prompt has no trap, and predictions 3 to 7 fail. A `TypeError` from focus-trap in the console at prompt activation is an **H5 lead**.

**33.0.11:** no `EditUserDialog`. Accounts are edited inline in `UserRow` (which calls `confirmPassword` 3 times), so there is no Vue 2 dialog under the prompt. **FM-07 is BLOCKED on 33** for the nested cases (workflow absent).

### FM-08: move or copy

Chain: [moveOrCopyAction.ts L279](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/actions/moveOrCopyAction.ts#L279) → [filepicker-builder.ts v8.0.0 L79](https://github.com/nextcloud-libraries/nextcloud-dialogs/blob/v8.0.0/lib/filepicker-builder.ts#L79) → `FilePicker` → `NcDialog` → `NcModal` 9.14.1.

- **Return target (Escape, Cancel, Copy):** Prediction A → `body`, **APG FAIL**. Same root cause as FM-06a; report once with both surfaces.
- **Move:** the row leaves the folder; focus is already `body` → **APG FAIL** under the removed-invoker rule; same root cause.
- **Initial focus:** the first tabbable element at T_act. The folder list loads asynchronously (`isLoading`, [FilePicker.vue L37-L44](https://github.com/nextcloud-libraries/nextcloud-dialogs/blob/v8.0.0/lib/components/FilePicker/FilePicker.vue#L37-L44)), but no code moves focus when it finishes. **No H12 late focus change predicted.** **Falsified if** the late-focus detector fires.
- **Containment after T_act:** **PASS.**

### FM-09: user status

`SetStatusModal` is an async component ([UserStatus.vue L59](https://github.com/nextcloud/server/blob/v35.0.3/apps/user_status/src/UserStatus.vue#L59)), so the first open waits for a chunk. `NcModal` is teleported to `body` (default `container: 'body'`, [NcModal.vue L119-L155, L432](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L432)). `setReturnFocus` returns `undefined` for the inline (Dashboard) button and the user-menu toggle otherwise ([SetStatusModal.vue L191-L196](https://github.com/nextcloud/server/blob/v35.0.3/apps/user_status/src/components/SetStatusModal.vue#L191-L196)).

- **Dashboard button, control (Escape or Cancel):** the button keeps focus until T_act and is recorded as the return target. **PASS.**
- **Dashboard H1-v9 sweep:** as FM-06b. Tab at d < T_act → background control becomes the return target → **APG FAIL, timing-dependent**. T_act is longer on the first open of a page (chunk load); bin by measured T_act.
- **After saving a new status:** the button's label changes. Prediction: the element is kept and only its text changes → **PASS**. **Falsified if** the `focused-removed` detector fires on it (H7).
- **From the user menu:** the entry uses `@click.stop` ([UserStatus.vue L8-L12](https://github.com/nextcloud/server/blob/v35.0.3/apps/user_status/src/UserStatus.vue#L8-L12)), so the header menu is not told about the click. The return target is explicit (the toggle), so Escape and Cancel **PASS** whatever happened to focus meanwhile (the server#43270 fix). **Open:** whether the 8.42.0 `NcHeaderMenu` puts a trap on `window._nc_focus_trap` (not read). If it does, and the menu is still open, then before T_act the top trap is the menu's: Escape closes the menu, not the dialog (UX, §4 nested rule), and after T_act the dialog pauses a 7.8.0 trap (mixed stack, D8 reachable).

### FM-10: unified search and custom date range

**Correction to plan §7.2:** the two traps are **not** from the same library version. Unified search calls `createFocusTrap` from the legacy build's hoisted **`focus-trap` 8.2.4** ([UnifiedSearchModal.vue L265, L945-L960](https://github.com/nextcloud/server/blob/v35.0.3/core/src/components/UnifiedSearch/UnifiedSearchModal.vue#L945-L960)). `CustomDateRangeModal` uses `NcModal` 8.42.0, which brings **7.8.0**. Both join `window._nc_focus_trap` (L958). This is a mixed focus-trap stack inside one Vue 2 app. **On 33 and 34, `UnifiedSearchModal` has no own trap** (0 `createFocusTrap` hits); FM-10 on those versions is exploratory, with no prediction.

On 35:

- **Escape in the date-range dialog** closes only that dialog: the search's handler stands aside while `showDateRangeModal` is true ([L903-L916](https://github.com/nextcloud/server/blob/v35.0.3/core/src/components/UnifiedSearch/UnifiedSearchModal.vue#L903-L916)), and the v8 modal's trap is on top. **PASS.**
- **Return target:** the dialog is opened from the Date filter menu's "Custom date range" choice ([L1338-L1340](https://github.com/nextcloud/server/blob/v35.0.3/core/src/components/UnifiedSearch/UnifiedSearchModal.vue#L1338-L1340)). No code returns focus to the Date filter trigger, and `CustomDateRangeModal` passes no `setReturnFocus`. Prediction: focus does **not** return to the Date filter trigger. It lands on `body` (**APG FAIL**, §4 menu rule) or on the search input through `focusSearchInput` ([L1184-L1196](https://github.com/nextcloud/server/blob/v35.0.3/core/src/components/UnifiedSearch/UnifiedSearchModal.vue#L1184-L1196), "used when a focused control unmounts"; **INCONCLUSIVE** under §4). **Falsified if** focus returns to the Date filter trigger.
- **Second Escape** closes search; its trap returns focus to the element focused before search opened. **PASS.**
- **Results navigation:** a combobox with `aria-activedescendant` (UnifiedSearchInput.vue L45). DOM focus stays in the input. Observation only (§4).

### FM-11: quick probes

| # | Probe | Source | Prediction | Falsified if |
|---|---|---|---|---|
| 1 | New → New folder | [newNodeDialog.ts L44](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/utils/newNodeDialog.ts#L44) (8.42.0 `spawnDialog`, Vue 2), `NewNodeDialog.vue` L127-L138 focuses the name input | Initial focus in the name input (PASS). Return target: the v8 trap activates within a microtask, probably before the "New" menu closes, so it records the menu item → **`body`, APG FAIL** (server#43659 regression check) | Focus returns to the "New" button |
| 2 | Rename, then Escape | `FileEntryName.vue` L18 (`autofocus`), two `.focus()` calls; rename dialogs in `renaming.ts` L178/L193 | No dialog. **Open:** where focus goes when the input unmounts. UX observation | – |
| 3 | Row actions menu open/close | `NcActions` Escape → `closeMenu()` with `returnFocus = true` ([NcActions.vue L1629-L1636](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcActions/NcActions.vue#L1629-L1636)) | Focus returns to the trigger. **PASS** | Focus not on the trigger |
| 4 | Details sidebar | not read | Exploratory, no prediction | – |
| 5 | App menu | Explicit `setReturnFocus` ([AppMenu.vue L15, L310](https://github.com/nextcloud/server/blob/v35.0.3/core/src/components/AppMenu.vue#L310); [AppMenuActions.vue L93, L143, L276](https://github.com/nextcloud/server/blob/v35.0.3/core/src/components/AppMenuActions.vue#L93)) | **PASS** | Focus not on the menu trigger |

## 4. Root-cause families, for Phase 7

Deduplicate by these, not by surface.

| Family | Mechanism | Surfaces | Prior art to check first |
|---|---|---|---|
| **A** | A `close-after-click` menu item closes without returning focus, then a v9 dialog records `activeElement` only after its 250 ms fade | FM-06a, FM-08 (and the optional warning-off variant) | server#43270 (same symptom, fixed for user status alone by an explicit `setReturnFocus`); NcActions' comment about "auto set return focus" ([L1431-L1433](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcActions/NcActions.vue#L1431-L1433)); no such mechanism in `NcModal` 9.14.1's trap options |
| **A′** | A v8 dialog opened from a menu item records the item before it is removed | FM-11.1, FM-10 return target, possibly FM-07 step 6 | server#43659 |
| **B** | v9 trap activates only after the fade, so early Tab escapes and corrupts the return target (H1-v9) | FM-06b sweep, FM-09 sweep | Vue PR #9067 (does not change activation time) |
| **C** | The Delete hotkey acts on the active row, not the focused one | FM-06b | – |
| **D** | Mixed focus-trap versions on one stack | FM-07 (7.8.0 + 9.13.1's 8.2.x), FM-10 on 35 (7.8.0 + 8.2.4), FM-09 menu (if the header menu traps) | vue#8723 |

## 5. Vue 3 runtime detection

*Written after the browser probe.* Probe: [tests/fm/fm05-vue3-detect.spec.ts](../tests/fm/fm05-vue3-detect.spec.ts), 35.0.3, Chromium, user `focus`. Runs r01 to r03 in `results/raw/35/chromium/no-preference/FM-05/vue3-detect/`. The first attempt is in `results/superseded/phase2b-tab-in-menu/`; it was BLOCKED because Tab closes the row menu (see L2). This is not a discovery case, and its focus data is not classified.

**Outcome: settled, with a tracer fix.**

| Dialog | How it is mounted | What the element carries | Tracer before the fix (r01) | Tracer after the fix (r03) |
|---|---|---|---|---|
| User status, from the user menu (`#user_status-dialog`) | v9 `NcModal` teleported to `body` | No `__vue__`, no `__vueParentComponent`, no ancestor with `__vue_app__` or `data-v-app`. **Vue 3.5 internal symbols `_vod`, `_vtc`, `_enterCb`.** | `method: "none"` | `vue3-symbols (_vod,_vtc,_enterCb)`, version `null` |
| Viewer ("todo.txt") | Vue 2 | `__vue__` | `__vue__`, 2.7.16 | unchanged |

- **Fix** (`tests/support/tracer.ts`, `vueInfo`): fall back to Vue 3's internal Symbol keys. Vue 2.7 uses string keys for the same things, so the symbols are unambiguous. The element's own Vue 3 symbols take precedence over a Vue 2 ancestor, because Vue 3 apps are mounted inside Vue 2 DOM (the user-status menu entry lives inside the Vue 2 header `ul`). This changes the harness content hash; see `results/environment.json`.
- **Rule from now on:** runtime detection gives the Vue **major** version of every dialog. For teleported v9 dialogs, the exact version comes from the lockfiles and bundle licences (Phase 1). For `spawnDialog` dialogs, the Teleport is disabled and the container carries `data-v-app` and `__vue_app__` ([spawnDialog L56-L79](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/functions/dialog/index.ts#L56-L79)), so the tracer's existing rule should also give the exact version. That is from source only; no `spawnDialog` dialog was reached in this phase (see L1).
- **Vue 3 apps on the Files page** (`[data-v-app]`): notifications, the user-status menu entry, FilesRecommendations, the Viewer component and one unnamed app, all **3.5.44** (the root build). The nested 3.5.45 copies were not observed.
- **Trap stack** with the user-status dialog stable: 1, its own trap. At that point the header menu had no trap on `window._nc_focus_trap`. Whether it has one during the opening window (FM-09 open question) is still open.

### Incidental observations (n = 2, not results, not classified)

- **L1. Enter on a row menu item did not activate it.** In r01 and r03, ArrowDown reached the focused menu item "Delete folder" on a folder row, and Enter was pressed. No confirmation appeared and nothing was deleted: the seed exit check afterwards shows the same root listing, `focus-fixtures` and an empty trash on all three versions. Instead, **the Viewer opened for `todo.txt`, a different file**. Likely cause, from source and not traced: Files registers a document-level `useHotKey('Enter', this.triggerDefaultAction)` for rows ([FileEntry.vue L280](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FileEntry.vue#L280)), which may act on the active row and stop the event before the menu item gets it.
  - Prediction A (FM-06a, FM-08) starts from the menu item's click. If Enter cannot activate menu items, Phase 5 must also try Space, and record what Enter does.
  - **Proposed pre-registered classification** (for the owner to accept before Phase 5): if Enter on a focused menu item runs a different action (here, opening another file) while Space runs the right one, it is a flagged UX observation. If no key activates the item, it is a WCAG 2.1.1 FAIL.
- **L2. Row menus need arrow keys.** The row menu is a `role="menu"` `NcActions`: Tab closes it and moves on ([NcActions.vue L1564-L1576](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcActions/NcActions.vue#L1564-L1576)), and items are reached with the arrow keys. `tabTo` cannot reach menu items. The probe's `arrowTo` helper must move into `harness.ts` and be made reliable first: in r02 it did not reach "Delete" (BLOCKED), probably because the first "Actions" button reached by Tab was not the same row in every run.

## 6. For the spike owner's review

See `STATE.md`, "Phase 2b results".
