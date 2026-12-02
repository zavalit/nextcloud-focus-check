// Screencast runs (not verdict runs): the lead A, L1 and L2 paths recorded as video with a focus overlay.
//   VERSIONS=35 BROWSERS=chromium npm run screencast            (then: npm run screencast:convert)
// Same browser context as tests/playwright.config.ts, plus video at the full viewport size.
import { defineConfig } from '@playwright/test'

const urls = Object.fromEntries((process.env.NC_URLS ?? '33=http://nc33,34=http://nc34,35=http://nc35').split(',').map(s => s.split('=')))
const list = (name: string, dflt: string) => (process.env[name] || dflt).split(',').map(s => s.trim()).filter(Boolean)
const VERSIONS = list('VERSIONS', '35')
const BROWSERS = list('BROWSERS', 'chromium')
const SIZE = { width: 1440, height: 900 }

export default defineConfig({
	testDir: '.',
	testMatch: ['screencast.spec.ts'],
	outputDir: '../test-results/screencast',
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
		video: { mode: 'on', size: SIZE },
		trace: 'off',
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
