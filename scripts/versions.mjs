#!/usr/bin/env node
// Write results/environment.json (plan §5 "Recorded versions"). Runs on the host; needs docker and network.
// Merges results/runtime-gate.json (browser versions, runtime Vue version of each dialog) when present.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { harnessVersion } from './harness-version.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim()
const tryJson = s => { try { return JSON.parse(s) } catch { return s } }
const compose = (...args) => sh('docker', ['compose', '-f', 'docker/compose.yml', ...args])
const occ = (svc, ...args) => compose('exec', '-T', '-u', 'www-data', svc, 'php', 'occ', ...args)

const INSTANCES = { nc33: 'v33.0.11', nc34: 'v34.0.6', nc35: 'v35.0.3' }
const WATCH = ['vue', '@nextcloud/vue', 'focus-trap', 'tabbable', '@nextcloud/dialogs', '@nextcloud/sharing', '@nextcloud/password-confirmation']
const BUNDLES = ['files-main.js', 'files-init.js']

function parseLicense(text) {
	const out = {}
	for (const m of text.matchAll(/^- (\S+)\n\s+- version: (\S+)/gm)) {
		if (WATCH.includes(m[1])) (out[m[1]] ??= []).push(m[2])
	}
	for (const k in out) out[k] = [...new Set(out[k])].sort()
	return out
}

