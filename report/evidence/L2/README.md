# Lead L2: Escape does not close the Move or copy picker while focus is in its filter field

**Verdict: FAIL** on Nextcloud 33.0.11, 34.0.6 and 35.0.3, in Chromium and Firefox: 10/10 in every version and browser. The control (Escape after one Tab) passes 3/3 in every version and browser. Duplicate status: **NOVEL** ([duplicates.md](../../duplicates.md)).

The filter field is the picker's **initial focus**. A keyboard user who opens the picker and presses Escape at once cannot close it.

## Steps

Keyboard only, as user `focus`, in `Projects/focus-fixtures/`. Nothing is copied or moved. Spec: `tests/fm/lead-l2.spec.ts`.

1. Open the picker as in lead A: Tab to charlie.txt's **Actions** button, Enter, ArrowDown to **Move or copy**, Space.
2. Wait until the picker is stable. Precondition, checked before pressing anything else: focus is in the picker's input named "Filter file list" and the field is empty. It held in 78/78 runs.
3. One of:
   - **escape-filter-empty:** Escape.
   - **escape-after-tab** (control): Tab once (to "All files", a button in the picker), then Escape.
4. Wait up to 3 s for the picker to go, plus 0.5 s.

## Expected and actual

| Condition | Expected [APG dialog] | Actual, every run |
|---|---|---|
| Escape in the empty filter field | The picker closes. (If the field had text, clearing it first would be acceptable, but it was empty.) | The picker is still open after 3.5 s, with focus still in the field. |
| One Tab, then Escape (control) | The picker closes. | The picker closed. Focus then went to `body` (lead A). |

| Condition | 33 Chromium | 33 Firefox | 34 Chromium | 34 Firefox | 35 Chromium | 35 Firefox |
|---|---|---|---|---|---|---|
| Escape in the filter field | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 |
| One Tab, then Escape (control) | PASS 3/3 | PASS 3/3 | PASS 3/3 | PASS 3/3 | PASS 3/3 | PASS 3/3 |

## What the trace shows

From [runs/escape-filter-empty-34-firefox-r10/trace.txt](runs/escape-filter-empty-34-firefox-r10/trace.txt) (times from the Space on "Move or copy"):

```
+  365 ms  focusin   input "Filter file list" (in dialog)    ← the picker's initial focus
+  388 ms  focus-trap stack length 1
+  569 ms  CHECKPOINT dialog-stable: focus input "Filter file list" (in dialog)
+  670 ms  key Escape  (target input "Filter file list" (in dialog))
+ 4226 ms  CHECKPOINT after-escape: focus input "Filter file list" (in dialog)   ← nothing happened
```

The control ([runs/escape-after-tab-33-chromium-r03/trace.txt](runs/escape-after-tab-33-chromium-r03/trace.txt)):

```
+  568 ms  key Tab  (target input "Filter file list" (in dialog))
+  570 ms  focusin   button "All files" (in dialog)
+  632 ms  key Escape  (target button "All files" (in dialog))
+  641 ms  focus-trap stack length 0
+  913 ms  activeElement = body
+  935 ms  dialog-removed #1 "Choose destination"
```

## Root cause (same at all three tags)

- NcModal 9.14.x registers Escape as `useHotKey('Escape', …, { allowInModal: true })`, without `allowInInput` ([NcModal.vue L245-L251, v9.14.1](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L245-L251); the same in [v9.14.0](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.0/src/components/NcModal/NcModal.vue#L245-L251), which 33 ships). `useHotKey` ignores key events whose target is a text input, so Escape in the filter field never reaches the modal.
- The picker's first control is its filter field, an `NcTextField` with no Escape handler ([FilePickerNavigation.vue L7-L18, dialogs v8.0.0](https://github.com/nextcloud-libraries/nextcloud-dialogs/blob/v8.0.0/lib/components/FilePicker/FilePickerNavigation.vue#L7-L18); identical in v7.6.0).
- Nothing else closes the picker: the trap has `escapeDeactivates: false` ([NcModal.vue L405-L413](https://github.com/nextcloud-libraries/nextcloud-vue/blob/v9.14.1/src/components/NcModal/NcModal.vue#L405-L413)).
- Origin: [vue#7514](https://github.com/nextcloud-libraries/nextcloud-vue/pull/7514) (merged 2025-11-28) moved NcModal's Escape to `useHotKey`. The `allowInInput` option exists, but NcModal does not use it.

The same mechanism probably affects every v9 NcModal whose focus is in a text field. Those surfaces were not added as cases (plan rule).

Full analysis: [notes/03-root-cause.md](../../../notes/03-root-cause.md).

## Representative runs

| Folder | Screenshots |
|---|---|
| [runs/escape-filter-empty-34-firefox-r10](runs/escape-filter-empty-34-firefox-r10/) | landing, picker stable, after Escape (still open) |
| [runs/escape-after-tab-33-chromium-r03](runs/escape-after-tab-33-chromium-r03/) | landing, picker stable, after Tab, after Escape (closed) |

All 78 run records are in `results/raw/<version>/<browser>/no-preference/L2/` (git-ignored, kept locally).
