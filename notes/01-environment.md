# Phase 1: Environment

Date: 2026-11-30 · Harness commit: **none**. `git init` was run, but the commit was not made (see "Open items") · Machine-readable record: [results/environment.json](../results/environment.json), [results/runtime-gate.json](../results/runtime-gate.json)

## Outcome

- **Exit check: passed.** A scripted DOM check ran on all 3 instances in Chromium and Firefox. On every run the test user reached `/apps/files/files` with no visible dialog and the same 4 root entries: `Projects`, `Reports`, `readme.txt`, `todo.txt`.
- **Phase 1 gate: passed.** Files settings runs on `@nextcloud/vue` 8.42.0, `focus-trap` 7.8.0 and Vue 2.7.16 on 33.0.11, 34.0.6 and 35.0.3, so the Phase 0 predictions still apply.
  - **Shipped bundles:** `dist/files-main.js.license` and `dist/files-init.js.license` list these versions.
  - **Runtime:** the dialog was opened with Tab and Enter only. On every instance and browser, its `.modal-mask` exposes `__vue__` and no `__vueParentComponent`. The Vue version is 2.7.16.
  - **Owner chain at runtime:** `NcModal` → `NcDialog` → `NcAppSettingsDialog` → `FilesAppSettings` → `NcAppNavigation` → `FilesNavigation`, identical to desk check §4.

## Environment as built

| Item | Value |
|---|---|
| Host | macOS 26.6.2 (25G83), arm64, Docker Desktop 29.1.3, Compose 2.40.3 |
| Nextcloud images (arm64, pinned by index digest; the pulled digests match the Phase 0 Hub digests) | `nextcloud:33.0.11-apache@sha256:c62ca81a…48906`, `34.0.6-apache@sha256:82f16a47…43646`, `35.0.3-apache@sha256:f4418060…53d42` |
| `occ status` | 33.0.11.2, 34.0.6.2, 35.0.3.2 |
| Playwright | 1.65.1, image `mcr.microsoft.com/playwright:v1.65.1-noble@sha256:1507cbfc…5579` (arm64) |
| Browsers | Chromium 159.0.8154.6, Firefox 159.0 |
| Ports | 127.0.0.1:8033, 8034, 8035. The runner uses `http://nc33`, `http://nc34`, `http://nc35` on the Compose network. |

Files:

- [docker/compose.yml](../docker/compose.yml)
- [docker/hooks/post-installation/10-setup.sh](../docker/hooks/post-installation/10-setup.sh)
- [docker/local-test.env](../docker/local-test.env) (throwaway local credentials)
- [scripts/seed-fixtures.mjs](../scripts/seed-fixtures.mjs)
- [scripts/versions.mjs](../scripts/versions.mjs)
- [tests/phase1/landing-and-gate.mjs](../tests/phase1/landing-and-gate.mjs)

Reproduce:

1. `npm run up`
2. `npm run seed`
3. `npm run gate`
4. `npm run versions`

## Setup applied, and deviations from defaults

The hook ran once per instance, after installation and before Apache started. It applied the same settings to every instance:

- `default_language=en` and `default_locale=en_US`. The user `focus` also has `lang=en` and `locale=en_US`.
- `skeletondirectory=''` and `templatedirectory=''`. The user's home contains only the seeded fixtures.
- D2: non-admin user `focus`, in no groups.
- **D1, applied without disabling the app.** `firstrunwizard` shows its wizard while `version_compare(CHANGELOG_VERSION, <user pref firstrunwizard/show>, '>')` is true. When the user closes the wizard, its own `WizardController::disable()` stores the server's `major.minor.patch` in that preference. The hook stores the same value (`33.0.11`, `34.0.6`, `35.0.3`) with `occ user:setting`. This logic is identical on all three versions (same file hashes). **No app was disabled or installed.**

Fixtures:

- 2 folders and 4 files, uploaded through WebDAV as `focus`.
- Every file and folder has its mtime fixed at 2026-01-01T00:00:00Z.

Not changed, so not deviations:

- **Default app.** After login the user lands on `/apps/dashboard/`, the stock `dashboard,files` default. The harness opens `/apps/files` directly, as in FM-01 step 1.
- **Background jobs.** These stay in AJAX mode.

## Facts for later phases

- **Version detail Phase 0 did not have.** On 34 and 35, the nested Vue 3 bundled in Files is **3.5.45**, not 3.5.44. Inside the Files bundles, `@nextcloud/dialogs` is present twice: as 6.4.2 and 7.6.0 on 33 and 34, and as 6.4.2 and **8.0.0** on 35. `@nextcloud/sharing` is present as 0.3.0 and 0.4.0 on 33 and 34, and as 0.4.0 and **1.0.0-beta.4** on 35. The Vue major of each is determined at runtime in the FM-05 inventory.
- **The bundled app set differs by version.** 33 has 47 enabled apps, 34 has 50 and 35 has 51. 33 lacks `appstore`, `files_lock`, `office` and `sharing`, and 34 lacks `sharing`. These come with the releases; nothing was installed.
- **The Tab distance to "Files settings" from a fresh page load** is 26 presses on 33 and 35, and 24 on 34, in both browsers. Tab counts must never be hard-coded.
- **Trap stack at landing.** `window._nc_focus_trap` is 0 at landing and 1 while Files settings is open. No hidden dialog nodes were present at landing, so there is no sign of vue#8723 on the Files page.
- **Page and console errors:** none on any run.
- **Informal single-run observation (not an FM-01 result).** Initial focus landed on the "General" navigation link with `aria-current="true"`. Escape returned focus to "Files settings". The dialog was stable about 315 to 350 ms after Enter. This matches the Phase 0 predictions (F5, F8). FM-01 must still confirm it with the tracer.

## Open items

- **D3, harness commit.** `git init` was run. The local commit of the harness was **declined** when requested in this session, so `environment.json` records `harness.commit: null, dirty: true`. Results cannot carry a commit hash until the owner allows commits, or chooses another way to version the harness.
