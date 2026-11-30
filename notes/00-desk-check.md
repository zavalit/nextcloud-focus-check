# Phase 0: Desk check

Date: 2026-11-30 · No browser used · Harness commit: none (Phase 1 runs `git init`)

## Summary

1. **Versions are confirmed.** 33.0.11, 34.0.6 and 35.0.3 are the latest patch releases of the three supported majors. No newer patch exists. The next patches are planned for 2026-12-10.
2. **The plan's library versions are wrong for Files.** The Files app is built by `build/frontend-legacy` (webpack, Vue 2). On all three tags it ships **Vue 2.7.16, `@nextcloud/vue` 8.42.0 and `focus-trap` 7.8.0**. The 9.14.x and 8.2.x versions in plan §5 come from the root lockfile, which builds the Vue 3 apps. The 9.14.1 line references in `possible-directions.md` therefore do not describe the code behind Files settings. This note analyses v8.42.0 and keeps the v9 reading for Vue 3 dialogs (see H1-v9).
3. **Predictions for Files settings (v8.42.0):**

   | Hypothesis | Status on paper | Expected result |
   |---|---|---|
   | H1 delayed trap activation | **Falsified on paper** | The trap activates on mount plus one microtask, not after the 250 ms transition. Expect PASS at every delay. |
   | H2 premature deactivation | Prediction | Focus returns to the invoker about 1 task after Escape, while the dialog fades for 250 ms. An Enter on the invoker within about 300 ms of Escape is swallowed (no reopen). UX observation only. |
   | H3 `?` scroll vs focus | Prediction | Opens on both key variants. The content scrolls to Keyboard shortcuts, but initial focus is the first nav link ("General", `aria-current`). UX observation, no APG/WCAG FAIL. |
   | H4 scroll-driven blur | **Falsified on paper** | The blur handler is bound to a `div` that never scrolls. `.dialog__content` is the scroller. Expect no blur in variants A, B and C. |
   | H5 competing mechanisms | Leads | See H5. The most interesting lead is the trap stack shared between focus-trap 7.8.0 (v8) and 8.2.x (v9). |

4. **Expected overall outcome for FM-01 to FM-04:** no APG or WCAG FAIL on any version. Only UX observations. The spike may well end with "no novel defect" for Files settings unless runtime evidence contradicts these predictions. The v9 H1 window (H1-v9) is still open for Vue 3 dialogs reached in FM-05.

## 1. Release versions

Sources, all checked on 2026-11-30:

- GitHub tags and releases: `gh api repos/nextcloud/server/git/matching-refs/tags/v3…` and `gh release list`.
- Maintenance page: https://github.com/nextcloud/server/wiki/Maintenance-and-Release-Schedule (page edited 2026-11-13).
- Docker Hub tag API: `hub.docker.com/v2/repositories/library/nextcloud/tags/<tag>`.

| Major | Latest patch | Released | EOL | Next patch (planned) | Docker tag | Hub digest (index) | Hub last updated |
|---|---|---|---|---|---|---|---|
| 33 | 33.0.11 | 2026-11-12 | 2027-02-17 | 33.0.12 on 2026-12-10 | `33.0.11-apache` | `sha256:c62ca81aa5ba…48906` | 2026-11-30 |
| 34 | 34.0.6 | 2026-11-12 | 2027-06-08 | 34.0.7 on 2026-12-10 | `34.0.6-apache` | `sha256:82f16a4729bf…43646` | 2026-11-24 |
| 35 | 35.0.3 | 2026-11-12 | 2027-09-15 | 35.0.4 on 2026-12-10 | `35.0.3-apache` | `sha256:f44180601f18…53d42` | 2026-11-24 |

- 32 is end of life since 2026-09 (last release 32.0.15). 36 exists only as a draft schedule, with RC1 planned for 2027-01-26. There are no 36 tags or images.
- The `33.0.11-apache` image was rebuilt today. Phase 1 must pin images by digest and record the digests actually pulled.
- **Risk:** if Phase 4 runs after 2026-12-10, newer patches will exist. Either finish Phase 4 before then, or keep the pinned versions and record why.

## 2. Library versions

### 2.1 Which build ships Files

