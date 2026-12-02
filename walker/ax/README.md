# R6 step 1: accessibility snapshots (nc35, Chromium)

Taken 2026-12-02T11:25:52.587Z by `walker/snapshot.spec.ts` (`npm run walk:snapshot`), as user `focus`, on `/apps/files/files?dir=/Projects/focus-fixtures`. Not a verdict run.

- `*.aria.yaml`: Playwright ARIA snapshot of the page (computed roles and accessible names).
- `*.stops.json`: focus stops reached by Tab (computed role and name of the focused element, href, context).

Screens: `folder-page`, `actions-menu` (first row, opened with Enter on a fresh page), `picker` (Space on "Move or copy"), `settings` (Enter on "Files settings", fresh page).

Fixture exit check afterwards: {"ok":true,"root":["Projects/","Reports/","readme.txt","todo.txt"],"destructive":{"Projects/focus-fixtures":["alpha.txt","bravo.txt","charlie.txt","delta.txt","echo.txt","single/"],"Projects/focus-fix
