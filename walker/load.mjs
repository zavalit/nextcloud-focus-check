// Load a UJG model written as nested YAML-LD: parse each document with spec-ujg's parseYaml, follow
// `imports` (relative to each document's location), and index every node definition by its full IRI.
// Generic: nothing here knows the modeled app. Runs on the host (it needs spec-ujg).
//
// Which property values are IRI references is read from the ED contexts (terms with "@type": "@id"),
// so references are resolved like JSON-LD does: compact IRIs through the context prefixes, other
// relative values against the document's @base. Nested node objects are indexed and replaced by their IRI.
// Core `extensions` stay opaque.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const REPO = fileURLToPath(new URL('..', import.meta.url))
export const SPEC_UJG = process.env.SPEC_UJG ?? resolve(REPO, '../../specs/spec-ujg')
export const PROCESSOR = join(SPEC_UJG, 'apps/web/scripts/conformance/processor.js')
const ED_DIR = join(SPEC_UJG, 'specs/ed')

function contextFiles(dir) {
	return readdirSync(dir).flatMap(n => {
		const p = join(dir, n)
		return statSync(p).isDirectory() ? contextFiles(p) : n.endsWith('.context.jsonld') ? [p] : []
	})
}

// term -> { iri, ref }, and prefix -> namespace, from every ED context
function edTerms() {
	const terms = new Map(), prefixes = new Map()
	for (const f of contextFiles(ED_DIR)) {
		const ctx = JSON.parse(readFileSync(f, 'utf8'))['@context']
		for (const [k, v] of Object.entries(ctx)) {
			if (k.startsWith('@')) continue
			if (typeof v === 'string' && /[#/]$/.test(v)) prefixes.set(k, v)
			const def = typeof v === 'string' ? { '@id': v } : v
			terms.set(k, { ref: def['@type'] === '@id' || def['@type'] === '@vocab', id: def['@id'] })
		}
	}
	return { terms, prefixes }
}

// The spec-ujg version the model is read and validated against (recorded in checks.json and by validate).
export function specVersion() {
	const git = (...a) => { try { return execFileSync('git', ['-C', SPEC_UJG, ...a], { encoding: 'utf8' }).trim() } catch { return null } }
	return { commit: git('rev-parse', '--short=12', 'HEAD'), edDirty: !!git('status', '--porcelain', '--', 'specs/ed') }
}

// The app config to use when none is given: the only JSON file in walker/apps/ (keeps app names out of the code).
export function defaultApp() {
	const dir = join(REPO, 'walker/apps')
	const found = readdirSync(dir).filter(n => n.endsWith('.json'))
	if (found.length !== 1) throw new Error(`walker/apps/ holds ${found.length} app configs; pass one with --app`)
	return join(dir, found[0])
}

const ABSOLUTE = /^[A-Za-z][A-Za-z0-9+.-]*:/

export async function loadModel(rootFile) {
	const { parseYaml } = await import(pathToFileURL(PROCESSOR).href)
	const { terms, prefixes } = edTerms()
	const nodes = new Map()
	const docs = []
	const seen = new Set()

	const load = (file) => {
		file = resolve(file)
		if (seen.has(file)) return
		seen.add(file)
		const doc = parseYaml(readFileSync(file, 'utf8'), pathToFileURL(file).href)
		const ctx = [].concat(doc['@context'] ?? [])
		const base = ctx.find(c => c && typeof c === 'object' && c['@base'])?.['@base'] ?? pathToFileURL(file).href
		const iri = (v) => {
			if (typeof v !== 'string') return v
			if (ABSOLUTE.test(v)) {
				const [p, ...rest] = v.split(':')
				return prefixes.has(p) ? prefixes.get(p) + rest.join(':') : v
			}
			return new URL(v, base).href
		}
		const index = (obj, owner) => {
			const id = iri(obj.id)
			const node = { id, type: [].concat(obj.type ?? []), _doc: file, _owner: owner }
			for (const [k, v] of Object.entries(obj)) {
				if (k === 'id' || k === 'type' || k === '@context') continue
				if (k === 'extensions') { node.extensions = v; continue }
				const isRef = terms.get(k)?.ref
				const one = (x) => (x && typeof x === 'object' && !Array.isArray(x)) ? index(x, { id, prop: k }) : isRef ? iri(x) : x
				node[k] = Array.isArray(v) ? v.map(one) : one(v)
			}
			if (nodes.has(id) && nodes.get(id)._doc !== file) throw new Error(`${id} is defined in ${nodes.get(id)._doc} and ${file}`)
			nodes.set(id, { ...(nodes.get(id) ?? {}), ...node })
			return id
		}
		const rootId = iri(doc.id)
		docs.push({ file, id: rootId, base })
		for (const n of doc.nodes ?? []) index(n, { id: rootId, prop: 'nodes' })
		for (const imp of [].concat(doc.imports ?? [])) load(fileURLToPath(new URL(imp, pathToFileURL(file).href)))
	}
	load(rootFile)
	const base = docs[0].base
	return {
		nodes, docs, base, prefixes,
		get: (id) => nodes.get(id),
		is: (id, t) => !!nodes.get(id)?.type.includes(t),
		ofType: (t) => [...nodes.values()].filter(n => n.type.includes(t)),
		short: (id) => typeof id === 'string' && id.startsWith(base) ? id.slice(base.length) : id,
	}
}
