// R6 walker runs: a generic tool walks the app from the UJG model (walker/checks.json).
//   VERSIONS=35 BROWSERS=chromium npm run walk
// Step 1's accessibility snapshots (throwaway, not verdict runs) use the same config:
//   docker compose -f docker/compose.yml run --rm -e VERSIONS -e BROWSERS -e WALK_SNAPSHOT=1 playwright \
//     npx playwright test -c walker/playwright.config.ts
// Copied from screencast/playwright.config.ts, without video. Same browser context as tests/playwright.config.ts.
import { defineConfig } from '@playwright/test'

const urls = Object.fromEntries((process.env.NC_URLS ?? '33=http://nc33,34=http://nc34,35=http://nc35').split(',').map(s => s.split('=')))
const list = (name: string, dflt: string) => (process.env[name] || dflt).split(',').map(s => s.trim()).filter(Boolean)
const VERSIONS = list('VERSIONS', '35')
const BROWSERS = list('BROWSERS', 'chromium')
const SIZE = { width: 1440, height: 900 }

export default defineConfig({
	testDir: '.',
	testMatch: [process.env.WALK_SNAPSHOT ? 'snapshot.spec.ts' : 'walk.spec.ts'],
	outputDir: '../test-results/walker',
	reporter: [['list']],
	workers: 1,
	fullyParallel: false,
	retries: 0,
	timeout: 180_000,
	use: {
		headless: true,
		viewport: SIZE,
		deviceScaleFactor: 1,
		locale: 'en-US',
		timezoneId: 'UTC',
		colorScheme: 'light',
		reducedMotion: 'no-preference',
		trace: 'retain-on-failure',
		actionTimeout: 15_000,
	},
	projects: VERSIONS.flatMap(v => BROWSERS.map(b => ({
		name: `nc${v}-${b}`,
		use: {
			browserName: (b === 'firefox' ? 'firefox' : 'chromium') as 'firefox' | 'chromium',
			...(b === 'chrome' ? { channel: 'chrome' } : {}),
			baseURL: urls[v],
			ncVersion: v, ncBrowser: b, ncMotion: 'no-preference',
		},
	}))),
})
