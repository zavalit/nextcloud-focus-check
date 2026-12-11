# Tweak log (R6)

What the model could not say, kept for the Observability and Operability rewrite. The model uses ED as it is at spec-ujg `07813cd` (owner decision 2). T1 to T12 were logged while modeling. T13 and the walk note on T11 come from the walk of 2026-12-02; what the walk showed for each tweak is in [report/ujg-proof.md](../report/ujg-proof.md), "Tweaks".

## Per bug: what UJG gives, what the tool adds

With a keyboard, "the user is at the object that has focus" (ED Operability). The model uses only that; Files' hidden "active" row is app behavior and stays out of it (owner decision 9).

| Bug | UJG gives | The tool adds |
|---|---|---|
| A | The expectation and the means: `#move-or-copy` is an InvokingTransition listed on `#row`, its exit "resumes the source State", and `#bind-row` locates the row. | Nothing: ED runner rule 8 (spec `07813cd`) says to check that the user is at the resumed source occurrence (T1 closed). |
| L2 | `#dismiss` and its materialization: one ShortcutStep on the picker. With no start locator it starts "wherever the user is", so the plain runner check, run right after the picker opens (focus in the filter field), fails. | The Escape key, as a private hint (T9). Checking every other focus stop is the tool's K4. |
| C (new) | Everything: `#row-neighbors` is a move between rows, so focus must land in the neighboring row. The ↓/↑ hints come from Files' own help ("Go to file below/above"). | The key hints (T9). |
| L1 | The path (Actions, then Move or copy), the check "the picker must appear", and per-key checks: each gesture is performed once and each materialization is its own claim. | Nothing beyond test coverage: it walks the path "↓, then Move or copy", two materializations in a row. |
| B | The path to the Projects crumb, the check "Projects must open", and per-key checks as for L1. | The same test coverage ("↓, then Go to folder"), and naming the file list as the culprit (K2, T4). |

So every expected behavior and every verdict comes from the model and ED. The exceptions are the key hints (T9) and the coverage rule (which paths and stops to walk, plan2.md). K2's attribution (T4) is supporting evidence only.

## Tweaks

| # | Gap or friction | Where in the model | Until it is fixed |
|---|---|---|---|
| T1 | **Closed (spec `07813cd`):** no new postcondition was needed. "Resumes the source State" already says the user is at that State, which on the keyboard means focus is in it, and ED runner rule 8 now says to check it. | `#close`, `#dismiss`, `#close-settings`, `#dismiss-settings` | K3 |
| T2 | **Closed (spec `0b493a3`):** a dismiss is its own local Transition into an exit. The key stays out of Graph and lives in the materialization (T9). | `#dismiss`, `#dismiss-settings` | Done |
| T3 | **Closed (owner decision 9): not a UJG gap.** Being at a member means focus is in it. Files' hidden active row, which moves without focus, is lead C. Its CSS class is only a safety guard in the app config. | `#bind-row` | Done |
| T4 | A step's effect on sibling child Journeys has no observation hook, and Graph cannot say which source instance a destination instance comes from ("this crumb's folder"). | `#folder-page` and its children; `#go-to-folder`, `#open-item` | K2 in the tool: the destination's key is compared with the keys of the source State's instances on the page |
| T5 | **Closed (spec `0b493a3`):** every activation gesture is checked on its own, and each materialization is its own claim. | `#activation`, every ActivationStep | Done |
| T6 | A MessageMeta and a Message for every accessible name, even a 180-character caption or a bare `${name}`. | `observability/messages.en.yamlld` | Done as specified |
| T7 | A SurfaceInstanceResolver cannot say which part of a name is the key. | `#key-name` (`${name}`), `#resolve-*` | A convention: the feature value names a MessageMeta argument |
| T8 | A MoveStep is one move; reaching a control past an unknown number of stops needs "move until". | Every located MoveStep | The adapter moves until the user is at a matching object |
| T9 | A shortcut that the accessibility API does not expose (no `aria-keyshortcuts`) needs a private hint, even when it is documented or standard. | `#mat-row-neighbors-*` (Files help), `#mat-dismiss*` (APG) | `keyHint` in Core `extensions`, with its source |
| T10 | `label` is a Graph term, so every module document needs the Graph context to label its nodes. | `surface/`, `observability/nc35.yamlld`, `operability/` | Graph context listed "for label only" |
| T11 | An exit has no Surface, so "the transition was taken" has nothing to bind. Walk: every picker exit was recorded as `#close\|#copy\|#move\|#dismiss`, so a close cannot be told from a dismiss. | `#picker-closed`, `#settings-closed` | The invoked Journey's State Surfaces are gone |
| T12 | Presence and activation are producer-defined events, so a generic tool needs a mapping. | `#presence`, `#activation` | `events` in the app config |
| T13 | **From the walk.** With a keyboard, being at a destination means focus is in it, but ED runner rule 8 requires that only after an invoked Journey's exit. After an OutgoingTransition into a Journey's entry, ED does not say where the user must be. Focus was on `body` after every folder change (6/6 runs). | `#go-to-folder`, `#open-item` (`toEntry` `#files`); `#files`' entry | K3 after an OutgoingTransition is a UX note only |
