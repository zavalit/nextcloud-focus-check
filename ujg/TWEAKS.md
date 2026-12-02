# Tweak log (R6)

What the model could not say, kept for the Observability and Operability rewrite. The model uses ED as it is (owner decision 2). Nothing here is a walk result yet.

## Per bug: what UJG gives, what the tool adds

| Bug | UJG gives | The tool adds |
|---|---|---|
| A | The expectation and the means. `#move-or-copy` is an InvokingTransition listed on `#row`, and its exit "resumes the source State", so the user must be at that row again. `#bind-row` locates the row. | Nothing new. ED's runner rules only lack the sentence "after an invoked Journey's exit, check that the user is at the source State" (T1). |
| L2 | `#close` leaves the picker. | The key: the model names Escape in a private hint (T2). With it, the ordinary runner check fails from the picker's initial focus. |
| L1 | The path (Actions, then Move or copy) and the check "the picker must appear". | A verdict per key and per situation (T5). By ED's measure the keyboard requirement is met, because Space works. The situation "after ↓ in the list" is the tool's (a configuration). |
| B | The path to the Projects crumb and the check "Projects must open". | The same T5: by ED's measure, Enter works on a fresh page. Space never works on the crumb. Naming the file list as the culprit is K2 (T4). |

## Tweaks

| # | Gap or friction | Where in the model | Until it is fixed |
|---|---|---|---|
| T1 | **Closed (owner, 2026-12-02):** no new postcondition is needed. "Resumes the source State" already says the user is at that State, which on the keyboard means focus is in it. Only the runner rule list should say to check it. | `#close`, `#close-settings` | K3 |
| T2 | No way to leave a Journey without naming a key. **Owner proposal:** `defaultExit` on Journey, parallel to `defaultEntry`. Leaving the Journey takes it, and the platform adapter supplies the gesture (Escape for a modal dialog on the web). | `#mat-close-dismiss`, `#mat-close-settings-dismiss` | A ShortcutStep with `keyHint: Escape`, until `defaultExit` is in ED |
| T3 | No standard "current item" event. The row reached by list navigation shows only as a highlight. | `#current`, `#bind-row-current`, `#loc-row-highlight` | A producer-defined event and a CSS `CustomLocator` |
| T4 | A step's effect on sibling child Journeys has no observation hook, and Graph cannot say which source instance a destination instance comes from ("this crumb's folder"). | `#folder-page` and its children; `#go-to-folder`, `#open-item` | K2 in the tool: it compares the destination's key with the key of the instance the user was at |
| T5 | "Met by one working materialization" hides failures of one key, or of one situation (after ↓). | `#activation`, `#keyboard-profile` | The tool judges each key in each configuration |
| T6 | A MessageMeta and a Message for every accessible name, even a 180-character caption or a bare `${name}`. | `observability/messages.en.yamlld` | Done as specified |
| T7 | A SurfaceInstanceResolver cannot say which part of a name is the key. | `#key-name` (`${name}`), `#resolve-*` | A convention: the feature value names a MessageMeta argument |
| T8 | A MoveStep is one move; reaching a control past an unknown number of stops needs "move until". | Every located MoveStep | The adapter moves until the user is at a matching object |
| T9 | A documented app shortcut has no accessibility-API key source, so it needs a private hint. | `#mat-row-neighbors-*` | `keyHint` with the help text as source |
| T10 | `label` is a Graph term, so every module document needs the Graph context to label its nodes. | `surface/`, `observability/nc35.yamlld`, `operability/` | Graph context listed "for label only" |
| T11 | An exit has no Surface, so "the transition was taken" has nothing to bind. | `#picker-closed`, `#settings-closed` | The invoked Journey's State Surfaces are gone |
| T12 | Presence, activation and "current" are producer-defined events, so a generic tool needs a mapping. | `#presence`, `#activation`, `#current` | `events` in the app config |
