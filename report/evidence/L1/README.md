# Lead L1: Enter runs the active file's action instead of the focused control's

**Verdict: FAIL** on Nextcloud 33.0.11, 34.0.6 and 35.0.3, in Chromium and Firefox. In every version and browser:

- Enter on a row's Actions button and Enter on a menu item each fail 10/10.
- The impact check (Enter on "New") fails 10/10.
- The Space control passes 3/3, so there is no WCAG 2.1.1 failure: Space still works.

Duplicate status: **RELATED** ([duplicates.md](../../duplicates.md)).

## Steps

Keyboard only, as user `focus`, in `Projects/focus-fixtures/`. The folder is reset before each run. Spec: `tests/fm/lead-l1.spec.ts`.

1. Open Files at `/apps/files/files?dir=/Projects/focus-fixtures`. No row is active.
2. Press Tab until charlie.txt's row has focus, then Tab to its **Actions** button.
3. Press **ArrowDown once**. Files' list navigation makes the *first* row active, the folder `single`; focus stays on the Actions button. The run continues only if both hold, which they did in 198/198 runs.
   - Safety guard: Enter is pressed only when the active row is the folder `single`. The default action of a text file would open it in Text, which locks the file.
4. One of:
   - **enter-on-actions:** Enter on the same Actions button.
   - **enter-on-menuitem:** Space opens the menu; ArrowDown to **Move or copy**; Enter.
   - **space-on-menuitem** (control): the same, with Space on the item.
   - **impact-new** (evidence): Shift+Tab back to **New** in the header; Enter.
5. Wait 1.5 s, then read the route, the open menu or picker, and focus.

## Expected and actual

| Condition | Expected [APG menu button, menu] | Actual, every run |
|---|---|---|
| Enter on the Actions button | Its menu opens. | Files opened the folder `single` (the active row's default action). No menu. Focus fell to `body` as the row list re-rendered. |
| Enter on the menu item "Move or copy" | The item runs: the picker opens. | Files opened `single`. No picker. |
| Space on the same item (control) | The picker opens. | The picker opened. |
| Enter on "New" (impact check) | Its menu opens. | Files opened `single`. No menu; focus stayed on "New". |

| Condition | 33 Chromium | 33 Firefox | 34 Chromium | 34 Firefox | 35 Chromium | 35 Firefox |
|---|---|---|---|---|---|---|
| Enter on the Actions button | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 |
| Enter on the menu item | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 |
| Space on the menu item (control) | PASS 3/3 | PASS 3/3 | PASS 3/3 | PASS 3/3 | PASS 3/3 | PASS 3/3 |
| Enter on "New" (impact) | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 |

The route changed into `single` 13 to 46 ms after Enter (median 20 ms), in 180/180 Enter runs.

## What the trace shows

From [runs/enter-on-actions-34-chromium-r10/trace.txt](runs/enter-on-actions-34-chromium-r10/trace.txt) (times from the ArrowDown):

```
+    0 ms  key ArrowDown  (target button "Actions")        ← charlie.txt's Actions button
+   15 ms  active row single (route fileid 1805)           ← the first row becomes active; focus stays
+  350 ms  CHECKPOINT after-arrowdown: focus button "Actions"
+  442 ms  key Enter  (target button "Actions")
+  466 ms  route /apps/files/files/1805?dir=/Projects/focus-fixtures/single   ← the folder opens; no menu
+  526 ms  activeElement = body
+ 1987 ms  CHECKPOINT after-enter: focus body
```

The same happens with Enter on the focused menu item ([runs/enter-on-menuitem-33-firefox-r10/trace.txt](runs/enter-on-menuitem-33-firefox-r10/trace.txt)): Enter at +701 ms, route into `single` at +714 ms. With Space on the item ([runs/space-on-menuitem-35-chromium-r03/trace.txt](runs/space-on-menuitem-35-chromium-r03/trace.txt)), the picker opens.

## Root cause (same at all three tags)

- **The active row.** `FilesListVirtual` registers the arrow keys through `useHotKey` ([FilesListVirtual.vue L238-L246](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FilesListVirtual.vue#L238-L246)). With no active row, the first ArrowDown makes the first row active ([L403-L430](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FilesListVirtual.vue#L403-L430)).
  - `useHotKey` ignores only inputs, text areas, selects, contenteditable, and the page while a modal is visible ([useHotKey L70-L91](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/composables/useHotKey/index.ts#L70-L91)).
  - The NcActions trigger handles only Escape, so arrows reach the page ([NcActions.vue L1623-L1632](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcActions/NcActions.vue#L1623-L1632)).
- **The Enter hotkey.** Every row registers a window-level Enter hotkey ([FileEntry.vue L279-L281](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FileEntry.vue#L279-L281)). On the active row, it calls `preventDefault()` and `stopPropagation()` and runs the default action ([L286-L301](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FileEntry.vue#L286-L301)).
- **Why it runs first.** `useHotKey` passes `passive: !prevent` ([L205-L209](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/composables/useHotKey/index.ts#L205-L209)). vueuse 11.3.0 hands that value on as the fourth argument of `addEventListener`, which reads it as `capture` ([onKeyStroke L67-L82](https://github.com/vueuse/vueuse/blob/v11.3.0/packages/core/onKeyStroke/index.ts#L67-L82)). So the hotkey runs in the capture phase, before the focused control, and cancels the key.
- **Space is not affected.** The row hotkey above listens for Enter only. Space reaches the focused menu item, and the item runs (18/18).

Full analysis, including why server#62367 kept this case: [notes/03-root-cause.md](../../../notes/03-root-cause.md).

## Representative runs

| Folder | Screenshots |
|---|---|
| [runs/enter-on-actions-34-chromium-r10](runs/enter-on-actions-34-chromium-r10/) | landing, Actions focused, after ArrowDown, after Enter (inside `single`) |
| [runs/enter-on-menuitem-33-firefox-r10](runs/enter-on-menuitem-33-firefox-r10/) | landing, Actions focused, after ArrowDown, item focused, after Enter |
| [runs/space-on-menuitem-35-chromium-r03](runs/space-on-menuitem-35-chromium-r03/) | the same, with the picker open after Space |
| [runs/impact-new-35-firefox-r10](runs/impact-new-35-firefox-r10/) | landing, Actions focused, after ArrowDown, "New" focused, after Enter |

All 198 run records are in `results/raw/<version>/<browser>/no-preference/L1/` (git-ignored, kept locally).
