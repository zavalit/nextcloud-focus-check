#!/usr/bin/env node
// Validate a UJG model and its import closure with spec-ujg's ED conformance processor (source rules,
// vocabulary, extension schemas and the shipped SHACL shapes). Runs on the host.
//   node walker/validate.mjs [<model root>]     (default: the model of the app config in walker/apps/)
// Needs spec-ujg at ../../specs/spec-ujg (or SPEC_UJG) and its SHACL environment:
//   pnpm --filter @openuji/web conformance:setup     (run in spec-ujg, once)
import { readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PROCESSOR, REPO, defaultApp, specVersion } from './load.mjs'

const file = resolve(REPO, process.argv[2] ?? JSON.parse(readFileSync(defaultApp(), 'utf8')).model)
const { validateDocument } = await import(pathToFileURL(PROCESSOR).href)
const r = await validateDocument(readFileSync(file, 'utf8'), { source: pathToFileURL(file).href, format: 'yamlld' })

const sources = r.closure?.sources.map(s => relative(REPO, fileURLToPath(s.source))) ?? []
console.log(JSON.stringify({
	root: relative(REPO, file),
	spec: specVersion(),
	conforms: r.conforms,
	incomplete: r.incomplete,
	sources,
	modules: r.closure?.modules,
	diagnostics: r.diagnostics,
	results: r.results,
	...Object.fromEntries(Object.entries(r).filter(([k]) => !['conforms', 'incomplete', 'closure', 'diagnostics', 'results'].includes(k))),
}, null, 2))
process.exit(r.conforms ? 0 : 1)
