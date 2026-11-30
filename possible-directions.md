> **Historical (plan R1–R4).** Under R5 the spike tests only leads A and L1; see [plan.md](plan.md). The hypotheses below are kept as the record of how those leads were found, and for the report's "not run" list. Corrections made after Phase 2b are in [STATE.md](STATE.md).

## Suspicious implementation details

The following hypotheses were derived from inspecting the release-tagged source code. None has been confirmed through browser execution. The Phase 0 status of each comes from [notes/00-desk-check.md](notes/00-desk-check.md).

**Version correction after Phase 0.** The Files app, including Files settings, is built by `build/frontend-legacy`. On 33.0.11, 34.0.6 and 35.0.3 it runs Vue 2.7.16, `@nextcloud/vue` **8.42.0** and `focus-trap` **7.8.0**. The 9.14.0 and 9.14.1 versions cited originally come from the root lockfile. They apply only to Vue 3 apps and to the Vue 3 dialogs bundled through `@nextcloud/dialogs`, `@nextcloud/password-confirmation` and `@nextcloud/sharing`. The line references below point at the version that actually runs the code in question.

### H1 — Delayed focus trap activation

**Priority: High, for Vue 3 dialogs (FM-05)**

**Phase 0 status.**

- **Files settings (v8.42.0): falsified on paper.** v8 activates the trap one microtask after the modal mounts, not after the opening animation: [NcModal v8.42.0 L765-L771](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcModal/NcModal.vue#L765-L771) and [L948-L972](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcModal/NcModal.vue#L948-L972). FM-02 keeps its runs as controls.
- **Vue 3 dialogs (v9): still a prediction (H1-v9).** The trap is activated only from `@afterEnter`: [NcModal v9.14.1 L392-L437](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L392-L437). Vue PR #9067 (merged, unreleased) does not change when the trap activates. The timing sweeps in FM-06 (deletion confirmation) and FM-09 (user status) test this on dialogs that are already under test.

Original hypothesis: the focus trap is activated through `@afterEnter="useFocusTrap"`, after a 250 ms opening animation.

Investigate whether:

- Focus remains outside the modal during opening.
- Early Tab or Shift+Tab can move focus to background elements.
- The focus trap captures an incorrect return-focus element.
- Closing consequently restores focus to the wrong element.
- Rapid Escape is ignored before trap activation.

Inspect the actual `focus-trap` dependency's activation and restoration semantics.

Questions for the source review, all answered in desk check §5:

- **A variant that needs no early keypress.** `focus-trap` records its return target when `activate()` runs. If anything moves focus into the dialog before `afterEnter` (autofocus, or NcDialog or NcAppSettingsDialog mount logic), the recorded target is inside the dialog. Focus could then fail to return on every close. Check `document.activeElement` at activation.
- Do NcModal or NcDialog accept an explicit return-focus target, and does FilesAppSettings pass one? If so, the wrong-return path may be unreachable.
- Which code handles Escape, and is its listener registered before or after the trap activates?
- What are the transition durations, and does reduced motion set them to zero? Even at 0 ms, a Vue `<Transition>` calls `afterEnter` a frame or more later, so the window may narrow without closing.

### H2 — Premature focus trap deactivation

**Priority: High**

**Phase 0 status: UX observations only, no APG failure predicted.** Focus returns to the invoker about one task after Escape, while the dialog keeps fading for about 250 ms. The parent's "open" state stays `true` for about 300 ms after Escape, so pressing Enter on the invoker in that window does nothing (desk check F7). FM-02's closing race tests this.

Original hypothesis: the same component clears the focus trap through `@beforeLeave="clearFocusTrap"`.

Investigate whether:

- Focus returns to the background while the dialog is still visibly closing.
- Keyboard input can activate background controls during dismissal.
- Rapid close/reopen sequences produce incorrect focus restoration.

Distinguish harmless animation effects from actual interaction defects.

### H3 — Scrolling without corresponding focus placement

**Priority: Medium**

`FilesAppSettings.vue` is identical on all three release tags:

https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/views/FilesAppSettings.vue#L28-L43

**Phase 0 status: UX observation predicted, no failure.** Both ways of pressing `?` should open the dialog. The content scrolls to Keyboard shortcuts, but initial focus and `aria-current` stay on the first navigation link, "General". The shortcuts section cannot be reached with Tab, only through its navigation link. `aria-current` is classified with the pre-registered rule in plan §4.

Original hypothesis: the `?` keyboard shortcut opens the settings dialog and calls `scrollIntoView()` on the keyboard shortcuts section, but does not explicitly assign focus to that section.

Investigate whether the generic modal initial-focus mechanism overrides the intended scroll position or places focus on unrelated or obscured content.

Questions for the source review, all answered in desk check §5:

- How does the `?` handler match the key: by `key === '?'`, or with a modifier check? Playwright's `press('?')` and `press('Shift+Slash')` differ in `shiftKey`. Test both to avoid a false BLOCKED.
- Are shortcuts ignored while a text input has focus? Can users turn them off in a setting? (Answer: they are ignored on every input, including file-row checkboxes, so FM-03 must not start on one.)
- Does `scrollIntoView()` run before or after the modal's initial focus? Initial focus can scroll the container back.

### H4 — Explicit focus removal

**Priority: Medium**

`NcAppSettingsDialog.vue` (v8.42.0, the version Files runs; the logic is identical in v9):

https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcAppSettingsDialog/NcAppSettingsDialog.vue#L103-L108

**Phase 0 status: falsified on paper.** The debounced blur handler is attached to a `div` that never scrolls; its parent `.dialog__content` is the element that scrolls, and scroll events do not bubble. Separately, Vue PR #9101, backported to 8.42.0 as #9108, already moves focus into the section when a navigation link is activated. FM-04 keeps its runs as controls, and the tracer logs scroll events on both elements.

Original hypothesis: the debounced `unfocusNavigationItem` handler explicitly calls `document.activeElement.blur()` when a settings navigation link has focus.

Investigate whether scrolling causes:

- Focus to be lost to the document body.
- Focus to escape the modal context.
- Unexpected keyboard navigation restart.
- Loss of the user's previous navigation position.

Refinements:

- **Keyboard scrolling probably can't reach this path.** With a navigation link focused, PageDown scrolls that link's own scroll container (the navigation), not the content pane. The likelier keyboard trigger is activating a navigation link. If the content then scrolls to the section (for example with `scrollIntoView`), the scroll handler may blur the link the user just activated. Check:
  - which element the scroll listener is attached to;
  - the debounce delay;
  - whether scrolling started by the code itself is excluded.
- **The symptom may differ by browser.** After a blur to `body`, Chromium and Firefox remember where focus was before the blur and continue Tab navigation from there, so the next Tab may land back inside the dialog. Record both `document.activeElement` and the next Tab target.

### H5 — Competing focus lifecycle mechanisms

**Priority: High (raised after Phase 0)**

Trace the complete component chain as it actually ships for Files settings:

`FilesNavigation → FilesAppSettings → NcAppSettingsDialog → NcDialog → NcModal (@nextcloud/vue 8.42.0) → focus-trap 7.8.0`

Investigate interactions between component mounting/unmounting, Vue transitions, asynchronous callbacks, scroll handlers and focus trap activation/deactivation.

Look specifically for multiple mechanisms independently controlling focus.

**Phase 0 leads** (desk check H5):

- **Shared trap stack across library versions (best lead).** `window._nc_focus_trap` is one list of active traps, shared by `@nextcloud/vue` 8 (`focus-trap` 7.8.0) in the Files bundle and the Vue 3 copies of `@nextcloud/vue` 9 (`focus-trap` 8.2.x). The two versions decide differently which dialog Escape belongs to.
  - *Speculative prediction:* Escape in a Vue 3 dialog opened on top of a Vue 2 modal closes the Vue 2 modal underneath.
  - Test only if this stack can be reached through the normal UI (plan D8). Candidates found in the second review: FM-07 (the password prompt over the edit-account dialog) and FM-09 (the status dialog opened from the user menu).
- **Escape handling lags the parent state.** Escape is handled by NcModal's own `window` listener, not by the focus trap, and the parent state lags by 300 ms. This causes the H2 swallowed reopen.
- **Three focus mechanisms in NcAppSettingsDialog.** These are trap initial focus, `section.focus()` on navigation, and the scroll-driven blur. The blur is dead in the current layout, but would become live if the CSS ever made the inner `div` scroll. That is a latent regression risk, not a current defect.
- **Hidden v9 modal blocks Tab across the page** (vue#8723, fixed in PR #9067 but unreleased). If seen, it is a duplicate.

## Second review (2026-11-30): focus handover and disappearing targets

A second review proposed moving effort away from Files settings, towards workflows where:

- responsibility for focus passes between components;
- the focused element disappears.

The hypothesis families below were adopted into the plan as shown. The source facts were checked at v35.0.3 during the plan revision, by reading the cited lines. They have not been run in a browser.

| ID | Hypothesis | In this spike |
|---|---|---|
| H6 | The focused element is removed (a deleted file, account or share) | Tested: FM-06, FM-08 |
| H7 | The focused element is replaced (re-render, sorting, filtering, a virtual list) | Passive detector, plus observations in FM-06 and FM-09 |
| H8 | The focused element becomes disabled (forms that are submitting, asynchronous loading) | Deferred. In FM-07 the Save button is only `aria-disabled`, so it does not apply there. |
| H9 | Overlays compete (menus, pickers, dialogs, sidebars) | Tested: FM-06 to FM-10 |
| H10 | Logical focus differs from DOM focus (`aria-activedescendant`) | Observed only, in FM-10 (§4 rule) |
| H11 | Navigation context is lost (in-app navigation, back, detail views) | Deferred |
| H12 | Focus changes late (server responses, components mounting asynchronously) | Passive detector in every case; FM-08 |

### Source facts behind the new targets

- **Which apps are Vue 2.** `build/frontend-legacy/webpack.modules.cjs` (v35.0.3) has entries for `core` (including `unified-search`), `files`, `files_sharing`, `settings`, `updatenotification` and `workflowengine`. `user_status` is not listed, and mounts its components with Vue 3 `createApp`.
- **Deletion (FM-06).** The deletion warning is on unless the user setting `show_dialog_deletion` is `false`. Files calls `window.OC.dialogs.confirmDestructive`, which builds the dialog with `DialogBuilder` from `@nextcloud/dialogs`, so it is a Vue 3 dialog opened from a Vue 2 app. See [deleteUtils.ts L136-L170](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/actions/deleteUtils.ts#L136-L170) and [dialogs.js L96-L128](https://github.com/nextcloud/server/blob/v35.0.3/core/src/OC/dialogs.js#L96-L128).
  - When the user confirms, the invoking row is removed. The APG dialog pattern covers this case explicitly: focus goes to an element that provides a logical work flow.
- **Account editing (FM-07).** [EditUserDialog.vue](https://github.com/nextcloud/server/blob/v35.0.3/apps/settings/src/components/Users/EditUserDialog.vue) is in the Vue 2 Settings app, and on Save it calls `confirmPassword()` from `@nextcloud/password-confirmation`, which uses Vue 3. The file does not exist on 33.0.11. While saving:
  - the form is `inert`;
  - the Save button is outside the form and only `aria-disabled`;
  - the dialog cannot be closed (`noClose`).

  This workflow needs admin rights (plan D9) and a session old enough to require password confirmation (plan D10).
- **User status (FM-09).** [SetStatusModal.vue L185-L196](https://github.com/nextcloud/server/blob/v35.0.3/apps/user_status/src/components/SetStatusModal.vue#L185-L196) uses `@nextcloud/vue` 9 NcModal.
  - **From the user menu:** the return target is the user-menu toggle. The menu entry is a Vue 3 app mounted inside the Vue 2 header menu ([menu.js](https://github.com/nextcloud/server/blob/v35.0.3/apps/user_status/src/menu.js)), so this is a candidate for a reachable mixed stack.
  - **From the Dashboard status button:** the return target is left to `focus-trap`.
  - **Correction to the second review:** this difference is probably intentional. The menu item disappears when the menu closes, but the Dashboard button does not. It becomes a defect only if the Dashboard button is replaced (H7), or if the dialog's late trap activation records the wrong return target (H1-v9).
- **Unified search (FM-10).** Built in the legacy bundle, so it uses `@nextcloud/vue` 8. It keeps its own trap and Escape handler, and opens a separate NcModal for a custom date range. The two traps use the same library version, so this case tests competing overlays, not a mixed Vue 2/Vue 3 stack.

## Investigation principles

Treat these directions as hypotheses, not expected failures.

For every hypothesis, document confirming or falsifying evidence, affected versions, reproducibility, user impact and duplicate-search results.

Inspect both the application-level behaviour and the underlying shared component, at the library version that actually ships for the surface under test. Deduplicate findings by root cause rather than reporting the same defect separately for each Nextcloud version.
