// Harness version (plan D3): the local git commit plus a content hash of docker/, fixtures/, scripts/ and tests/.
// Works without a git binary (the Playwright container), so every result can record both.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = fileURLToPath(new URL('..', import.meta.url))
export const HARNESS_DIRS = ['docker', 'fixtures', 'scripts', 'tests']
// Same exclusions as .gitignore for these folders: credentials are never part of the harness version.
const EXCLUDE_FILES = new Set(['docker/local-test.env'])
const EXCLUDE_NAMES = new Set(['.DS_Store', 'node_modules'])

function walk(dir) {
	if (!existsSync(dir)) return []
	return readdirSync(dir).filter(n => !EXCLUDE_NAMES.has(n)).flatMap(name => {
		const p = join(dir, name)
		if (statSync(p).isDirectory()) return walk(p)
		const rel = relative(ROOT, p).split(sep).join('/')
		return EXCLUDE_FILES.has(rel) ? [] : [rel]
	})
}

export function contentHash() {
	const files = HARNESS_DIRS.flatMap(d => walk(join(ROOT, d))).sort()
	const h = createHash('sha256')
	for (const f of files) h.update(`${f}\0${createHash('sha256').update(readFileSync(join(ROOT, f))).digest('hex')}\n`)
	return {
		sha256: h.digest('hex'),
		files: files.length,
		method: 'sha256 over sorted lines "path\\0sha256(content)\\n" for docker/ fixtures/ scripts/ tests/, excluding docker/local-test.env and .DS_Store',
	}
}

export function gitCommit() {
	try {
		const head = readFileSync(join(ROOT, '.git/HEAD'), 'utf8').trim()
		if (!head.startsWith('ref:')) return head
		const ref = head.slice(4).trim()
		const loose = join(ROOT, '.git', ref)
		if (existsSync(loose)) return readFileSync(loose, 'utf8').trim()
		const packed = join(ROOT, '.git/packed-refs')
		if (!existsSync(packed)) return null
		const line = readFileSync(packed, 'utf8').split('\n').find(l => l.endsWith(` ${ref}`))
		return line ? line.split(' ')[0] : null
	} catch { return null }
}

export function harnessVersion() {
	return { commit: gitCommit(), contentHash: contentHash() }
}

if (import.meta.url === `file://${process.argv[1]}`) console.log(JSON.stringify(harnessVersion(), null, 2))
