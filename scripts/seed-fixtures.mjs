#!/usr/bin/env node
// Upload fixtures/ to the test user's home on every instance through WebDAV, then run the exit check.
// Idempotent: folders that exist are kept, files are overwritten, and mtimes are fixed so the
// "Modified" column is identical on every instance.
//
// Usage:
//   node scripts/seed-fixtures.mjs [33=http://localhost:8033 ...]           full seed + exit check
//   node scripts/seed-fixtures.mjs --reset [33=http://localhost:8033 ...]   reset only the destructive folder
//   node scripts/seed-fixtures.mjs --check [33=http://localhost:8033 ...]   exit check only, changes nothing
//
// A full seed overwrites every file, and Nextcloud keeps the old content as a file version. To repair
// one instance, seed only that one, then run `occ versions:cleanup <user>` there.
//
// --reset (plan §5, catch-up C2): delete Projects/focus-fixtures/, empty the test user's trash,
// upload the folder again and verify it. Destructive cases (FM-06, FM-08) call resetDestructive()
// before every run. Inside the Playwright container, pass service URLs, e.g. 35=http://nc35.
//
// Exit check: the root listing equals the top level of fixtures/ (Phase 1: Projects, Reports,
// readme.txt, todo.txt), Projects/focus-fixtures/ holds exactly its fixture files and the
// single-file subfolder, every fixture file has the content of fixtures/ and the fixed mtime (R5: a
// Phase 2b probe typed into todo.txt on 35, and the listing check alone did not notice), and the trash
// is empty after a reset.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const env = Object.fromEntries(readFileSync(join(root, 'docker/local-test.env'), 'utf8')
	.split('\n').filter(l => /^[A-Z_]+=/.test(l)).map(l => l.split(/=(.*)/s).slice(0, 2)))
const user = env.FOCUS_USER
const auth = 'Basic ' + Buffer.from(`${user}:${env.FOCUS_USER_PASSWORD}`).toString('base64')
const MTIME = 1767225600 // 2026-01-01T00:00:00Z
export const DESTRUCTIVE_DIR = 'Projects/focus-fixtures'

const fixturesDir = join(root, 'fixtures')
function walk(dir) {
	return readdirSync(dir).filter(n => n !== '.DS_Store').sort().flatMap(name => {
		const p = join(dir, name)
		const rel = relative(fixturesDir, p).split(sep).join('/')
		return statSync(p).isDirectory() ? [{ rel, dir: true }, ...walk(p)] : [{ rel, dir: false, path: p }]
	})
}
const entries = walk(fixturesDir)
const enc = rel => rel.split('/').map(encodeURIComponent).join('/')
const sha256 = buf => createHash('sha256').update(buf).digest('hex')
const PROPPATCH_MTIME = `<?xml version="1.0"?><d:propertyupdate xmlns:d="DAV:"><d:set><d:prop><d:lastmodified>${MTIME}</d:lastmodified></d:prop></d:set></d:propertyupdate>`
const PROPFIND = '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:getlastmodified/><d:resourcetype/></d:prop></d:propfind>'

async function req(base, method, path, init = {}) {
	return fetch(`${base}${path}`, { method, ...init, headers: { Authorization: auth, ...init.headers } })
}
const files = rel => `/remote.php/dav/files/${user}/${enc(rel)}`
const TRASH = `/remote.php/dav/trashbin/${user}/trash`

async function list(base, path) {
	const r = await req(base, 'PROPFIND', path, { headers: { Depth: '1', 'Content-Type': 'application/xml' }, body: PROPFIND })
	if (r.status !== 207) return { status: r.status, items: null }
	const xml = await r.text()
	const self = decodeURIComponent(new URL(`${base}${path}`).pathname).replace(/\/?$/, '/')
	const items = [...xml.matchAll(/<d:href>([^<]+)<\/d:href>/g)].map(m => decodeURIComponent(m[1]))
		.filter(h => h.replace(/\/?$/, '/') !== self).map(h => h.slice(self.length)).sort()
	return { status: r.status, items }
}

async function upload(base, subset, log) {
	for (const e of subset) {
		if (e.dir) {
			const r = await req(base, 'MKCOL', files(e.rel))
			if (![201, 405].includes(r.status)) throw new Error(`MKCOL ${e.rel}: ${r.status}`)
			log.push(`MKCOL ${e.rel} ${r.status}`)
		} else {
			const r = await req(base, 'PUT', files(e.rel), { body: readFileSync(e.path), headers: { 'X-OC-Mtime': String(MTIME) } })
			if (![201, 204].includes(r.status)) throw new Error(`PUT ${e.rel}: ${r.status}`)
			log.push(`PUT ${e.rel} ${r.status}`)
		}
	}
}

// Folder mtimes are bumped by uploads and deletions; set them back last, deepest first.
async function fixFolderMtimes(base, dirs, log) {
	for (const rel of [...dirs].sort((a, b) => b.split('/').length - a.split('/').length)) {
		const r = await req(base, 'PROPPATCH', files(rel), { body: PROPPATCH_MTIME, headers: { 'Content-Type': 'application/xml' } })
		log.push(`PROPPATCH ${rel} ${r.status}`)
	}
}