`build/frontend-legacy/webpack.modules.cjs` has a `files` entry (`main`, `init`, `sidebar` and others, from `apps/files/src`): [v35.0.3 L27-L35](https://github.com/nextcloud/server/blob/v35.0.3/build/frontend-legacy/webpack.modules.cjs#L27-L35). The root `vite.config.ts` has no `apps/files` entry. The source agrees: `FilesNavigation.vue` imports `vue-router/composables`, uses `slot="icon"` and binds `:open.sync`, all of which are Vue 2 idioms.

### 2.2 Versions per lockfile

| Tag | Lockfile | `vue` | `@nextcloud/vue` | `focus-trap` used by that `@nextcloud/vue` | `tabbable` |
|---|---|---|---|---|---|
| v33.0.11 | `build/frontend-legacy` (Files) | 2.7.16 | **8.42.0** | **7.8.0** (top-level) | 6.5.0 |
| v34.0.6 | `build/frontend-legacy` (Files) | 2.7.16 | **8.42.0** | **7.8.0** (nested in `@nextcloud/vue/node_modules`) | 6.5.1 |
| v35.0.3 | `build/frontend-legacy` (Files) | 2.7.16 | **8.42.0** | **7.8.0** (nested) | 6.5.1 |
| v33.0.11 | root (Vue 3 apps) | 3.5.44 | 9.14.0 | 8.2.3 | 6.5.0 |
| v34.0.6 | root | 3.5.44 | 9.14.0 | 8.2.4 | 6.5.0 |
| v35.0.3 | root | 3.5.44 | 9.14.1 | 8.2.4 | 6.5.1 |

Inside the legacy bundle, Vue 3 copies are also present as nested dependencies:

- `@nextcloud/dialogs`: `@nextcloud/vue` 9.14.0 or 9.14.1, `focus-trap` 8.2.3 on 33.
- `@nextcloud/password-confirmation`: `@nextcloud/vue` 9.13.1.
- `@nextcloud/sharing` (35 only): `@nextcloud/vue` 9.14.1.

So **Vue 2 and Vue 3 dialogs can coexist on the Files page** (see H5).

`build/frontend/package-lock.json` is a 305-byte stub on all three tags.

### 2.3 Diffs

- **`@nextcloud/vue` v9.14.0 to v9.14.1:** only `src/functions/isDarkTheme/index.ts` changed (PR #9078). NcModal, NcDialog and NcAppSettingsDialog are identical.
- **v8.42.0 vs v9.14.1:** NcAppSettingsDialog and NcAppSettingsSection have the same focus and scroll logic, at the same line numbers. `useHotKey` is identical. NcDialog has the same close flow. **NcModal differs in trap activation** (see F1, F2).
- **`focus-trap` 8.2.3 to 8.2.4:** fixes Tab and Shift+Tab in traps where some container has no tabbable nodes. This matters only with `additionalTrapElements`. It does not affect Files, which uses 7.8.0.
- **`tabbable` 6.5.0 to 6.5.1:** only recognises `plaintext-only` and case-insensitive `contenteditable`. Not relevant here.
- **`apps/files/src/views/FilesAppSettings.vue`:** identical blob on all three tags (`7772b3d89c22`). `FilesAppSettingsShortcuts.vue` is also identical (`85a8d2c6dde3`).
- **`FilesNavigation.vue`:** v33 (`293e4176`) differs from v34 and v35 (`3c1f37ba`) only in imports, the logger and `currentNavigationViewId`. The settings wiring is identical.
- **Version-dependent rendering:** `utils/legacy.ts` sets `isLegacy34 = major < 34`, read from `OC.config.version`. **NC 33 renders `.app-settings--legacy`**, with nav focus styles using `:focus` instead of `:focus-visible`. The JS is identical, so expect visual but not behavioural differences.
- Phase 1 must confirm 8.42.0 and 7.8.0 from the shipped bundles and at runtime: Vue 2 dialogs expose `el.__vue__`, Vue 3 dialogs expose `__vueParentComponent`.

## 3. Existing reports

| Ref | Status | Root cause or summary | Fix and version | Maps to | Relevance to Files settings |
|---|---|---|---|---|---|
| server#43270 | Closed 2024-02-02 (NC 29) | User status modal: focus lost to `body` on close | server#43271 (NC 29) | H2 (return focus) | Different component. Re-check in FM-05 #6 (user menu) for regression. |
| server#43659 | Closed 2024-04-16 | "New file name" modal does not always set focus | server#44847 | Initial focus | FM-05 #1 (New folder) regression check. |
| vue#8723 | **Open** | v9 NcModal activates its trap on mount even with `show=false`. In production builds the appear transition runs while hidden, and a `display:none` trap swallows Tab on the whole page. | PR #9067, merged 2026-11-18 on `main`, **not in any release** (latest is v9.14.1 of 2026-10-29). No stable8 backport found. | H1, H5 (trap tied to transition hook) | Not in Files settings: v8 checks `showModal` (F2), and Files mounts the dialog with `v-if`. **Risk:** any permanently mounted hidden v9 NcModal on the Files page would break `tabTo`. If FM-01 is BLOCKED by dead Tab, check this first (would be DUPLICATE or FIXED-UPSTREAM-UNRELEASED). |
| vue#7946 | Closed 2026-05-15, no linked PR | v9 regression: selecting an NcSelect option inside NcModal/NcDialog leaves no element focused | Fix version not determined | H5 | v9 only. Files settings (v8) is not affected unless runtime shows otherwise. |
| vue#3088 | Closed 2022-11-21 | Dialog title must be inside the dialog as `h2`, and focus should go to the first field | 2022 (v7 era) | H3, FM-01 initial focus | Background for the "which element gets initial focus" observation. |
| vue PR #9067 | Merged 2026-11-18 (`main`) | `useFocusTrap` returns early when `!showModal` | Unreleased | H1-v9, vue#8723 | Same guard already exists in v8.42.0 (F2). |
| vue PR #9101 | Merged 2026-10-21, in v9.14.0. Backport #9108 is in v8.42.0. | Nav link activation now calls `section.focus({ preventScroll: true })` | v9.14.0 and v8.42.0 | **H4 variant A** | The keyboard-activation path of H4 was already fixed upstream before all three target releases. |

## 4. Source walk (the chain that actually ships)

`FilesNavigation` → `FilesAppSettings` → `NcAppSettingsDialog` → `NcDialog` → `NcModal` → `focus-trap` 7.8.0, all on `@nextcloud/vue` v8.42.0 and Vue 2.7.16.

Each fact is numbered so the predictions can cite it.

**F1. Trap activation (v8).** `NcModal` calls `useFocusTrap()` in `mounted()` ([L765-L771](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcModal/NcModal.vue#L765-L771)) **and** in `@after-enter` ([L194-L198](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcModal/NcModal.vue#L194-L198)).

**F2. Activation details (v8).** `useFocusTrap` returns early if `!showModal || focusTrap`. It then runs `await $nextTick()`, `createFocusTrap([mask, ...additionalTrapElements])` and `activate()` ([L948-L972](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcModal/NcModal.vue#L948-L972)). The options are:

- `allowOutsideClick: true`
- `fallbackFocus: mask`
- the global `trapStack`
- `escapeDeactivates: false`
- `setReturnFocus: this.setReturnFocus`, which is undefined for this chain

The trap is therefore active one microtask after mount, inside the same task as the opening click. The `after-enter` call is a no-op.

**F3. Escape (v8).** `NcModal` adds a `window` `keydown` listener in `beforeMount` ([L756-L757](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcModal/NcModal.vue#L756-L757)). On Escape it closes, unless another trap is on top of `window._nc_focus_trap` ([L854-L862](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcModal/NcModal.vue#L854-L862)). `focus-trap` itself ignores Escape.

**F4. Close (v8).** `close()` sets `internalShow = false` and emits `update:show(false)`. It emits `close` after a `setTimeout` of 300 ms ([L821-L834](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcModal/NcModal.vue#L821-L834)). `@before-leave` calls `clearFocusTrap()`, which runs `deactivate()`.

**F5. Return focus.** `focus-trap` 7.8.0 uses these defaults: `returnFocusOnDeactivate: true` and `delayInitialFocus: true` (index.js L128-L131). It sets `nodeFocusedBeforeActivation = activeElement` in `activate()` (L1044). On deactivate, it returns focus through `delay()`, which is `setTimeout` 0.

Initial focus follows these rules:

- If `activeElement` is already inside a container, it keeps it.
- Otherwise it uses the first tabbable node.
- If there is none, it uses `fallbackFocus`.

Tab and Shift+Tab are handled by a capture-phase `document` `keydown` listener. If the current target is outside every container, Tab goes to the first tabbable node and Shift+Tab to the last.

**F6. Nobody passes a return target.** `NcDialog` v8 does not forward `setReturnFocus`, and neither does `NcAppSettingsDialog` or `FilesAppSettings`. The return target is whatever had focus when `activate()` ran.

**F7. Close chain.** The state flows as follows:

1. `NcModal` emits `update:show(false)` to `NcDialog.handleClosing`, which sets `showModal = false`.
2. After 300 ms, `close` reaches `NcDialog.handleClosed`, which emits `update:open(false)` ([L572-L613](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcDialog/NcDialog.vue#L572-L613)).
3. `NcAppSettingsDialog.handleCloseModal` emits `update:open(false)`.
4. `FilesAppSettings` emits `close`, and `FilesNavigation` sets `settingsOpened = false` ([FilesNavigation.vue L17-L20](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/views/FilesNavigation.vue#L17-L20)).

So **`settingsOpened` stays `true` for about 300 ms after Escape.** The invoker ([L29-L34](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/views/FilesNavigation.vue#L29-L34)) only sets it to `true`.

**F8. DOM order inside the mask.** `NcModal` renders a header only when `hasHeader`; `NcDialog` passes no name, so there is none. Then come `.modal-container`, the content slot, and finally the close button ([L316-L325](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcModal/NcModal.vue#L316-L325)). The content slot holds the `NcDialog` `h2` (not tabbable), then `nav > ul > a.navigation-list__link[tabindex=0]`, then `.dialog__content`. **The first tabbable element is the first nav link, and the last is the close button.**

**F9. Navigation activation.** `@keydown.enter` and `@click.prevent` both call `handleSettingsNavigationClick` ([NcAppSettingsDialog L242-L250](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcAppSettingsDialog/NcAppSettingsDialog.vue#L242-L250)). That function:

1. sets `linkClicked = true`;
2. calls `section.scrollIntoView({ behavior: 'smooth' })`;
3. calls `section.focus({ preventScroll: true })`;
4. resets `linkClicked` after 1000 ms.

See [L123-L136](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcAppSettingsDialog/NcAppSettingsDialog.vue#L123-L136). The section has `tabindex="-1"` ([NcAppSettingsSection L54-L57](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcAppSettingsSection/NcAppSettingsSection.vue#L54-L57)), so it is focusable.

**F10. Scroll-driven blur.** `unfocusNavigationItem` is debounced by 300 ms. It clears `selectedSection` and blurs `activeElement` if its class contains `navigation-list__link` ([L103-L108](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcAppSettingsDialog/NcAppSettingsDialog.vue#L103-L108)). It is called only from `handleScroll`, when `open && !linkClicked` ([L156-L160](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcAppSettingsDialog/NcAppSettingsDialog.vue#L156-L160)). `handleScroll` is bound through `@scroll` on `<div ref="settingsScroller">` ([L261](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcAppSettingsDialog/NcAppSettingsDialog.vue#L261)).

**F11. The bound element never scrolls.** That `div` is the child of `.dialog__content`, which receives the `app-settings__content` class ([L223](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcAppSettingsDialog/NcAppSettingsDialog.vue#L223)). NcDialog gives `.dialog__content` the rule `flex: 1; min-height: 0; overflow: auto` ([NcDialog L723-L727](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcDialog/NcDialog.vue#L723-L727)). NcAppSettingsDialog's CSS sets no overflow on the inner `div` or on `.app-settings__content`, in either the legacy or non-legacy branch.

So **`.dialog__content` is the scroller and the inner `div` is not.** Element `scroll` events do not bubble, so `handleScroll` cannot fire at a desktop viewport. A side effect: `handleCloseModal`'s `settingsScroller.scrollTop = 0` is also a no-op.

**F12. Hotkeys.** `useHotKey` ignores events whose target is any `input`, `textarea`, `select` or contenteditable element, **including checkboxes**, unless `allowInInput` is set. It also ignores events while any `.modal-mask` is visible, unless `allowInModal` is set. It checks `shiftKey` only when `options.shift` is defined, and is a no-op when the user has disabled keyboard shortcuts (`OCP.Accessibility.disableKeyboardShortcuts()`). It listens to `keydown` through `onKeyStroke`. See v8 `src/composables/useHotKey/index.ts` L8 and L75-L118.

**F13. The `?` shortcut.** `FilesAppSettings` registers `useHotKey('?', showKeyboardShortcuts, { stop: true, prevent: true })`, with no `shift` option. `showKeyboardShortcuts` runs `emit('update:open', true)`, then `await nextTick()`, then `getElementById('settings-section_keyboard-shortcuts').scrollIntoView({ behavior: 'smooth' })` ([FilesAppSettings.vue](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/views/FilesAppSettings.vue)). The `.sync` binding is valid in Vue 2, so the emit opens the dialog.

**F14. Reduced motion.** Transitions are fixed: fade 250 ms, `modal-in` 250 ms, and container transform 300 ms. There is no `prefers-reduced-motion` rule in NcModal v8 or v9, nor in server `core/css` or `apps/theming/css`.

**F15. v9 NcModal, for Vue 3 dialogs only.** The trap is activated only from `@afterEnter`, then `await nextTick()` ([v9.14.1 L396-L417, L432-L437](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L396-L437)). There is no mount-time activation. The Escape handler closes when `getTrapStack().at(-1) === focusTrap` ([L245-L251](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L245-L251)). Before activation both sides are `undefined`, so with an empty stack Escape **closes** the dialog rather than being ignored. `focus-trap` 8.2.x has `delayReturnFocus: true` by default.

## 5. Predictions

### H1: Delayed focus-trap activation. **Falsified on paper for Files settings.** H1-v9 kept as a prediction for FM-05.

Answers to the source questions, for the v8 chain:

- **Variant without an early keypress.** `activate()` runs one microtask after mount (F1, F2), before any later input task. No `.focus()` or `autofocus` exists in the NcDialog or NcAppSettingsDialog mount paths. The Files section components were not grepped for `autofocus`; the tracer will show it. `nodeFocusedBeforeActivation` is therefore the invoker ("Files settings"), or for `?` the element that had focus before.
- **Explicit return target.** NcModal accepts `setReturnFocus`, but nothing in the chain passes it (F6). The wrong-return path is not blocked by configuration. It is unreachable only because activation is not delayed.
- **Escape.** NcModal's own `window` listener handles it, registered at `beforeMount`, which is before activation (F3).
- **Durations.** 250 to 300 ms, unaffected by reduced motion (F14). This does not matter for v8, because activation does not wait for the transition.

What FM-02's opening race should show:

- The first `focusin` inside the dialog is far less than 250 ms after the Enter keydown, about 1 task. It comes before transition classes are removed.
- Tab or Shift+Tab at any d in {0…500} never reaches a background control, and the return target is the invoker. **Expect PASS.**
- **At d = 0 only:** Chromium may handle the Tab keydown before focus-trap's delayed initial focus (`setTimeout` 0). Focus-trap then moves focus to the first tabbable element and the delayed initial focus keeps it there, so the first Tab looks "absorbed": focus is on the first tabbable instead of the second. Classify by "inside the dialog", not by position.
- Escape at any d closes the dialog (F3). The leave transition cancels the enter transition, and focus returns to the invoker. **Expect PASS.**
- The motion axis should show no difference (F14).

**H1-v9: prediction for Vue 3 dialogs only** (F15; for example `@nextcloud/dialogs` dialogs in FM-05):

- Before `afterEnter` (about 250 ms or more), Tab from the invoker moves focus to the next **background** control, because the dialog is teleported to the end of `body`.
- At activation, that background control is recorded as the return target.
- On close, focus goes there instead of to the invoker. This would be an APG FAIL, *timing-dependent*.
- Escape before activation closes the dialog when the trap stack is empty. If another trap is on the stack, for example a v8 modal underneath, the new dialog ignores Escape and **the underlying v8 modal closes instead** (F3 checks its own trap against the stack top). This is speculative; see H5.
- **Falsified if** traces show the first `focusin` inside a Vue 3 dialog before the transition ends.

### H2: Premature focus-trap deactivation. **Prediction: UX observations, no APG FAIL.**

- **Escape from a stable dialog:**
  1. `before-leave` deactivates the trap in the same task.
  2. Focus returns to the invoker after `setTimeout` 0 (F4, F5).
  3. The dialog keeps fading for about 250 ms.

  Focus is therefore on a background control while the dialog is still visible. **UX**, expected by design.
- **Escape then Tab at d < 250 ms:** focus moves from the invoker to the next background control while the dialog is still visible. **UX.**
- **Escape then Enter at d less than about 300 ms:** Enter activates the invoker, which sets `settingsOpened = true`, but it is still `true` (F7), so nothing happens. The dialog finishes closing and the **reopen is swallowed**. At d ≥ about 300 ms the dialog reopens normally. **UX, timing-dependent.** The tracer should show the click reaching the invoker with no dialog node added afterwards.
- **Reopen after any of these:** a new NcModal instance is created with a fresh trap. The return target is the invoker. **Expect PASS** [APG].
- **Rapid cycles:** every Enter within about 300 ms of the preceding Escape is swallowed. Focus never lands on `body`.
- **Falsified if** focus stays inside the dialog until it is removed, or if an Enter at d < 300 ms reopens it.

### H3: `?` scroll without focus placement. **Prediction: UX observation, no FAIL.**

- **Key matching.** No `shift` option is set, so `press('?')` (`shiftKey` false) and `press('Shift+Slash')` both match `event.key === '?'` (F12). **Both should open the dialog.**
- **Ignored cases.** The shortcut is ignored when the starting element is any input, including **file-row checkboxes** (F12). FM-03 must start on a non-input element, for example a row's name button or link. It is also ignored while any `.modal-mask` is visible, and when the user has disabled keyboard shortcuts.
- **Order of events:**
  1. The emit triggers the render in the first `nextTick` batch, and NcModal mounts.
  2. `showKeyboardShortcuts` resumes and starts the smooth scroll of `.dialog__content` to the shortcuts section.
  3. In the next microtask the trap activates. Its return target is the pre-`?` element.
  4. In a `setTimeout` 0 task, initial focus goes to the **first nav link ("General")** (F5, F8).

  So `scrollIntoView` runs **before** initial focus. The nav link is outside `.dialog__content`, so initial focus does **not** scroll the content back. The scroll handler is dead (F11), so no blur follows.
- **Expected observation.** Keyboard shortcuts is in view, but focus and `aria-current="true"` are on "General". The shortcuts section has no tabbable descendants (`NcHotkeyList` and `NcHotkey`; that `NcHotkey` renders no focusable element is assumed, not checked). So the number of Tab presses to the "first element of that section" is **unreachable by Tab**. The section is reachable through its nav link plus Enter, which focuses the section (F9). Tabbing into General's controls scrolls the content away from the shortcuts.
- **Classification.** APG allows initial focus on the first focusable element, so this is an observation, not FAIL. Vue #3088 is background.
- **Escape.** Focus returns to the pre-`?` element. **Expect PASS** [APG].
- Also record `scrollTop` of the `overflow: hidden` ancestors (`.dialog__wrapper`, `.modal-container__content`). `scrollIntoView` on the last section can scroll hidden-overflow ancestors once `.dialog__content` reaches its maximum scroll. Low likelihood.
- **Falsified if** initial focus lands inside `.dialog__content`, which would scroll it back, or if neither key variant opens the dialog.

### H4: Explicit focus removal. **Falsified on paper** at 1440×900.

- **Listener.** It is attached to `div[ref=settingsScroller]`, which is not a scroll container. `.dialog__content` is (F10, F11). Debounce 300 ms; code-initiated scrolls are excluded through `linkClicked` for 1000 ms. Neither matters while no `scroll` event reaches the handler.
- **A. Enter on a lower nav link.** Focus moves to `section[tabindex=-1]` inside the dialog. This was fixed upstream by PR #9101 and backported to v8.42.0 by #9108. It never moves to `body`. The next Tab goes to the first tabbable element inside that section, or for a section with no controls, the next tabbable element after it. **Expect PASS** [WCAG 2.4.3, APG].

  Browser note: in Chromium the anchor's default Enter action dispatches a synthetic `click`, so the handler runs twice (keydown and click). In Firefox the activation may target the newly focused section, so the handler runs once. Both are idempotent.
- **B. PageDown or ArrowDown on a focused nav link.** This scrolls the nav's own scroller, or nothing. `.dialog__content` is not an ancestor of the link. **Expect no focus change.**
- **C. Wheel over the content.** `.dialog__content` scrolls, but the bound `div` receives no `scroll` event, so there is no blur. Focus stays on the nav link. **Expect PASS.**

  Side observation [UX]: `selectedSection` is never cleared, so `aria-current` keeps pointing at a section that may have scrolled out of view.
- **After every variant:** Escape returns focus to the invoker. **Expect PASS.**
- The plan's note on browser differences after a blur to `body` does not apply while the trap is active. `focus-trap` intercepts Tab with a target outside its containers and sends it to the first tabbable (Shift+Tab to the last) in both browsers (F5).
- **Falsified if** the tracer sees `scroll` events on the inner `div` (log both elements), or sees `focusout` to `body` after a wheel scroll.

### H5: Competing focus-lifecycle mechanisms. **Leads**

1. **Double activation path (v8).** Activation is requested from `mounted()` and from `after-enter` (F1). It is guarded by `focusTrap`, which is checked *before* the `await` and assigned *after* it. A second trap could be created only if `after-enter` fired within the same microtask window. With the fixed 250 ms transitions this is not reachable. Expect no effect.
2. **Escape is not handled by the trap.** It is handled by NcModal's `window` listener (F3), and the parent state lags by 300 ms (F7). This is the cause of the H2 swallowed reopen.
3. **Three focus mechanisms in NcAppSettingsDialog.** Focus-trap initial focus (F5), `section.focus()` on navigation (F9), and the scroll-driven `blur()` (F10). The third is dead in this layout (F11), but it would become live if the CSS ever made the inner `div` the scroller. That would be a latent regression risk, not a current defect.
4. **Shared trap stack across library majors.** `window._nc_focus_trap` is shared by `@nextcloud/vue` 8 (focus-trap 7.8.0) in the Files bundle and the Vue 3 copies of `@nextcloud/vue` 9 (focus-trap 8.2.x) inside `@nextcloud/dialogs`, `@nextcloud/sharing` and `@nextcloud/password-confirmation`. The two versions push and pause each other's traps in one array, and the two NcModal majors read the stack top differently for Escape (F3 vs F15). **This is the best lead for FM-05:** a Vue 3 dialog opened while a v8 modal is open, or the reverse.
5. **Hidden v9 NcModal swallowing Tab page-wide** (vue#8723). If it occurs anywhere on the Files page, `tabTo` will fail in FM-01. It is already reported and fixed upstream but unreleased.

## 6. Implications for Phases 1 to 3

- **Phase 1:** pin images by digest. Confirm `@nextcloud/vue` 8.42.0 and `focus-trap` 7.8.0 in the shipped `dist/files-*.js`, and at runtime: `document.querySelector('.modal-mask').__vue__` should be set for Files settings.
- **Tracer:**
  - log `scroll` on **both** `.dialog__content` and `.app-settings__content > div`;
  - log `pageerror` and `console` errors;
  - record the Vue major of every dialog (`__vue__` vs `__vueParentComponent`);
  - record `aria-current` on nav links at checkpoints.
- **FM-02:** classify the d = 0 Tab by "inside the dialog", not by tab position (H1). Add a d = 300 to 350 ms sample to the closing race to locate the swallowed-reopen boundary. This is optional and is a plan change for the owner.
- **FM-03:** the starting element must not be an `input`, including checkboxes.
- **Motion axis:** expect identical results (F14). Any difference is itself a finding.

## 7. Open questions for the spike owner

1. **Plan §5 and §11.** Accept the correction that Files runs `@nextcloud/vue` 8.42.0, Vue 2.7.16 and `focus-trap` 7.8.0? The §11 references and the line ranges in `possible-directions.md` should point to v8.42.0.
2. **FM-02 scope.** H1 is falsified on paper for Files settings. Keep all 372 cells as controls, which is the plan default, or reduce the delays, for example to {0, 50, 250, 500}?
3. **FM-05 focus.** Should FM-05 first classify each dialog by Vue major, and give priority to Vue 3 dialogs and mixed v8/v9 stacking (H1-v9, H5 lead 4)?
