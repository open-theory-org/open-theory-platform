#!/usr/bin/env node
/**
 * Pull formal status from the Lean core repository into content/formal/status.json.
 *
 *   OPENTHEORY_FORMAL_URL=https://raw.githubusercontent.com/<org>/<core>/main/build/opentheory-formal.json \
 *     npm run sync:formal
 *
 * The file must follow the opentheory.formal/v1 contract (docs/lean-integration.md).
 * Ids that are not in the registry are reported and dropped, so a typo in the core repo
 * cannot create phantom results here.
 */
import { readFile, writeFile } from 'node:fs/promises';

const url = process.env.OPENTHEORY_FORMAL_URL;
const out = new URL('../content/formal/status.json', import.meta.url);

if (!url) {
  console.error('Set OPENTHEORY_FORMAL_URL to the JSON published by the Lean core repo.');
  process.exit(1);
}

const res = await fetch(url);
if (!res.ok) {
  console.error(`Fetch failed: ${res.status} ${res.statusText}`);
  process.exit(1);
}
const data = await res.json();

const STATUSES = new Set(['statement', 'sorry', 'verified']);
if (data.schema !== 'opentheory.formal/v1' || typeof data.declarations !== 'object') {
  console.error('Unexpected payload: expected schema "opentheory.formal/v1" with a "declarations" object.');
  process.exit(1);
}

// Registry ids, read from the source so this script needs no build step.
const registry = await readFile(new URL('../content/results.ts', import.meta.url), 'utf8');
const known = new Set([...registry.matchAll(/id: '([^']+)'/g)].map((m) => m[1]));

const declarations = {};
const unknown = [];
for (const [id, d] of Object.entries(data.declarations)) {
  if (!known.has(id)) {
    unknown.push(id);
    continue;
  }
  if (!STATUSES.has(d.status) || typeof d.decl !== 'string') {
    console.error(`Invalid entry for ${id}: ${JSON.stringify(d)}`);
    process.exit(1);
  }
  const by = d.provedBy;
  const provedBy = by && typeof by.author === 'string' && typeof by.date === 'string'
    ? { author: by.author, github: by.github, agent: by.agent, date: by.date }
    : undefined;
  declarations[id] = { decl: d.decl, status: d.status, axioms: d.axioms ?? [], file: d.file, line: d.line, provedBy };
}

const file = {
  schema: 'opentheory.formal/v1',
  source: data.source ?? null,
  commit: data.commit ?? null,
  toolchain: data.toolchain ?? null,
  generatedAt: data.generatedAt ?? null,
  declarations,
};
await writeFile(out, JSON.stringify(file, null, 2) + '\n');

const counts = Object.values(declarations).reduce((m, d) => ((m[d.status] = (m[d.status] ?? 0) + 1), m), {});
console.log(`Synced ${Object.keys(declarations).length} declarations from ${file.commit ?? 'unknown commit'}:`, counts);
if (unknown.length) console.warn(`Ignored ${unknown.length} ids not in the registry: ${unknown.join(', ')}`);
