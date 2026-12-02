# Step 3: root cause of A, L1 and L2

Plan R5, step 3 · 2026-11-30 · Sources read at the release tags with shallow sparse clones; nothing was built or run.

## Shipped versions

Read from `dist/files-init.js.license` and `dist/files-main.js.license` in each running container. Files ships two stacks: a Vue 2 stack for the file list and its row menus, and a Vue 3 stack for `@nextcloud/dialogs`, which renders the Move or copy picker. Step 1.4 confirmed at runtime that the picker is Vue 3.

| Server | Files list (Vue 2) | Picker (Vue 3) |
|---|---|---|
| 33.0.11 | Vue 2.7.16, `@nextcloud/vue` 8.42.0, `@vueuse/core` 11.3.0, `focus-trap` 7.8.0 | `@nextcloud/dialogs` 7.6.0, `@nextcloud/vue` 9.14.0, `@vueuse/core` 15.0.0, `focus-trap` 8.2.3, Vue 3.5.44 |
| 34.0.6 | same | dialogs 7.6.0, vue **9.14.1**, vueuse 15.0.0, focus-trap **8.2.4**, Vue 3.5.45 |
| 35.0.3 | same | dialogs **8.0.0**, vue 9.14.1, vueuse 15.0.0, focus-trap 8.2.4, Vue 3.5.45 |

The bundles also contain `@nextcloud/dialogs` 6.4.2, on the Vue 2 side. Note that `@nextcloud/vue` on 34 is 9.14.1 in the Files bundle, although the root lockfile has 9.14.0 ([00-desk-check](00-desk-check.md)).

**The differences between versions do not touch any lead.**
- Server: the Files sources below are byte-identical at all three tags, except for one `logger` import path per file. Line numbers are identical, so each link below is given at v35.0.3 and holds for v33.0.11 and v34.0.6 too.
- `@nextcloud/vue`: `useHotKey`, NcModal and NcDialog are identical in 9.14.0 and 9.14.1, and `useHotKey` is identical in 8.42.0.
- `@nextcloud/dialogs` 7.6.0 → 8.0.0: `FilePicker.vue` changes only a button's `disabled` condition. The builder and the filter field are identical.
- `focus-trap` 8.2.3 → 8.2.4: only the fix for containers without tabbable nodes ([00-desk-check](00-desk-check.md)). The return-focus code is the same.

## A. Focus goes to `body` after the Move or copy picker closes

Three layers, each working as designed. None of them supplies a return target.

