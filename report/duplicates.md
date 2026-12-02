# Duplicate search

Step 1.5 (pre-check), 2026-11-30. Step 3 extends this file with the full search (server#58380 and its links, more queries per root cause).

**Final status (step 3, 2026-11-30): A RELATED, L1 RELATED, L2 NOVEL.** No lead is DUPLICATE, REGRESSION or FIXED-UPSTREAM-UNRELEASED. Reasoning: [Final status](#final-status). The pre-check below is kept as written; where it differs, the step 3 sections apply.

Repositories: `nextcloud/server`, `nextcloud-libraries/nextcloud-vue`, `nextcloud-libraries/nextcloud-dialogs` (it ships the file picker). For the L1 mechanism, also `vueuse/vueuse`. All searches cover open and closed issues and pull requests (`gh search issues --include-prs`). Raw results: [duplicates-raw/](duplicates-raw/).

## Result of the pre-check

| Lead | Pre-check status | Closest prior art | Why it is not a duplicate |
|---|---|---|---|
| **A.** Focus goes to `body` after a dialog opened from a Files row menu closes (FM-08, Move or copy) | **RELATED; no duplicate found** | [server#43270](https://github.com/nextcloud/server/issues/43270) (closed 2024-02-02): "Focus is lost to body when closing user status modal" opened from the user menu. Same symptom and mechanism, fixed for that surface only by passing `setReturnFocus` ([vue#5025](https://github.com/nextcloud-libraries/nextcloud-vue/pull/5025) added the prop). [vue#3030](https://github.com/nextcloud-libraries/nextcloud-vue/pull/3030) (merged 2022): `close-after-click` intentionally does not return focus, so the app can focus something else. | The fix for #43270 lives in `user_status`. Files' Move or copy action and `@nextcloud/dialogs` pass no return target, and no issue or PR covers a Files row menu or the file picker. Step 3 decides between RELATED and NOVEL, with the reasoning written out. |
| **L1.** Enter runs the active file's default action instead of the focused control's | **RELATED; no duplicate found** | [vue#9164](https://github.com/nextcloud-libraries/nextcloud-vue/issues/9164) (open): `useHotKey` registers in the capture phase because vueuse passes `passive` as `addEventListener`'s third argument ([vueuse#5620](https://github.com/vueuse/vueuse/issues/5620) open, fix [vueuse#5621](https://github.com/vueuse/vueuse/pull/5621) open). The reported surface is NcModal's Escape. [server#28942](https://github.com/nextcloud/server/issues/28942) (open since 2021): arrow keys in the sidebar also move through the file list. [server#57352](https://github.com/nextcloud/server/pull/57352) (merged 2026-01-16): "properly handle the active node also when navigating using keyboard". | The capture-phase registration is tracked, but not Files' Enter hotkey acting on the active row while another control has focus. Reasoned, to be checked in step 3: `triggerDefaultAction` calls `preventDefault()`, which cancels the focused control's activation even from the bubble phase, so fixing vueuse alone would not fix L1. #28942 is the same family (Files list hotkeys not scoped to focus), with another key and surface. |
| **L2.** Escape does not close the Move or copy picker while focus is in its filter field | **No duplicate found** | [vue#9014](https://github.com/nextcloud-libraries/nextcloud-vue/pull/9014) and [vue#9068](https://github.com/nextcloud-libraries/nextcloud-vue/pull/9068) (merged October 2026) add `useHotKey`'s `allowInInput` option. [vue#9164](https://github.com/nextcloud-libraries/nextcloud-vue/issues/9164) notes in passing that "inputs and editable text are not affected, because `useHotKey` ignores those targets". | Mechanism from source: NcModal 9.14.1 registers Escape with `useHotKey('Escape', …, { allowInModal: true })` ([L245-L251](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L245-L251)), without `allowInInput`, so Escape in a text field is ignored. Unchanged on `main` (checked 2026-11-30), so not FIXED-UPSTREAM-UNRELEASED; 9.12.0 already used `useHotKey` for Escape. No issue reports the symptom. |

**Decision (plan step 1.5):** not every lead is DUPLICATE, so the spike continues with step 2 for A, L1 and L2.

## Hits examined in detail

| Hit | Lead | State | Relevance |
|---|---|---|---|
| [server#43270](https://github.com/nextcloud/server/issues/43270) | A | closed 2024-02-02 | Same symptom and mechanism on the user-status dialog; fixed per surface |
| [vue#3030](https://github.com/nextcloud-libraries/nextcloud-vue/pull/3030) | A | merged 2022-08-17 | Design decision: no return focus after `close-after-click` |
| [vue#5025](https://github.com/nextcloud-libraries/nextcloud-vue/pull/5025) | A | merged 2024-01-04 | Adds NcModal's return-focus prop, for server#41878 (Photos album dialog) |
| [vue#5155](https://github.com/nextcloud-libraries/nextcloud-vue/pull/5155), [vue#7415](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7415) | A | merged 2025-08-29; backport open | NcPopover returns focus to its trigger on close; explicitly not for NcActions ("custom focus control"). Not the dialog case |
| [vue#5141](https://github.com/nextcloud-libraries/nextcloud-vue/issues/5141) | A | closed | NcEmojiPicker loses focus after close; other component |
| [server#41877](https://github.com/nextcloud/server/issues/41877) | A | closed 2024-02-09 | BITV: "Details" from the Actions menu moves focus to the next row instead of the sidebar; another action, same menu family |
| [vue#9164](https://github.com/nextcloud-libraries/nextcloud-vue/issues/9164) | L1, L2 | open, 0 comments | Capture-phase `useHotKey`; also states that inputs are ignored |
| [vueuse#5620](https://github.com/vueuse/vueuse/issues/5620), [vueuse#5621](https://github.com/vueuse/vueuse/pull/5621) | L1 | both open | Upstream bug and fix for the capture registration |
| [server#28942](https://github.com/nextcloud/server/issues/28942) | L1 | open | Files' arrow keys act on the list while focus is in the sidebar |
| [server#57352](https://github.com/nextcloud/server/pull/57352) | L1 | merged 2026-01-16 | Active node handled on keyboard navigation; possible origin of the current behaviour; step 3 checks it |
| [server#11621](https://github.com/nextcloud/server/issues/11621) | L2 | closed 2021-06-09 | Feature request for filtering in the old move/copy picker; not the defect |
| [vue#9014](https://github.com/nextcloud-libraries/nextcloud-vue/pull/9014), [vue#9068](https://github.com/nextcloud-libraries/nextcloud-vue/pull/9068) | L2 | merged | `allowInInput` option exists (for nextcloud/calendar#8987); NcModal does not use it |

The other hits whose titles matched a lead's keywords are listed under each query below. They were judged by title: other components, other keys, or old audit items with fixes.

## Queries

Round 1 used three to five terms per query. GitHub requires every term to match, so nearly all of them returned 0. A control query ("keyboard focus", 54 hits in `nextcloud/server`) showed that the tool worked. Rounds 2 and 3 use one or two terms. "By title" counts the hits whose titles matched the lead's keywords after removing dependency, translation and CI noise; those hits are listed.

### Round 1

| Lead | Repository | Query | Hits | By title |
|---|---|---|---|---|
| A | server | move or copy focus | 0 | 0 |
| A | server | focus lost after closing dialog | 0 | 0 |
| A | server | return focus action menu dialog | 0 | 0 |
| A | server | file picker keyboard focus | 0 | 0 |
| A | server | focus body after dialog | 0 | 0 |
| A | nextcloud-vue | close-after-click focus | 0 | 0 |
| A | nextcloud-vue | closeAfterClick return focus | 0 | 0 |
| A | nextcloud-vue | NcModal return focus | 0 | 0 |
| A | nextcloud-vue | focus trap returnFocus menu | 0 | 0 |
| A | nextcloud-dialogs | focus | 15 | 2 |
| L1 | server | enter key opens file | 0 | 0 |
| L1 | server | enter opens wrong file | 0 | 0 |
| L1 | server | arrow keys active file | 0 | 0 |
| L1 | server | keyboard shortcut enter | 0 | 0 |
| L1 | server | hotkey enter action menu | 0 | 0 |
| L1 | nextcloud-vue | useHotKey enter | 0 | 0 |
| L1 | nextcloud-vue | useHotKey capture | 0 | 0 |
| L1 | nextcloud-vue | onKeyStroke passive | 0 | 0 |
| L2 | nextcloud-dialogs | escape | 15 | 0 |
| L2 | nextcloud-dialogs | filter file picker keyboard | 0 | 0 |
| L2 | server | escape move or copy | 0 | 0 |
| L2 | server | escape file picker | 0 | 0 |
| L2 | nextcloud-vue | NcDialog escape input | 0 | 0 |
| L2 | nextcloud-vue | escape text field modal close | 0 | 0 |

- **A, nextcloud-dialogs, "focus":** [#2611](https://github.com/nextcloud-libraries/nextcloud-dialogs/pull/2611) fix(dav): keep the latest FilePicker destination (merged); [#2557](https://github.com/nextcloud-libraries/nextcloud-dialogs/pull/2557) feat(toast): pause auto-dismiss on interaction, reach the stack with F6, respect (closed)

### Round 2

| Lead | Repository | Query | Hits | By title |
|---|---|---|---|---|
| A | server | return focus | 11 | 2 |
| A | server | restore focus | 2 | 0 |
| A | server | focus lost | 1 | 1 |
| A | server | keyboard focus | 54 | 35 |
| A | server | focus trap | 60 | 4 |
| A | nextcloud-vue | returnFocus | 1 | 1 |
| A | nextcloud-vue | return focus | 22 | 13 |
| A | nextcloud-vue | closeAfterClick | 1 | 0 |
| A | nextcloud-vue | setReturnFocus | 9 | 6 |
| A | nextcloud-dialogs | FilePicker focus | 0 | 0 |
| A | nextcloud-dialogs | keyboard | 12 | 5 |
| L1 | server | hotkey | 40 | 16 |
| L1 | server | keyboard shortcut | 40 | 14 |
| L1 | server | Enter key | 40 | 14 |
| L1 | server | arrow keys | 50 | 11 |
| L1 | nextcloud-vue | useHotKey | 40 | 24 |
| L2 | nextcloud-dialogs | FilePicker escape | 0 | 0 |
| L2 | nextcloud-dialogs | filter | 60 | 2 |
| L2 | nextcloud-vue | Escape NcDialog | 0 | 0 |
| L2 | nextcloud-vue | Escape key | 6 | 1 |
| L2 | server | Escape key | 3 | 0 |

- **A, server, "return focus":** [#43155](https://github.com/nextcloud/server/pull/43155) [stable28] fix(files_sharing): Return focus to trigger element on sharing detail (merged); [#43137](https://github.com/nextcloud/server/pull/43137) fix(files_sharing): Return focus to trigger element on sharing details close (merged)
- **A, server, "focus lost":** [#39909](https://github.com/nextcloud/server/pull/39909) fix(settings): focus lost on selects in users settings (merged)
- **A, server, "keyboard focus":** [#62249](https://github.com/nextcloud/server/issues/62249) [accessibility] after selecting files: actions hide table headers (closed); [#42264](https://github.com/nextcloud/server/issues/42264) 9.2.4.7/10.1 When the toggle buttons (see screenshot) receive keyboard focus, th (closed); [#41877](https://github.com/nextcloud/server/issues/41877) [BITV] 9.2.4.3/3.3 - When opening the "Details" section through the "Actions" me (closed); [#41878](https://github.com/nextcloud/server/issues/41878) [BITV] 9.2.4.3/4.2 - When the "Create new album" dialog is closed using the "Clo (closed); [#41876](https://github.com/nextcloud/server/issues/41876) [BITV] 9.2.4.3/3.2 - When the "New folder" menu item is activated, a new row is  (closed); [#41875](https://github.com/nextcloud/server/issues/41875) [BITV] 9.2.4.3/3.1 - Note: When the Settings menu is open, it is only possible t (closed); [#41863](https://github.com/nextcloud/server/issues/41863) [BITV] 9.2.1.1/4.1 - Most of the elements of the image editor are neither keyboa (closed); [#42224](https://github.com/nextcloud/server/issues/42224) 9.2.4.3/11.2 When the "New folder" menu item is activated, a new row is created  (closed); [#42223](https://github.com/nextcloud/server/issues/42223) 9.2.4.3/3.2 When the "New folder" menu item is activated, a new row is created i (closed); [#42225](https://github.com/nextcloud/server/issues/42225) 9.2.4.7/3.1 In the "Details" section under the "Activity" tab, it is possible to (closed); [#42226](https://github.com/nextcloud/server/issues/42226) 9.2.4.7/11.1 In the "Details" section under the "Activity" tab, it is possible t (closed); [#41839](https://github.com/nextcloud/server/issues/41839) [BITV] 9.1.3.2/3.1 - Mobile (responsive) view - After the menu button receives f (closed); [#40706](https://github.com/nextcloud/server/issues/40706) [BITV]: Contrast of focused checkbox is not enough  (closed); [#37015](https://github.com/nextcloud/server/issues/37015) [BITV] 9.2.4.7/6.2 - Selected list items in combo boxes receive a poorly recogni (closed); [#39926](https://github.com/nextcloud/server/issues/39926) [BITV] Increase contrast on focus state of "Status Message"  (closed); [#36989](https://github.com/nextcloud/server/issues/36989) [BITV] 9.2.4.3/3.3 - When the menu "Actions" is open, it is still possible to na (closed); [#37016](https://github.com/nextcloud/server/issues/37016) [BITV] 9.2.4.7/7.1 - "Copy" buttons in the table do not receive a visible keyboa (closed); [#37014](https://github.com/nextcloud/server/issues/37014) [BITV] 9.2.4.7/6.1 - The "Change scope..." buttons receive keyboard focus, but i (closed); [#36987](https://github.com/nextcloud/server/issues/36987) [BITV] 9.2.1.2/8.1 - When using keyboard navigation to go forward, the keyboard  (closed); [#36988](https://github.com/nextcloud/server/issues/36988) [BITV] 9.2.4.3/3.2 - When the menu "New file/folder menu" is open, it is still p (closed); [#37011](https://github.com/nextcloud/server/issues/37011) [BITV] 9.2.4.7/2.2 - "Online status" dialog - The focus on the first (selected)  (closed); [#36997](https://github.com/nextcloud/server/issues/36997) [BITV] 9.2.4.3/8.4 - It is recommended to keep the "submit" element visible, as  (closed); [#38528](https://github.com/nextcloud/server/pull/38528) Prevent keyboard enter on sharing dialog (closed); [#37012](https://github.com/nextcloud/server/issues/37012) [BITV] 9.2.4.7/3.1 - The "Details" section / "Sharing" tab - The list items with (closed); [#36985](https://github.com/nextcloud/server/issues/36985) [BITV] 9.2.1.1/7.3 - The button to open the "Log Levels" menu is not keyboard fo (closed); [#39402](https://github.com/nextcloud/server/pull/39402) enh(a11y): User management settings dialog (merged); [#31664](https://github.com/nextcloud/server/pull/31664) keyboard focus on login input fields (merged); [#35090](https://github.com/nextcloud/server/pull/35090) Close global search menu when keyboard focus leaves (merged); [#35233](https://github.com/nextcloud/server/pull/35233) [stable25] Close global search menu when keyboard focus leaves (merged); [#36712](https://github.com/nextcloud/server/issues/36712) [BITV] 9.2.4.3/3.1 - Settings menu - When the menu is open, it is still possible (closed); [#36111](https://github.com/nextcloud/server/issues/36111) [BITV] Share link row should be fully focusable / clickable to open menu (closed); [#35201](https://github.com/nextcloud/server/issues/35201) [BITV] Focused item overlaps neighbor elements with text and border (closed); [#33743](https://github.com/nextcloud/server/issues/33743) [BITV] Menus must be focus trapped (closed); [#31659](https://github.com/nextcloud/server/pull/31659) Fix/232/keyboard focus (closed); [#9224](https://github.com/nextcloud/server/pull/9224) Add labels for Contacts menu and Settings, thanks to @MarcoZehe (merged)
- **A, server, "focus trap":** [#52872](https://github.com/nextcloud/server/issues/52872) [Bug]: js error from "confirm your password" dialog (open); [#59948](https://github.com/nextcloud/server/issues/59948) App navigation: waffle menu and header layout (closed); [#60180](https://github.com/nextcloud/server/pull/60180) feat(core): app menu waffle launcher (merged); [#39098](https://github.com/nextcloud/server/pull/39098) Add tabbing for files actions menu (closed)
- **A, nextcloud-vue, "returnFocus":** [#3028](https://github.com/nextcloud-libraries/nextcloud-vue/pull/3028) 🩹 enhance actions focus trap (closed)
- **A, nextcloud-vue, "return focus":** [#7415](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7415) feat(NcPopover): auto return focus to trigger button on close (open); [#7587](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7587) feat(NcModal): expose `initialFocus` prop for focus-trap options (closed); [#5155](https://github.com/nextcloud-libraries/nextcloud-vue/pull/5155) feat(NcPopover): auto return focus to trigger button on close (merged); [#6652](https://github.com/nextcloud-libraries/nextcloud-vue/pull/6652) fix(NcEmojiPicker): return focus steals actual focus (merged); [#6655](https://github.com/nextcloud-libraries/nextcloud-vue/pull/6655) [next] fix(NcEmojiPicker): return focus steals actual focus (merged); [#6342](https://github.com/nextcloud-libraries/nextcloud-vue/pull/6342) fix(NcPopover): emit `after-show` after `focus-trap` init to correctly return fo (merged); [#6511](https://github.com/nextcloud-libraries/nextcloud-vue/pull/6511) [next] fix(NcPopover): emit `after-show` after `focus-trap` init to correctly re (merged); [#6466](https://github.com/nextcloud-libraries/nextcloud-vue/pull/6466) fix(NcEmojiPicker): arrow navigation (merged); [#5833](https://github.com/nextcloud-libraries/nextcloud-vue/pull/5833) fix(NcAppSidebar): manage focus only after transition has finished (merged); [#5219](https://github.com/nextcloud-libraries/nextcloud-vue/pull/5219) fix(NcAppSidebar): move focus to sidebar on open and auto return focus on close (merged); [#5025](https://github.com/nextcloud-libraries/nextcloud-vue/pull/5025) feat(NcModal): Set return focus element on focus trap deactivation (merged); [#3030](https://github.com/nextcloud-libraries/nextcloud-vue/pull/3030) Don't return focus after close-after-click (merged); [#3024](https://github.com/nextcloud-libraries/nextcloud-vue/pull/3024) Don't return focus to initial element for Actions (closed)
- **A, nextcloud-vue, "setReturnFocus":** [#7587](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7587) feat(NcModal): expose `initialFocus` prop for focus-trap options (closed); [#5155](https://github.com/nextcloud-libraries/nextcloud-vue/pull/5155) feat(NcPopover): auto return focus to trigger button on close (merged); [#6342](https://github.com/nextcloud-libraries/nextcloud-vue/pull/6342) fix(NcPopover): emit `after-show` after `focus-trap` init to correctly return fo (merged); [#3761](https://github.com/nextcloud-libraries/nextcloud-vue/pull/3761) NcPopover: Fix `setReturnFocus` property (merged); [#3803](https://github.com/nextcloud-libraries/nextcloud-vue/pull/3803) Fix prop type check for NcPopover setReturnFocus (merged); [#3801](https://github.com/nextcloud-libraries/nextcloud-vue/issues/3801) NcActions passes invalid type to NcPopover prop setReturnFocus (closed)
- **A, nextcloud-dialogs, "keyboard":** [#2557](https://github.com/nextcloud-libraries/nextcloud-dialogs/pull/2557) feat(toast): pause auto-dismiss on interaction, reach the stack with F6, respect (closed); [#2312](https://github.com/nextcloud-libraries/nextcloud-dialogs/issues/2312) FilePicker performance degradation with large folder hierarchies due to missing  (closed); [#1192](https://github.com/nextcloud-libraries/nextcloud-dialogs/pull/1192) fix(FilePicker): Stop click event on checkbox column to allow multiselect (merged); [#954](https://github.com/nextcloud-libraries/nextcloud-dialogs/pull/954) [stable4] Fix FilePicker keyboard handling (merged); [#934](https://github.com/nextcloud-libraries/nextcloud-dialogs/pull/934) fix(FilePicker): Fix selecting rows using the keyboard (merged)
- **L1, server, "hotkey":** [#66112](https://github.com/nextcloud/server/pull/66112) fix(files): open file actions menu with hotkey on non-Latin layouts (open); [#65056](https://github.com/nextcloud/server/issues/65056) Files: file actions hotkey "A" does not work on non-Latin keyboard layouts (open); [#65057](https://github.com/nextcloud/server/issues/65057) Files: add a keyboard shortcut to reload the current directory (open); [#62278](https://github.com/nextcloud/server/issues/62278) Do not delete current folder when using delete hotkey in files and no files are  (open); [#64294](https://github.com/nextcloud/server/pull/64294) fix(files): Show confirmation dialog on delete hotkey press (merged); [#64357](https://github.com/nextcloud/server/pull/64357) [stable35] fix(files): Show confirmation dialog on delete hotkey press (merged); [#52380](https://github.com/nextcloud/server/issues/52380) [Bug]: The hotkeys Middle-Click and Ctrl + Left-Click not open File/Folder in ne (closed); [#64359](https://github.com/nextcloud/server/pull/64359) [stable34] fix(files): Show confirmation dialog on delete hotkey press (merged); [#64358](https://github.com/nextcloud/server/pull/64358) [stable33] fix(files): Show confirmation dialog on delete hotkey press (merged); [#62367](https://github.com/nextcloud/server/pull/62367) fix: allow Enter on public share Download link (merged); [#57352](https://github.com/nextcloud/server/pull/57352) fix(files): properly handle currently active node and files action hotkeys (merged); [#56377](https://github.com/nextcloud/server/pull/56377) refactor(files): move hotkeys in app settings to new `NcAppSettingsShortcutsSect (merged); [#56413](https://github.com/nextcloud/server/pull/56413) [stable32] refactor(files): move hotkeys in app settings to new `NcAppSettingsSh (merged); [#53437](https://github.com/nextcloud/server/pull/53437) refactor(files): move hotkey handling to composable (merged); [#51400](https://github.com/nextcloud/server/pull/51400) test: speed up hotkey tests by 2.4s (merged); [#49432](https://github.com/nextcloud/server/pull/49432) feat(files): add keyboard shortcuts (merged)
- **L1, server, "keyboard shortcut":** [#65057](https://github.com/nextcloud/server/issues/65057) Files: add a keyboard shortcut to reload the current directory (open); [#54505](https://github.com/nextcloud/server/issues/54505) Files Keyboard Shortcut for item with mouse over (open); [#57083](https://github.com/nextcloud/server/issues/57083) [Bug]: NcAppSettingsShortcutsSection name translation is missing (closed); [#19406](https://github.com/nextcloud/server/issues/19406) Enable using the NextCloud apps as apps via Google Chrome shortcuts (closed); [#49432](https://github.com/nextcloud/server/pull/49432) feat(files): add keyboard shortcuts (merged); [#1444](https://github.com/nextcloud/server/issues/1444) Keyboard shortcut support (closed); [#30484](https://github.com/nextcloud/server/issues/30484) Keyboard shortcuts for common actions in Files (closed); [#40275](https://github.com/nextcloud/server/pull/40275) change order of keyboard shortcuts settings to be at the end (merged); [#16418](https://github.com/nextcloud/server/issues/16418) Files navigation using keyboard (+shortcuts) (closed); [#1905](https://github.com/nextcloud/server/issues/1905) New folder creation flow: descend into newly created folder by clicking enter ag (closed); [#9994](https://github.com/nextcloud/server/issues/9994) Keyboard accessibility (closed); [#4183](https://github.com/nextcloud/server/pull/4183) Add CSS for styling of keyboard shortcuts view (merged); [#4257](https://github.com/nextcloud/server/pull/4257) [stable11] Add CSS for styling of keyboard shortcuts view (closed); [#4258](https://github.com/nextcloud/server/pull/4258) [stable10] Add CSS for styling of keyboard shortcuts view (closed)
- **L1, server, "Enter key":** [#39112](https://github.com/nextcloud/server/issues/39112) [Bug]: User management: mail, password change is not saved until after pressing  (closed); [#45815](https://github.com/nextcloud/server/issues/45815) [Bug]: Enter key inside setup password field shows the password (closed); [#47320](https://github.com/nextcloud/server/issues/47320) new file > choose template: enter key closes dialogue instead of opening new doc (closed); [#11621](https://github.com/nextcloud/server/issues/11621) Move/copy target selection, filter as you type and keyboard events (closed); [#37732](https://github.com/nextcloud/server/issues/37732) Permit use of <enter> key when creating new document (without template) to avoid (closed); [#38527](https://github.com/nextcloud/server/issues/38527) Disable keyboard ENTER key on share input box (closed); [#38528](https://github.com/nextcloud/server/pull/38528) Prevent keyboard enter on sharing dialog (closed); [#34912](https://github.com/nextcloud/server/issues/34912) [Bug]: Cannot use enter key to confirm admin password prompt (closed); [#33711](https://github.com/nextcloud/server/issues/33711) [Bug]: Can't continue with the arrow on mobile browser on a password-protected s (closed); [#18273](https://github.com/nextcloud/server/issues/18273) [Transfer ownership] Hitting Enter after entering target user ID opens file pick (closed); [#8452](https://github.com/nextcloud/server/pull/8452) Descend into newly created folder by clicking enter again (merged); [#10582](https://github.com/nextcloud/server/pull/10582) Fix `this` context for enter-key handler on app tokens (merged); [#16921](https://github.com/nextcloud/server/pull/16921) [stable16] Ignore Enter key up event on menu button toggles (merged); [#16863](https://github.com/nextcloud/server/pull/16863) Ignore Enter key up event on menu button toggles (merged)
- **L1, server, "arrow keys":** [#28942](https://github.com/nextcloud/server/issues/28942) Arrow keys move focus in the sidebar and scroll to next/previous file (open); [#65305](https://github.com/nextcloud/server/issues/65305) [Bug]: Unified search results nest a link inside role="option" (axe nested-inter (open); [#64707](https://github.com/nextcloud/server/issues/64707) Date picker disappears when adjusting share expiration date with arrow keys (closed); [#56512](https://github.com/nextcloud/server/issues/56512) [Bug]: photos previews navigation with arrow keys doesn't work anymore (closed); [#54348](https://github.com/nextcloud/server/pull/54348) views/UnifiedSearch: trigger on `f` input rather than qwerty keycode (closed); [#50639](https://github.com/nextcloud/server/issues/50639) Enable Delete-Shortcut in Picture Viewer (closed); [#1444](https://github.com/nextcloud/server/issues/1444) Keyboard shortcut support (closed); [#42236](https://github.com/nextcloud/server/issues/42236) 9.4.1.2/6.3 "Change scope" menus - Alle menus have been implemented using the ar (closed); [#42229](https://github.com/nextcloud/server/issues/42229) 9.4.1.2/3.1 The "More apps" menu in the mobile (responsive) view has been implem (closed); [#42228](https://github.com/nextcloud/server/issues/42228) 9.4.1.2/2.2 The "Weather" menu (see screenhot) has been implemented using the ar (closed); [#42227](https://github.com/nextcloud/server/issues/42227) 9.4.1.2/2.1 The "More apps" menu in the mobile (responsive) view has been implem (closed)
- **L1, nextcloud-vue, "useHotKey":** [#9164](https://github.com/nextcloud-libraries/nextcloud-vue/issues/9164) NcModal: Escape closes the modal even when its content stops the key (open); [#6313](https://github.com/nextcloud-libraries/nextcloud-vue/issues/6313) Add global hotkey (shortcuts) management (open); [#9068](https://github.com/nextcloud-libraries/nextcloud-vue/pull/9068) [stable8] feat(useHotKey): add `allowInInput` option to allow hotkey while focus (merged); [#9014](https://github.com/nextcloud-libraries/nextcloud-vue/pull/9014) feat(useHotKey): add `allowInInput` option to allow hotkey while focus is on an  (merged); [#8902](https://github.com/nextcloud-libraries/nextcloud-vue/pull/8902) [stable8] feat(useHotKey): add new option `allowInModal` (merged); [#7514](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7514) refactor(NcModal): migrate to Typescript and script-setup + feat(useHotKey): add (merged); [#7972](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7972) refactor(useHotKey): modal visibility check using Array.from (merged); [#7966](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7966) fix(useHotKey): do not prevent hotkeys on hidden modal/dialog (merged); [#7971](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7971) [stable8] fix(useHotKey): do not prevent hotkeys on hidden modal/dialog (merged); [#7511](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7511) [stable8] fix(useHotKey): use correct callback type (merged); [#7505](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7505) fix(useHotKey): use correct callback type (merged); [#7633](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7633) feat: add `NcAppSettingsSectionShortcuts`, `NcHotkeyList` and `NcHotkey` (merged); [#7110](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7110) fix(useHotKey): try to derive latin keys from key codes of non-latin characters (merged); [#7147](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7147) [stable8] fix(useHotKey): try to derive latin keys from key codes of non-latin c (merged); [#6430](https://github.com/nextcloud-libraries/nextcloud-vue/pull/6430) refactor(useHotKey): migrate code to Typescript (merged); [#6911](https://github.com/nextcloud-libraries/nextcloud-vue/pull/6911) [stable8] refactor(useHotKey): migrate code to Typescript (merged); [#6548](https://github.com/nextcloud-libraries/nextcloud-vue/issues/6548) Uncaught TypeError: Cannot read properties of undefined (reading 'toLowerCase')  (closed); [#6301](https://github.com/nextcloud-libraries/nextcloud-vue/pull/6301) fix(useHotKey): allow hotkeys with implicit `SHIFT` and add `caseSensitive`, cus (merged); [#6403](https://github.com/nextcloud-libraries/nextcloud-vue/issues/6403) [NCRichContenteditable] Shortkeys not avoided (closed); [#6319](https://github.com/nextcloud-libraries/nextcloud-vue/pull/6319) [next] fix(useHotKey): allow hotkeys with implicit `SHIFT` and add `caseSensitiv (merged); [#5899](https://github.com/nextcloud-libraries/nextcloud-vue/pull/5899) feat(useHotKey): add composable for keyboard shortcuts (merged); [#5996](https://github.com/nextcloud-libraries/nextcloud-vue/pull/5996) [next] feat(useHotKey): add composable for keyboard shortcuts (merged); [#6021](https://github.com/nextcloud-libraries/nextcloud-vue/pull/6021) fix(useHotKey): respect press of MacOS Cmd key as Ctrl key (merged); [#6031](https://github.com/nextcloud-libraries/nextcloud-vue/pull/6031) [next] fix(useHotKey): respect press of MacOS Cmd key as Ctrl key (merged)
- **L2, nextcloud-dialogs, "filter":** [#2384](https://github.com/nextcloud-libraries/nextcloud-dialogs/pull/2384) fix(FilePicker): reset filter string when navigating (merged); [#2033](https://github.com/nextcloud-libraries/nextcloud-dialogs/pull/2033) feat(FilePicker): Improve pick and navigation logic to match user expectation (merged)
- **L2, nextcloud-vue, "Escape key":** [#4328](https://github.com/nextcloud-libraries/nextcloud-vue/issues/4328) Pressing Esc key on Link picker dialog closes the document (closed)

### Round 3

| Lead | Repository | Query | Hits | By title |
|---|---|---|---|---|
| L2 | nextcloud-vue | Escape input | 0 | 0 |
| L2 | nextcloud-vue | allowInInput | 4 | 2 |
| L2 | nextcloud-vue | escape modal close | 0 | 0 |
| L2 | nextcloud-dialogs | escape close | 0 | 0 |
| L2 | server | escape dialog close | 0 | 0 |
| L2 | server | escape password confirmation | 0 | 0 |
| L1 | server | enter default action | 0 | 0 |
| L1 | server | enter file action menu | 0 | 0 |
| L1 | server | active node keyboard | 0 | 0 |

- **L2, nextcloud-vue, "allowInInput":** [#9068](https://github.com/nextcloud-libraries/nextcloud-vue/pull/9068) [stable8] feat(useHotKey): add `allowInInput` option to allow hotkey while focus (merged); [#9014](https://github.com/nextcloud-libraries/nextcloud-vue/pull/9014) feat(useHotKey): add `allowInInput` option to allow hotkey while focus is on an  (merged)


---

# Step 3: full search (2026-11-30)

The pre-check above stays as written. This section adds server#58380 and its links, re-checks of the step 1.5 hits, a fourth round of queries aimed at the traced root causes, and the final status of each lead. Root causes with permalinks are in [notes/03-root-cause.md](../notes/03-root-cause.md).

## Final status

| Lead | Status | Reasoning |
|---|---|---|
| **A.** Focus goes to `body` after the Move or copy picker closes (Close button, Copy, Move) | **RELATED** (unchanged) | No issue or pull request reports focus loss after a dialog opened from a Files row menu, or after the file picker. [server#43270](https://github.com/nextcloud/server/issues/43270) has the same symptom and the same library mechanism on the user-status dialog. It was fixed in `user_status`, which passes `setReturnFocus`. By design ([vue#3030](https://github.com/nextcloud-libraries/nextcloud-vue/pull/3030)), the app handles focus after `close-after-click`. Files and `@nextcloud/dialogs` pass no return target, and the picker builder has no option for one. So the cause sits in a layer that nothing tracks. Reported upstream, this would be a new issue. |
| **L1.** Enter runs the active row's default action instead of the focused control's | **RELATED** (unchanged; the closest prior art is new) | [server#62245](https://github.com/nextcloud/server/issues/62245) (closed 2026-08-02) involved the same handler and the same symptom: Enter on a focused control was cancelled by Files' Enter hotkey. The cause was `prevent: true` on every Enter. The fix, [server#62367](https://github.com/nextcloud/server/pull/62367) with backports [#62769](https://github.com/nextcloud/server/pull/62769) (stable33) and [#62770](https://github.com/nextcloud/server/pull/62770) (stable34), is in all three tested versions. It limited the hotkey to an **active row** and kept that case on purpose; L1 is that case. Removing `prevent` also moved the listener into the capture phase, which links L1 to [vue#9164](https://github.com/nextcloud-libraries/nextcloud-vue/issues/9164) and [vueuse#5620](https://github.com/vueuse/vueuse/issues/5620). **Not a REGRESSION:** #62245's scenario has no active row, and the source at all three tags guards it with `isActive`; that scenario was not re-run. Nothing tracks Enter being taken while a row is active. |
| **L2.** Escape does not close the Move or copy picker while focus is in its filter field | **NOVEL** | No hit reports it. The origin is [vue#7514](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7514) (merged 2025-11-28), which moved NcModal's Escape to `useHotKey` without `allowInInput`. That option exists ([vue#9014](https://github.com/nextcloud-libraries/nextcloud-vue/pull/9014), [vue#9068](https://github.com/nextcloud-libraries/nextcloud-vue/pull/9068)) but NcModal does not use it. [vue#7967](https://github.com/nextcloud-libraries/nextcloud-vue/issues/7967) (open) proposes scoping hotkeys like the focus trap; it is a design discussion, not this defect. vue#9164 mentions inputs only to say that they are *not* affected by its bug. |

None of the leads is FIXED-UPSTREAM-UNRELEASED: all three root causes are unchanged on server `master` `5056b03`, `nextcloud-vue` `main` `a1ea4d7` and `nextcloud-dialogs` `main` `636c9a8`, and no open pull request touches them ([notes/03-root-cause.md](../notes/03-root-cause.md), "Upstream state").

## server#58380 and the issues it links

[server#58380](https://github.com/nextcloud/server/issues/58380), "Accessibility initiative 2026", closed 2026-08-25.
- Its body is one sentence with no links, and no comment links an issue.
- Its 7 sub-issues:

  | Sub-issue | Topic |
  |---|---|
  | [#56611](https://github.com/nextcloud/server/issues/56611) | Screen readers say "open/review" without the file name in the file table; fixed by #61658 |
  | [#58381](https://github.com/nextcloud/server/issues/58381) | Dashboard scrollbar contrast |
  | [#58382](https://github.com/nextcloud/server/issues/58382) | App navigation with wide letter spacing |
  | [#58383](https://github.com/nextcloud/server/issues/58383) | Files data with wide letter spacing |
  | [#58385](https://github.com/nextcloud/server/issues/58385) | Unified search chips are not in the tab sequence |
  | [#58386](https://github.com/nextcloud/server/issues/58386) | Tab order of the file-list actions after "select all" |
  | [#58387](https://github.com/nextcloud/server/issues/58387) | Toast timeout setting |

- Its cross-references: nextcloud/notifications#2839 (contrast) and server#62689 (toast timeout).

None of these concerns A, L1 or L2.

## Re-checks of the step 1.5 hits (2026-11-30)

| Hit | State then | State now |
|---|---|---|
| [vue#9164](https://github.com/nextcloud-libraries/nextcloud-vue/issues/9164) | open | open, no comments |
| [vueuse#5620](https://github.com/vueuse/vueuse/issues/5620) | open | open |
| [vueuse#5621](https://github.com/vueuse/vueuse/pull/5621) | open | open, updated 2026-11-27 |
| [server#28942](https://github.com/nextcloud/server/issues/28942) | open | **closed 2026-11-30 16:41 UTC as completed**. Closing comment: since #49432 (Nextcloud 31), Files' arrow keys are ignored while typing in a field, and the Viewer's arrows ignore the sidebar and text fields. That is a different condition from L1's ArrowDown on a button. |
| [vue#7415](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7415) | open | open |
| [server#43270](https://github.com/nextcloud/server/issues/43270) | closed | closed |

## Round 4 queries

35 queries, one or two terms each, aimed at the traced root causes. All cover open and closed issues and pull requests (`gh search issues --include-prs`, limit 100). Raw results: [duplicates-raw/round4.jsonl](duplicates-raw/round4.jsonl).

"By title" counts titles that match the lead's keywords after removing dependency, translation and backport noise:
- A: focus, return, trap, keyboard, a11y, accessibility, picker, dialog.
- L1: enter, hotkey, shortcut, keyboard, active file, arrow, capture, passive, default action.
- L2: escape, close, filter, hotkey, keyboard, input.

| Lead | Repository | Query | Hits | By title | Hits judged by title (other than those read in detail) |
|---|---|---|---|---|---|
| A | server | moveOrCopy | 0 | 0 | |
| A | server | Choose destination | 1 | 0 | |
| A | server | focus body | 0 | 0 | |
| A | server | activeElement | 9 | 1 | #35624 focus-trap stack overflow on link share |
| A | server | BITV focus | 8 | 8 | #42957, #43202, #40710, #39434, #39413, #35201: other surfaces or styling, all closed |
| A | server | focus menu action | 0 | 0 | |
| A | nextcloud-vue | close-after-click | 100 | 17 | Focus-trap and popover fixes from 2019 to 2025 (#7277, #5783, #4406, #3021, #3022, #3024, #3028, #622), #7946 (NcSelect in NcModal), #2754 (closed navigation) |
| A | nextcloud-vue | afterEnter | 1 | 1 | #9067 (trap while hidden; known from Phase 0) |
| A | nextcloud-vue | spawnDialog | 25 | 18 | API, typing and position changes (#6195 to #6905, #8408, #8532); none about focus |
| A | nextcloud-vue | NcDialog focus | 0 | 0 | |
| A | nextcloud-vue | focus trap body | 0 | 0 | |
| A | nextcloud-vue | NcActions focus | 6 | 3 | #5313, #5317, #4775: focus inside the opening menu |
| A | nextcloud-dialogs | focus | 49 | 5 | #935, #1138 (picker focus outline and styling), #2611, toast items #2254, #2324 |
| A | nextcloud-dialogs | return focus | 3 | 0 | |
| A | nextcloud-dialogs | accessibility | 19 | 4 | Toast items #1629, #2254, #2324; #1074 (dialog name wrapping) |
| A | nextcloud-dialogs | a11y | 9 | 0 | |
| L1 | server | triggerDefaultAction | 1 | 1 | #62367 (read in detail) |
| L1 | server | defaultFileAction | 2 | 0 | |
| L1 | server | active file | 19 | 3 | #45594 (active row highlight), #17536 (old API), #49432 |
| L1 | server | Enter opens | 3 | 2 | #61655, #62157 (unified search shortcuts) |
| L1 | server | useHotKey | 28 | 6 | #65056, #66112 ("A" hotkey on non-Latin layouts), #65057 (reload shortcut), #53437, #49432, #62367 |
| L1 | server | keyboard navigation files | 0 | 0 | |
| L1 | nextcloud-vue | onKeyStroke | 3 | 1 | #5899 (useHotKey introduced) |
| L1 | nextcloud-vue | capture phase | 1 | 0 | |
| L1 | nextcloud-vue | passive | 23 | 2 | #6688 (NcPopover transitionend), #5899 |
| L1 | nextcloud-vue | hotkey enter | 0 | 0 | |
| L2 | nextcloud-vue | NcModal Escape | 1 | 1 | #9164 (known) |
| L2 | nextcloud-vue | Escape text field | 0 | 0 | |
| L2 | nextcloud-vue | allowInModal | 7 | 3 | #7514, #7967 (read in detail), #7966 (hidden modals) |
| L2 | nextcloud-vue | escape ignored | 0 | 0 | |
| L2 | nextcloud-dialogs | Escape | 100 | 0 | The cap was reached, and no non-noise title mentions Escape or closing |
| L2 | nextcloud-dialogs | close picker | 0 | 0 | |
| L2 | nextcloud-dialogs | filter input | 2 | 0 | |
| L2 | server | Escape picker | 0 | 0 | |
| L2 | server | escape filter | 7 | 3 | LDAP filter escaping (#61320, #37201, #49421) |

## Hits examined in detail (step 3)

| Hit | Lead | State | Relevance |
|---|---|---|---|
| [server#62245](https://github.com/nextcloud/server/issues/62245) | L1 | closed 2026-08-02 | Public share: the Download button does not respond to Enter or Space; the cause was Files' Enter hotkey |
| [server#62367](https://github.com/nextcloud/server/pull/62367), [#62769](https://github.com/nextcloud/server/pull/62769), [#62770](https://github.com/nextcloud/server/pull/62770) | L1 | merged (master, stable33, stable34) | Prevent and stop only for the active row; this shaped the current handler (see Final status) |
| [server#28942](https://github.com/nextcloud/server/issues/28942) | L1 | closed 2026-11-30 | Arrow keys while typing; fixed by ignoring inputs, a different condition |
| [server#49432](https://github.com/nextcloud/server/pull/49432) | L1 | merged 2024-12-17 | Added Files keyboard shortcuts (fixes #1444 and #30484); the origin of the row hotkeys |
| [server#53437](https://github.com/nextcloud/server/pull/53437) | L1 | merged 2025-08-05 | Moved the app-level hotkeys into a composable; the row Enter hotkey is unchanged |
| [server#56611](https://github.com/nextcloud/server/issues/56611) | — | closed 2026-07-08 | Sub-issue of #58380; screen-reader row names; not related |
| [server#58386](https://github.com/nextcloud/server/issues/58386) | — | closed 2026-02-20 | Sub-issue of #58380; tab order after "select all"; not related |
| [server#42958](https://github.com/nextcloud/server/issues/42958) | A | closed 2024-02-05 | BITV: focus does not return to the sharing sidebar after its details close; same symptom family on another surface |
| [vue#7514](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7514) | L2 | merged 2025-11-28 | NcModal Escape moved to `useHotKey` (+ `allowInModal`); the origin of L2 |
| [vue#7967](https://github.com/nextcloud-libraries/nextcloud-vue/issues/7967) | L1, L2 | open | Proposal: scope hotkeys like the focus trap instead of using `allowInModal` |
