# Step 3 summary: confirmation on 33, 34 and 35 (plan R5)

2026-11-30. Plan step 3: confirm every FAIL on Nextcloud 33.0.11, 34.0.6 and 35.0.3, in Chromium and Firefox, 10 runs each. Give the root cause and run the full duplicate search. The owner added the controls (3 runs per cell) and raised the budget to 250 tool calls.

## Outcome

**All three leads reproduce on every tested version and browser, as predicted.**

- 42 FAIL cells: 10/10 each, and 11/11 for the Close button on 35 in Chromium.
- 12 control cells: PASS.
- No cell is FLAKY, BLOCKED or INCONCLUSIVE.
- Root causes are the same at all three release tags. Duplicate status: **A RELATED, L1 RELATED, L2 NOVEL**.

| Lead, condition | 33 Chromium | 33 Firefox | 34 Chromium | 34 Firefox | 35 Chromium | 35 Firefox |
|---|---|---|---|---|---|---|
| A, picker closed with its Close button | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 11/11 | FAIL 10/10 |
| A, Copy to `single` | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 |
| A, Move to `single` (row removed) | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 |
| L1, Enter on the row's Actions button | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 |
| L1, Enter on the menu item "Move or copy" | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 |
| L1, Space on the same item (control, WCAG 2.1.1) | PASS 3/3 | PASS 3/3 | PASS 3/3 | PASS 3/3 | PASS 3/3 | PASS 3/3 |
| L1, Enter on "New" (impact check, evidence) | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 |
| L2, Escape in the empty filter field | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 | FAIL 10/10 |
| L2, one Tab, then Escape (control, evidence) | PASS 3/3 | PASS 3/3 | PASS 3/3 | PASS 3/3 | PASS 3/3 | PASS 3/3 |

Every cell is also in `results/matrix.md` and `results/summary.json`.

## Runs

- **457 runs** in these 54 cells:
  - 77 on 35 in Chromium from steps 1.4 and 2 (2026-11-30 15:57 to 17:34 UTC);
  - 380 in step 3 (19:54 to 22:24 UTC): a 45-run smoke pass, then a batch of 335 runs.
- **Harness.**
  - Step 3 runs: commit `38321f9`, content hash `a818a7f1cb44`.
  - Step 2 runs: commit `8432c5c` plus the specs later committed unchanged in `38321f9`, so the same content hash.
  - One run, the Close button r01 on 35 in Chromium, comes from step 1.4 (`1eb4e4e`, hash `44725e45c4d1`).
- **Environment.** Nextcloud 33.0.11, 34.0.6 and 35.0.3; Playwright 1.65.1 with Chromium 159.0.8154.6 and Firefox 159.0. Input was `page.keyboard` only: trusted events through CDP (Chromium) or Juggler (Firefox), not OS input.
- **Cost.** About 22 s per run: page load and Tab to the row about 6 s, the case 0.5 to 7 s, fixture reset and exit check 10 to 20 s.

## What was checked in every run

- Each run has exactly one verdict check (A also has `A-initial-focus-inside`, which passed in every run). No check is BLOCKED or INCONCLUSIVE.
- The fixtures were reset before each run and unchanged after it.
- The server listing after the action confirms that Copy copied charlie.txt into `single` (60/60) and Move moved it (60/60).
- Page errors: 78, all `ResizeObserver loop completed with undelivered notifications.` (most on 33 in Chromium). This is a benign browser notification and unrelated to focus.
- **Mechanism, A.** At the check, focus was on `body` in 181/181 runs.
  - Focus left the menu item, and nothing held it until the picker's trap moved focus into the filter field: 181/181 runs.
  - After Space: picker added at 69 to 394 ms; menu item removed and focus on `body` at 160 to 660 ms; focus in the picker at 335 to 849 ms.
  - Medians are about 90, 220 and 385 ms.
  - In 1 run (34 Firefox, Copy, r10) the tracer took no `activeElement` sample in the 107 ms gap. Its `focusout` and `focusin` events show the gap.
- **Mechanism, L1.**
  - The first ArrowDown made the folder `single` the active row, and focus stayed on the Actions button: 198/198 runs.
  - After Enter, the route changed into `single` 13 to 46 ms later (median 20), and no menu or picker opened: 180/180.
  - Space opened the picker: 18/18.
- **Mechanism, L2.**
  - Escape in the filter field: the picker was still open 3 s later, with focus in the field, 60/60.
  - Control: after one Tab, Escape closed the picker, 18/18. Focus then went to `body` (lead A's mechanism).

## Root cause and duplicates

Details, with permalinks at the release tags and the shipped library versions: [03-root-cause.md](03-root-cause.md). Duplicate search, with every query and hit: [report/duplicates.md](../report/duplicates.md).

- **A.** Row menu items close the menu without returning focus (`@nextcloud/vue` 8.42.0, `closeMenu(false)`). NcModal 9.14.x starts its trap only after the fade, so `focus-trap` records `body` as the element to return to. No layer passes a return target: Files, `@nextcloud/dialogs` and NcModal. **RELATED** to server#43270 (same mechanism, fixed only in user status).
- **L1.** Files' per-row Enter hotkey runs the active row's default action. `useHotKey` registers it in the capture phase through vueuse 11.3.0 `onKeyStroke`, and it ignores only inputs and modals. So it runs before the focused control and cancels the key. **RELATED** to server#62245: same handler, no active row. Its fix (#62367, backported to 33 and 34) limits the hotkey to an active row, which is L1's case.
- **L2.** NcModal 9.14.x registers Escape through `useHotKey` without `allowInInput`, and the picker's initial focus is the filter text field. **NOVEL**; its origin is vue#7514.
- The relevant sources are identical at all three tags, apart from import paths and one unrelated button condition. All three root causes are unchanged on the upstream default branches, and no open PR addresses them (2026-11-30).

## Deviations and notes

- 35 in Chromium was not re-run in step 3. Its step 2 runs already meet the step 3 counts with the same harness content.
- The Close button cell on 35 in Chromium has 11 runs. r01 comes from step 1.4, on an earlier harness; without it the cell is still FAIL 10/10.
- The new lead from step 2 (opening "Move or copy" makes its row the active row, so after Close or Copy the next Enter would act on charlie.txt) was not tested. Under the plan rule "no new cases", it stays a lead.
- Patches 33.0.12, 34.0.7 and 35.0.4 (due 2026-12-10) are not tested.
- Representative runs (JSONL, screenshots and a trace excerpt for each condition) are copied to `report/evidence/<lead>/runs/`.