async function lockfileVersions(tag, path) {
	const url = `https://raw.githubusercontent.com/nextcloud/server/${tag}/${path}`
	const res = await fetch(url)
	if (!res.ok) return { url, error: res.status }
	const text = await res.text()
	const lock = tryJson(text)
	if (typeof lock !== 'object' || !lock.packages) return { url, bytes: text.length, note: 'no packages map' }
	const found = {}
	for (const [key, meta] of Object.entries(lock.packages)) {
		const name = key.replace(/^.*node_modules\//, '')
		if (key.includes('node_modules/') && WATCH.includes(name)) found[key] = meta.version
	}
	return { url, packages: found }
}

const configured = tryJson(compose('config', '--format', 'json')).services
const env = {
	generatedAt: new Date().toISOString(),
	// D3: commit + content hash. dirtyHarnessFiles lists uncommitted changes in the hashed folders only.
	harness: {
		...harnessVersion(),
		dirtyHarnessFiles: (() => { try { return sh('git', ['status', '--porcelain', '--', 'docker', 'fixtures', 'scripts', 'tests']).split('\n').filter(Boolean) } catch { return null } })(),
		localTestEnvTracked: (() => { try { return sh('git', ['ls-files', 'docker/local-test.env']).length > 0 } catch { return null } })(),
	},
	host: {
		os: (() => { try { return sh('sw_vers', ['-productVersion']) + ' (' + sh('sw_vers', ['-buildVersion']) + ')' } catch { return sh('uname', ['-sr']) } })(),
		arch: sh('uname', ['-m']),
		docker: tryJson(sh('docker', ['version', '--format', '{{json .Server}}'])),
		dockerCompose: sh('docker', ['compose', 'version', '--short']),
		node: process.version,
	},
	instances: {},
}
const docker = env.host.docker
env.host.docker = { version: docker.Version, os: docker.Os, arch: docker.Arch, kernel: docker.KernelVersion }

for (const [svc, tag] of Object.entries(INSTANCES)) {
	const cid = compose('ps', '-q', svc)
	const imageId = sh('docker', ['inspect', cid, '--format', '{{.Image}}'])
	const inst = {
		tag,
		configuredImage: configured[svc].image,
		runningImageId: imageId,
		runningRepoDigests: tryJson(sh('docker', ['image', 'inspect', imageId, '--format', '{{json .RepoDigests}}'])),
		imageArch: sh('docker', ['image', 'inspect', imageId, '--format', '{{.Architecture}}']),
		occStatus: tryJson(occ(svc, 'status', '--output=json')),
		setup: {
			default_language: occ(svc, 'config:system:get', 'default_language'),
			default_locale: occ(svc, 'config:system:get', 'default_locale'),
			skeletondirectory: occ(svc, 'config:system:get', 'skeletondirectory'),
			templatedirectory: occ(svc, 'config:system:get', 'templatedirectory'),
			focusUser: tryJson(occ(svc, 'user:info', 'focus', '--output=json')),
			firstrunwizardShow: occ(svc, 'user:setting', 'focus', 'firstrunwizard', 'show'),
			focusAdmin: tryJson(occ(svc, 'user:info', 'focus-admin', '--output=json')),
			focusAdminFirstrunwizardShow: occ(svc, 'user:setting', 'focus-admin', 'firstrunwizard', 'show'),
		},
		enabledApps: Object.keys(tryJson(occ(svc, 'app:list', '--enabled', '--output=json')).enabled ?? {}).sort(),
		shippedBundles: {},
		lockfiles: {
			'build/frontend-legacy': await lockfileVersions(tag, 'build/frontend-legacy/package-lock.json'),
			root: await lockfileVersions(tag, 'package-lock.json'),
		},
	}
	const fu = inst.setup.focusUser
	if (fu && typeof fu === 'object') inst.setup.focusUser = { user_id: fu.user_id, enabled: fu.enabled, groups: fu.groups, language: fu.language, locale: fu.locale }
	const fa = inst.setup.focusAdmin
	if (fa && typeof fa === 'object') inst.setup.focusAdmin = { user_id: fa.user_id, enabled: fa.enabled, groups: fa.groups }
	inst.digestMatchesPin = inst.runningRepoDigests.some(d => configured[svc].image.endsWith(d.split('@')[1]))
	for (const b of BUNDLES) {
		inst.shippedBundles[b] = parseLicense(compose('exec', '-T', svc, 'cat', `/var/www/html/dist/${b}.license`))
	}
	env.instances[svc] = inst
	console.log(`${svc}: ${inst.occStatus.versionstring} digestMatchesPin=${inst.digestMatchesPin} apps=${inst.enabledApps.length} `
		+ `files-main @nextcloud/vue=${inst.shippedBundles['files-main.js']['@nextcloud/vue']} focus-trap=${inst.shippedBundles['files-main.js']['focus-trap']} vue=${inst.shippedBundles['files-main.js'].vue}`)
}

// Same enabled-app list everywhere? (No extra apps are installed; differences are version-bundled apps.)
const appSets = Object.fromEntries(Object.entries(env.instances).map(([k, v]) => [k, v.enabledApps]))
const all = [...new Set(Object.values(appSets).flat())].sort()
env.enabledAppDiff = Object.fromEntries(Object.entries(appSets).map(([k, apps]) => [k, { missing: all.filter(a => !apps.includes(a)) }]))

const gatePath = join(root, 'results/runtime-gate.json')
if (existsSync(gatePath)) {
	const gate = JSON.parse(readFileSync(gatePath, 'utf8'))
	env.playwright = { version: gate.playwright, image: configured.playwright?.image, browsers: gate.browsers, contextOptions: gate.contextOptions }
	env.runtime = {
		source: 'results/runtime-gate.json', generatedAt: gate.generatedAt, landingOk: gate.landingOk, gateOk: gate.gateOk,
		identicalFileLists: gate.identicalFileLists,
		dialogs: [
			...gate.runs.map(r => ({ instance: `nc${r.version}`, browser: r.browser, dialog: 'Files settings', vue: r.gate?.maskVue ?? null })),
			...(gate.adminRuns ?? []).map(r => ({ instance: `nc${r.version}`, browser: r.browser, dialog: 'Edit account', exists: r.editDialog?.exists ?? null, vue: r.editDialog?.dialog?.vue ?? null })),
		],
		adminGateOk: gate.adminGateOk ?? null,
	}
}

mkdirSync(join(root, 'results'), { recursive: true })
writeFileSync(join(root, 'results/environment.json'), JSON.stringify(env, null, 2) + '\n')
console.log(`wrote results/environment.json (harness ${env.harness.commit?.slice(0, 10) ?? 'none'}, content ${env.harness.contentHash.sha256.slice(0, 12)}, ${env.harness.dirtyHarnessFiles?.length ?? '?'} dirty harness files, local-test.env tracked: ${env.harness.localTestEnvTracked})`)