1. **The row menu closes without returning focus.** Files renders row actions with `close-after-click` ([FileEntryActions.vue L44, L73](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FileEntry/FileEntryActions.vue#L44-L73)). `@nextcloud/vue` 8.42.0 then calls `closeMenu(false)` ([actionText.js L86-L90](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/mixins/actionText.js#L86-L90); [NcActions.vue L1427-L1462](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcActions/NcActions.vue#L1427-L1462)). This is deliberate ([vue#3030](https://github.com/nextcloud-libraries/nextcloud-vue/pull/3030)): the app is expected to handle focus. When the menu is removed, the focused item goes with it, and focus falls to `body` (+201 ms in the step 1.4 trace).
2. **The picker records `body` as its return target.**
   - Files opens the picker with `getFilePickerBuilder(...).pick()` and passes no focus option ([moveOrCopyAction.ts L279, L349](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/actions/moveOrCopyAction.ts#L279-L349)).
   - The builder spawns `FilePicker.vue` with no return-target option, and it has no API for one ([filepicker-builder.ts L76-L92 at v8.0.0](https://github.com/nextcloud-libraries/nextcloud-dialogs/blob/v8.0.0/lib/filepicker-builder.ts#L76-L92); the same at [v7.6.0](https://github.com/nextcloud-libraries/nextcloud-dialogs/blob/v7.6.0/lib/filepicker-builder.ts#L76-L92)).
   - NcDialog passes `modalProps` to NcModal ([NcDialog.vue L497-L503](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcDialog/NcDialog.vue#L497-L503)).
   - NcModal starts its trap on `@afterEnter`, after the fade ([NcModal.vue L432-L437](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L432-L437)), with `setReturnFocus: props.setReturnFocus`, which is undefined by default ([L396-L417](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L396-L417)).
   - `focus-trap` records `document.activeElement` when it activates ([index.js L1100 at 8.2.4](https://github.com/focus-trap/focus-trap/blob/v8.2.4/index.js#L1100); [L1081 at 8.2.3](https://github.com/focus-trap/focus-trap/blob/v8.2.3/index.js#L1081)). At that moment it is `body` (+417 ms in the 1.4 trace).
3. **On close, the trap returns focus there.** With `returnFocusOnDeactivate: true` ([L128](https://github.com/focus-trap/focus-trap/blob/v8.2.4/index.js#L128)) and no `setReturnFocus`, the return node is the recorded element ([L512-L517](https://github.com/focus-trap/focus-trap/blob/v8.2.4/index.js#L512-L517)), here `body`.

For Move, the invoking row is removed as well, so even a correct return target would need a fallback, such as the next row.

**Where a fix belongs, per vue#3030:** the app layer. Files' action or `@nextcloud/dialogs`' builder would need a way to pass the row's Actions button, or a fallback, as `setReturnFocus`. user_status did this for the same symptom ([server#43270](https://github.com/nextcloud/server/issues/43270)).

## L1. Enter runs the active row's action instead of the focused control's

- **The active row is set by arrows from non-input controls.** `FilesListVirtual` registers the arrow keys through `useHotKey` with `stop` and `prevent` ([FilesListVirtual.vue L238-L246](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FilesListVirtual.vue#L238-L246)). With no active row, the first ArrowDown makes the first row active ([L403-L430](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FilesListVirtual.vue#L403-L430)).
  - `useHotKey` ignores only inputs, text areas, selects, contenteditable, and the page while a `.modal-mask` is visible ([useHotKey L70-L91](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/composables/useHotKey/index.ts#L70-L91)).
  - The NcActions trigger handles only Escape, so arrows reach the page ([NcActions.vue L1623-L1632](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcActions/NcActions.vue#L1623-L1632)).
  - Running a row action also makes its row active ([FileEntryActions.vue L330-L341](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FileEntry/FileEntryActions.vue#L330-L341): `this.activeStore.activeNode = this.source`). This explains the new lead in STATE.md: after Close or Copy, charlie.txt is active.
- **Every row registers a window-level Enter hotkey** with no options ([FileEntry.vue L279-L281](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FileEntry.vue#L279-L281)). On the active row, `triggerDefaultAction` calls `preventDefault()` and `stopPropagation()` and runs the default action ([L286-L301](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FileEntry.vue#L286-L301)). It does not check where focus is.
- **That listener is in the capture phase.**
  - `useHotKey` passes `passive: !options.prevent` ([L205-L209](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/composables/useHotKey/index.ts#L205-L209)).
  - vueuse passes `passive` on as `useEventListener`'s fourth argument, which `addEventListener` reads as `capture` ([onKeyStroke L67-L82 at 11.3.0](https://github.com/vueuse/vueuse/blob/v11.3.0/packages/core/onKeyStroke/index.ts#L67-L82)).
  - So the hotkey runs before the focused control and stops the event from reaching it.
  - The `preventDefault()` alone would cancel a button's or menu item's Enter activation even from the bubble phase. Fixing vueuse alone (vueuse#5620) would therefore not fix L1.
- **Why the Enter hotkey has this shape.** [server#62367](https://github.com/nextcloud/server/pull/62367) (merged 2026-08-02; backports [#62769](https://github.com/nextcloud/server/pull/62769) for stable33 and [#62770](https://github.com/nextcloud/server/pull/62770) for stable34) fixed [server#62245](https://github.com/nextcloud/server/issues/62245). There, Enter on the public share's Download link did nothing, because the hotkey had `prevent: true` and cancelled every Enter.
  - The fix removed the options and moved prevent and stop into `triggerDefaultAction`, only for an active row.
  - Removing `prevent` also flipped the listener into the capture phase (above).
  - The fix kept the active-row case on purpose. L1 is that case: an active row does not mean focus is in the file list.
- **Why Space works and why it does not happen in dialogs.** Files has no Space hotkey. While a `.modal-mask` is visible, for example in the picker, `useHotKey` ignores the key.

## L2. Escape does not close the picker while focus is in its filter field

- NcModal registers Escape as `useHotKey('Escape', …, { allowInModal: true })`, without `allowInInput` ([NcModal.vue L245-L251](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L245-L251); the same at [v9.14.0](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.0/src/components/NcModal/NcModal.vue#L245-L251)). `useHotKey` ignores events whose target is an input ([L75-L81](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/composables/useHotKey/index.ts#L75-L81)).
- The picker's first control is its filter field, an `NcTextField` with no Escape handler ([FilePickerNavigation.vue L7-L18 at v8.0.0](https://github.com/nextcloud-libraries/nextcloud-dialogs/blob/v8.0.0/lib/components/FilePicker/FilePickerNavigation.vue#L7-L18); identical at [v7.6.0](https://github.com/nextcloud-libraries/nextcloud-dialogs/blob/v7.6.0/lib/components/FilePicker/FilePickerNavigation.vue#L7-L18)). The trap's default initial focus is the first tabbable element, so focus starts there, and the first Escape is ignored.
- Nothing else closes the picker: `escapeDeactivates: false` ([NcModal L411](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L405-L413)).
- The control fits this: from a button ("All files"), the hotkey is not ignored, and Escape closes the picker (3/3 on 35).
- **Origin:** [vue#7514](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7514) (merged 2025-11-28) moved NcModal's Escape to `useHotKey` and added `allowInModal`. `allowInInput` exists ([vue#9014](https://github.com/nextcloud-libraries/nextcloud-vue/pull/9014), [vue#9068](https://github.com/nextcloud-libraries/nextcloud-vue/pull/9068)), but NcModal does not use it.
- This likely affects every v9 modal whose focus is in a text field. That was not tested (no cases added).

## Upstream state on 2026-11-30

All three root causes are unchanged on the default branches, and no open pull request touches them, so no lead is FIXED-UPSTREAM-UNRELEASED.

| Branch | Commit | State |
|---|---|---|
| server `master` | `5056b03` | The Enter hotkey and `isActive` guard, the arrow hotkey, Move or copy without a return target, and `activeNode = this.source` are all unchanged |
| `nextcloud-vue` `main` | `a1ea4d7` | NcModal's Escape still has only `allowInModal`; `closeMenu(false)` is unchanged |
| `nextcloud-dialogs` `main` | `636c9a8` | No return-focus or Escape handling in the builder, `FilePicker.vue` or the filter field |

Searches for open pull requests (`triggerDefaultAction`, `Enter hotkey`, `allowInInput`, `setReturnFocus`, and dialogs `focus`) all returned 0.