// Expected listings, from fixtures/ itself.
const expectedRoot = [...new Set(entries.map(e => e.rel.split('/')[0]))].map(n => entries.find(e => e.rel === n).dir ? `${n}/` : n).sort()
const childrenOf = dir => entries.filter(e => e.rel.startsWith(`${dir}/`) && !e.rel.slice(dir.length + 1).includes('/'))
	.map(e => e.rel.slice(dir.length + 1) + (e.dir ? '/' : '')).sort()
const destructiveDirs = [DESTRUCTIVE_DIR, ...entries.filter(e => e.dir && e.rel.startsWith(`${DESTRUCTIVE_DIR}/`)).map(e => e.rel)]

export async function exitCheck(base, { expectEmptyTrash = false } = {}) {
	const problems = []
	const rootList = await list(base, files(''))
	if (JSON.stringify(rootList.items) !== JSON.stringify(expectedRoot)) problems.push(`root listing ${JSON.stringify(rootList.items)} != ${JSON.stringify(expectedRoot)}`)
	const destructive = {}
	for (const d of destructiveDirs) {
		const l = await list(base, files(d))
		destructive[d] = l.items
		if (JSON.stringify(l.items) !== JSON.stringify(childrenOf(d))) problems.push(`${d} listing ${JSON.stringify(l.items)} != ${JSON.stringify(childrenOf(d))}`)
	}
	const changed = []
	for (const e of entries.filter(e => !e.dir)) {
		const r = await req(base, 'GET', files(e.rel))
		if (r.status !== 200) { changed.push(`${e.rel} (GET ${r.status})`); continue }
		if (sha256(Buffer.from(await r.arrayBuffer())) !== sha256(readFileSync(e.path))) changed.push(`${e.rel} (content)`)
		const mtime = Date.parse(r.headers.get('last-modified') ?? '') / 1000
		if (mtime !== MTIME) changed.push(`${e.rel} (mtime ${mtime})`)
	}
	if (changed.length) problems.push(`fixture files changed: ${changed.join(', ')}`)
	const trash = await list(base, TRASH)
	if (expectEmptyTrash && trash.items?.length) problems.push(`trash not empty: ${trash.items.length} items`)
	return { ok: problems.length === 0, root: rootList.items, destructive, filesChecked: entries.filter(e => !e.dir).length, changed, trashItems: trash.items?.length ?? null, problems }
}

export async function resetDestructive(base) {
	const log = []
	const del = await req(base, 'DELETE', files(DESTRUCTIVE_DIR))
	if (![204, 404].includes(del.status)) throw new Error(`DELETE ${DESTRUCTIVE_DIR}: ${del.status}`)
	log.push(`DELETE ${DESTRUCTIVE_DIR} ${del.status}`)
	const empty = await req(base, 'DELETE', TRASH)
	if (![204, 404].includes(empty.status)) throw new Error(`DELETE trash: ${empty.status}`)
	log.push(`DELETE trash ${empty.status}`)
	await upload(base, entries.filter(e => e.rel === DESTRUCTIVE_DIR || e.rel.startsWith(`${DESTRUCTIVE_DIR}/`)), log)
	await fixFolderMtimes(base, ['Projects', ...destructiveDirs], log)
	const check = await exitCheck(base, { expectEmptyTrash: true })
	if (!check.ok) throw new Error(`reset exit check failed: ${check.problems.join('; ')}`)
	return { log, check }
}

export async function seed(base) {
	const log = []
	await upload(base, entries, log)
	await fixFolderMtimes(base, entries.filter(e => e.dir).map(e => e.rel), log)
	return { log, check: await exitCheck(base) }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const args = process.argv.slice(2)
	const reset = args.includes('--reset')
	const checkOnly = args.includes('--check')
	const targets = args.filter(a => !a.startsWith('--'))
	const instances = (targets.length ? targets : ['33=http://localhost:8033', '34=http://localhost:8034', '35=http://localhost:8035'])
		.map(a => a.split(/=(.*)/s).slice(0, 2))
	let failed = false
	for (const [version, base] of instances) {
		const { log, check } = reset ? await resetDestructive(base)
			: checkOnly ? { log: ['check only'], check: await exitCheck(base) }
			: await seed(base)
		console.log(`nc${version} ${base}: ${log.join(', ')}`)
		console.log(`nc${version} root listing: ${JSON.stringify(check.root)}`)
		for (const [d, items] of Object.entries(check.destructive)) console.log(`nc${version} ${d}/: ${JSON.stringify(items)}`)
		console.log(`nc${version} files: ${check.filesChecked} checked, changed: ${JSON.stringify(check.changed)}`)
		console.log(`nc${version} trash items: ${check.trashItems}`)
		if (!check.ok) { failed = true; console.error(`nc${version}: ${check.problems.join('; ')}`) }
	}
	console.log(failed ? 'SEED: FAILED' : `SEED: OK, ${reset ? 'destructive folder reset' : 'identical listings and contents'} on ${instances.length} instances`)
	process.exit(failed ? 1 : 0)
}
