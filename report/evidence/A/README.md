# Lead A: focus goes to `body` after the Move or copy picker closes

**Verdict: FAIL** on Nextcloud 33.0.11, 34.0.6 and 35.0.3, in Chromium and Firefox. Close button, Copy and Move each fail in all 10 runs per version and browser (11 for Close on 35 in Chromium). Duplicate status: **RELATED** ([duplicates.md](../../duplicates.md)).

## Steps

Keyboard only, as user `focus`, in `Projects/focus-fixtures/`. The folder is reset before each run. Spec: `tests/fm/lead-a.spec.ts`.

1. Open Files at `/apps/files/files?dir=/Projects/focus-fixtures`.
2. Press Tab until charlie.txt's row has focus, then Tab to its **Actions** button. This button is the invoker.
3. Press Enter to open the menu. Press ArrowDown until **Move or copy** has focus, then press **Space**. Space is used because Enter is affected by lead L1.
4. Wait until the picker "Choose destination" is stable. Focus is then in its filter field; the check `A-initial-focus-inside` passes in every run.
5. One of:
   - **Close:** Tab to the picker's **Close** button, then Enter.
   - **Copy:** Tab to the folder `single`, Enter (the picker opens it), Tab to **Copy to single**, Enter.
   - **Move:** the same, with **Move to single**. This removes charlie.txt's row.
6. Wait until the picker is gone, plus 1 s (1.5 s after Copy or Move). Then read where focus is.

## Expected and actual

| Condition | Expected [APG dialog] | Actual, every run |
|---|---|---|
| Close | Focus returns to charlie.txt's Actions button (the menu item no longer exists, so the menu button is the invoker). | Focus on `body`. The Actions button is still on the page. |
| Copy | The same. | Focus on `body`. The copy exists on the server (60/60). |
| Move | The row is removed, so focus goes to the next row (delta.txt), or to the file list. | Focus on `body`. The move happened on the server (60/60). |

The classification was registered before any run: `body` is FAIL; any other unexpected element is INCONCLUSIVE. No run was INCONCLUSIVE.

| Condition | 33 Chromium | 33 Firefox | 34 Chromium | 34 Firefox | 35 Chromium | 35 Firefox |
|---|---|---|---|---|---|---|
| Close | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 11/11 | FAIL 10/10 |
| Copy | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 |
| Move | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 |

## What the trace shows

The return target is lost while the picker opens, not when it closes. Excerpt from [runs/close-button-middle-33-chromium-r10/trace.txt](runs/close-button-middle-33-chromium-r10/trace.txt) (times from the Space on "Move or copy"):

```
+    0 ms  key Space  (target button[menuitem] "Move or copy")
+   25 ms  active row charlie.txt (route fileid 909)
+   81 ms  dialog-added #1 "Choose destination"
+  218 ms  activeElement = body                  ← the menu closed and removed the focused item
+  385 ms  focusin   input "Filter file list" (in dialog)
+  396 ms  focus-trap stack length 1             ← the trap activates and records body as its return target
   …       (Tab through the picker to "Close")
+  671 ms  key Enter  (target button "Close" (in dialog))
+  681 ms  focus-trap stack length 0
+  962 ms  activeElement = body                  ← the trap returns focus to body
+  974 ms  dialog-removed #1 "Choose destination"
+ 2065 ms  CHECKPOINT after-close: focus body
```

Across all 181 runs:

- the picker was added 69 to 394 ms after Space (median about 90 ms);
- focus fell to `body` at 160 to 660 ms (median about 220 ms);
- the trap moved focus into the picker at 335 to 849 ms (median about 385 ms).

Focus was on `body` before the trap activated in **181/181 runs**. In one run (34 Firefox, Copy, r10) the tracer took no `activeElement` sample in the gap. The `focusout` from the menu item at +286 ms and the next `focusin` at +393 ms show the gap.

Opening "Move or copy" also makes charlie.txt the active row (route `fileid`). After Close or Copy it stays active while focus is on `body`, so the next Enter on a non-input control would probably open charlie.txt (lead L1). This combination was not tested; it is recorded as a lead in STATE.md.

## Root cause (same at all three tags)

1. Files renders row actions with `close-after-click` ([FileEntryActions.vue L44-L73](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/components/FileEntry/FileEntryActions.vue#L44-L73)). `@nextcloud/vue` 8.42.0 then closes the menu with `closeMenu(false)` and does not return focus ([actionText.js L86-L90](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/mixins/actionText.js#L86-L90), [NcActions.vue L1427-L1462](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v8.42.0/src/components/NcActions/NcActions.vue#L1427-L1462)).
2. Files opens the picker with no focus option ([moveOrCopyAction.ts L279-L349](https://github.com/nextcloud/server/blob/v35.0.3/apps/files/src/actions/moveOrCopyAction.ts#L279-L349)). The `@nextcloud/dialogs` builder has no API for a return target ([filepicker-builder.ts L76-L92, v8.0.0](https://github.com/nextcloud-libraries/nextcloud-dialogs/blob/v8.0.0/lib/filepicker-builder.ts#L76-L92); the same in v7.6.0, which 33 and 34 ship).
3. NcModal 9.14.x starts its focus trap only on `@afterEnter`, after the fade ([NcModal.vue L432-L437](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L432-L437)). Its `setReturnFocus` is undefined by default ([L396-L417](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L396-L417)).
4. `focus-trap` records `document.activeElement` when it activates ([index.js L1100, 8.2.4](https://github.com/focus-trap/focus-trap/blob/v8.2.4/index.js#L1100)), here `body`. On close it returns focus there ([L512-L517](https://github.com/focus-trap/focus-trap/blob/v8.2.4/index.js#L512-L517)).

Full analysis: [notes/03-root-cause.md](../../../notes/03-root-cause.md).

## Representative runs

Each folder has the full run record (`rNN.jsonl`), screenshots at each checkpoint, and `trace.txt`.

| Folder | Screenshots |
|---|---|
| [runs/close-button-middle-33-chromium-r10](runs/close-button-middle-33-chromium-r10/) | landing, invoker focused, picker stable, after close |
| [runs/copy-middle-34-firefox-r10](runs/copy-middle-34-firefox-r10/) | landing, invoker focused, picker stable, picker in `single`, after close |
| [runs/move-middle-35-firefox-r10](runs/move-middle-35-firefox-r10/) | the same, for Move |

The screenshots show the page only. Focus on `body` has no visible indicator, so the run record is the evidence for where focus went. All 181 run records are in `results/raw/<version>/<browser>/no-preference/FM-08/` (git-ignored, kept locally).
