// Playwright Test config for the FM cases (plan §5 "Browser context", §6).
// Runs inside the pinned Playwright container:
//   VERSIONS=35 BROWSERS=chromium MOTIONS=no-preference,reduce npm run pw -- --repeat-each=3 fm/fm01
// Projects are the matrix axes version × browser × motion, named nc<version>-<browser>-<motion>.
// BROWSERS accepts chromium, firefox and chrome (stock Google Chrome, D4).
import { defineConfig } from '@playwright/test'

const urls = Object.fromEntries((process.env.NC_URLS ?? '33=http://nc33,34=http://nc34,35=http://nc35').split(',').map(s => s.split('=')))
const list = (name: string, dflt: string) => (process.env[name] || dflt).split(',').map(s => s.trim()).filter(Boolean)
const VERSIONS = list('VERSIONS', '35')
const BROWSERS = list('BROWSERS', 'chromium')
const MOTIONS = list('MOTIONS', 'no-preference')

const projects = VERSIONS.flatMap(v => BROWSERS.flatMap(b => MOTIONS.map(m => ({
	name: `nc${v}-${b}-${m}`,
	use: {
		browserName: (b === 'firefox' ? 'firefox' : 'chromium') as 'firefox' | 'chromium',
		...(b === 'chrome' ? { channel: 'chrome' } : {}),
		baseURL: urls[v],
		reducedMotion: m as 'reduce' | 'no-preference',
		ncVersion: v, ncBrowser: b, ncMotion: m,
	},
}))))

export default defineConfig({
	testDir: '.',
	testMatch: ['fm/**/*.spec.ts', 'selftest/**/*.spec.ts'],
	outputDir: '../test-results',
	reporter: [['list']],
	workers: 1, // timing-sensitive; also keeps run numbering race-free
	fullyParallel: false,
	retries: 0, // repeats are explicit (--repeat-each), never silent retries
	timeout: 180_000,
	use: {
		headless: true,
		viewport: { width: 1440, height: 900 },
		deviceScaleFactor: 1,
		locale: 'en-US',
		timezoneId: 'UTC',
		colorScheme: 'light',
		trace: 'retain-on-failure',
		actionTimeout: 15_000,
	},
	projects,
})
