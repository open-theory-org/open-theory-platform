#!/usr/bin/env node
/**
 * Sync the map's content from the core repository's atlas (open-theory-org/open-theory).
 *
 *   npm run sync:atlas                                  # clone the core at main from GitHub
 *   OPENTHEORY_CORE=../open-theory npm run sync:atlas   # a local checkout: reads its committed HEAD,
 *                                                       # never uncommitted work in its tree
 *   OPENTHEORY_REF=<branch or commit>                   # default: main (remote) or HEAD (local)
 *
 * Reads atlas/assumptions, atlas/instances, atlas/theorems (TOML front matter, checked by the core's
 * tests/regression/check_atlas.py), blueprint/blueprint.json (dependencies and informal sketches,
 * checked by export_blueprint.py --check) and blueprint/src/references.bib.
 *
 * Writes content/atlas.json (assumption tree + results) and content/formal/status.json
 * (opentheory.formal/v1). Both are generated: edit the core atlas, not these files.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { parse as parseToml } from 'smol-toml';

const REPO = 'https://github.com/open-theory-org/open-theory';
const OUT_ATLAS = new URL('../content/atlas.json', import.meta.url);
const OUT_FORMAL = new URL('../content/formal/status.json', import.meta.url);

const AXES = [
  ['task', 'Task structure', 'Properties of the input/output spaces, the target map and the target family.'],
  ['population', 'Population structure', 'Properties of the input distribution $P_X$.'],
  ['sampling', 'Sampling structure', 'Properties of the observation mechanism and the realized dataset $S$.'],
  ['architecture', 'Architecture', 'The model class $\\mathcal F$.'],
  ['algorithm', 'Algorithm', 'The learning procedure $\\mathcal A_t$.'],
  ['objective', 'Objective', 'The loss $\\ell$ and the evaluation criterion.'],
];
const SOURCE_NAMES = {
  hom: 'Bundled maps',
  quotient: 'Setoids',
  kernel: 'Named kernels',
  law: 'Named laws',
  predicate: 'Predicates on a map',
  'measure-predicate': 'Predicates on a law',
  'kernel-predicate': 'Predicates on a kernel',
  'torch-op': 'TorchLean operators',
  'torch-activation': 'TorchLean activations',
  'torch-optimizer': 'TorchLean updates',
};

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/* ───────────────────────────── Check out the core ───────────────────────────── */

const work = mkdtempSync(join(tmpdir(), 'opentheory-core-'));
let core;
let gitDir;
let commit;
const local = process.env.OPENTHEORY_CORE;
try {
  if (local && process.env.OPENTHEORY_REF === 'worktree') {
    /* Preview only: uncommitted work, not checked by the core's CI. Never commit this output. */
    console.warn('Reading the uncommitted working tree of ' + local + ': preview only, do not commit the output.');
    core = local;
    gitDir = local;
    commit = 'worktree';
  } else if (local) {
    const ref = process.env.OPENTHEORY_REF ?? 'HEAD';
    commit = git(local, 'rev-parse', ref);
    const tar = execFileSync('git', ['archive', '--format=tar', commit], { cwd: local, maxBuffer: 1 << 30 });
    execFileSync('tar', ['-x', '-C', work], { input: tar });
    core = work;
    gitDir = local;
  } else {
    const ref = process.env.OPENTHEORY_REF ?? 'main';
    git(work, 'clone', '--quiet', '--filter=blob:none', '--no-checkout', REPO, 'core');
    core = join(work, 'core');
    git(core, 'checkout', '--quiet', ref);
    commit = git(core, 'rev-parse', 'HEAD');
    gitDir = core;
  }
  run();
} finally {
  rmSync(work, { recursive: true, force: true });
}

function run() {
  const committedAt = git(gitDir, 'show', '-s', '--format=%cI', commit === 'worktree' ? 'HEAD' : commit);
  const toolchain = readText('lean-toolchain')?.trim() ?? null;

  /* ───────────────────────────── Cards ───────────────────────────── */

  const errors = [];
  const card = (path) => {
    const text = readText(path);
    const m = text.match(/^\+\+\+\n([\s\S]*?)\n\+\+\+\n([\s\S]*)$/);
    if (!m) throw new Error(`${path}: no TOML front matter`);
    const body = m[2].trim();
    const [heading, ...rest] = body.split('\n');
    const paragraphs = rest
      .join('\n')
      .split(/\n\s*\n/)
      .map((p) => p.trim().replace(/\s*\n\s*/g, ' '))
      .filter(Boolean);
    return { ...parseToml(m[1]), heading: heading.replace(/^#\s*/, '').trim(), paragraphs, path };
  };
  const mdIn = (dir) => list(dir).filter((f) => f.endsWith('.md') && !f.endsWith('README.md'));

  const axisName = Object.fromEntries(AXES.map(([k, n]) => [k, n]));
  const stripPrefix = (heading, prefixes) => {
    for (const p of prefixes) if (heading.toLowerCase().startsWith(p.toLowerCase() + ':')) return heading.slice(p.length + 1).trim();
    return heading;
  };
  const key = (s) => String(s).replace(/\./g, '-');
  const titleCase = (s) => s.replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase());

  /** card id → full dotted id in the platform's tree (axis.family.card). */
  const pathOf = new Map();
  const tree = [];

  for (const [axis, name, summary] of AXES) {
    const root = { key: axis, name, summary, children: [] };
    tree.push(root);
    const short = axis[0].toUpperCase() + axis.slice(1);

    /* Hand-written primitives, grouped by family. */
    const families = new Map();
    for (const path of mdIn(`atlas/assumptions/${axis}`)) {
      const c = card(path);
      if (c.axis !== axis) errors.push(`${path}: axis ${c.axis} in the ${axis} folder`);
      if (!families.has(c.family)) families.set(c.family, []);
      families.get(c.family).push({
        key: key(c.id),
        name: stripPrefix(c.heading, [short, axisName[axis]]),
        summary: c.paragraphs.join('\n\n') || undefined,
        mathlib: reused(c.reuses),
        lean: c.lean?.length ? c.lean : undefined,
        status: c.status,
        _id: c.id,
      });
    }

    /* Instances: points of the space, listed on the task axis. */
    if (axis === 'task') {
      const inst = mdIn('atlas/instances').map((path) => {
        const c = card(path);
        const fixes = Object.entries(c.fixes ?? {}).map(([a, ids]) => `${a}: ${ids.join(', ')}`);
        return {
          key: key(c.id),
          name: c.name ?? stripPrefix(c.heading, ['Instance']),
          summary: [...c.paragraphs, fixes.length ? `Fixes ${fixes.join('; ')}.` : ''].filter(Boolean).join('\n\n'),
          lean: c.lean?.length ? c.lean : undefined,
          instance: true,
          _id: c.id,
        };
      });
      if (inst.length) families.set('instances', inst);
    }

    for (const [family, cards] of [...families].sort(([a], [b]) => a.localeCompare(b))) {
      const group = { key: key(family), name: titleCase(family), children: [] };
      for (const c of cards.sort((a, b) => a.name.localeCompare(b.name))) {
        const { _id, ...node } = c;
        group.children.push(node);
        register(_id, `${axis}.${group.key}.${node.key}`);
      }
      root.children.push(group);
    }

    /* Generated primitives (one per case found in Mathlib/TorchLean), grouped by source and family.
     * The map folds a family into one tile until it is zoomed into, so they do not bury the
     * hand-written cards that results assume. */
    const gen = new Map();
    for (const path of list(`atlas/assumptions/${axis}/generated`).filter((f) => f.endsWith('.toml'))) {
      for (const c of parseToml(readText(path)).card ?? []) {
        if (!gen.has(c.source)) gen.set(c.source, new Map());
        const fams = gen.get(c.source);
        if (!fams.has(c.family)) fams.set(c.family, []);
        fams.get(c.family).push(c);
      }
    }
    if (gen.size) {
      const generated = {
        key: 'generated',
        name: 'Generated from Mathlib',
        summary: 'One primitive for every case of a generator found in Mathlib or TorchLean (tools/atlas/generate.py), shown by family.',
        generated: true,
        children: [],
      };
      for (const [source, fams] of [...gen].sort(([a], [b]) => a.localeCompare(b))) {
        const library = source.startsWith('torch') ? 'TorchLean' : 'Mathlib';
        const group = { key: key(source), name: SOURCE_NAMES[source] ?? titleCase(source), generated: true, children: [] };
        for (const [family, cards] of [...fams].sort(([a], [b]) => a.localeCompare(b))) {
          const fam = {
            key: key(family),
            name: titleCase(family),
            summary: `${cards.length} primitive${cards.length === 1 ? '' : 's'} generated from ${library}.`,
            generated: true,
            children: [],
          };
          for (const c of cards.sort((a, b) => a.key.localeCompare(b.key))) {
            const leaf = { key: key(c.id), name: c.key, summary: c.title, lean: c.lean, generated: true };
            fam.children.push(leaf);
            register(c.id, `${axis}.generated.${group.key}.${fam.key}.${leaf.key}`);
          }
          group.children.push(fam);
        }
        generated.children.push(group);
      }
      root.children.push(generated);
    }
  }

  function register(id, path) {
    if (pathOf.has(id)) errors.push(`duplicate atlas id ${id}`);
    pathOf.set(id, path);
  }

  /* ───────────────────────────── Theorems ───────────────────────────── */

  const blueprint = JSON.parse(readText('blueprint/blueprint.json'));
  const nodes = new Map(blueprint.nodes.map((n) => [n.id, n]));
  const bib = parseBib(readText('blueprint/src/references.bib') ?? '');
  const theorems = mdIn('atlas/theorems').map(card);
  const byLabel = new Map(theorems.filter((t) => t.blueprint).map((t) => [t.blueprint, t.id]));

  const chapterOf = chapters(readText('blueprint/src/content.tex') ?? '');
  /** Result id of a blueprint entry: its atlas card when it has one, else the label (`lem:x` → `lem-x`). */
  const rid = (label) => byLabel.get(label) ?? label.replace(/:/g, '-');
  /** What a blueprint entry uses, as result ids. */
  const deps = (label) => {
    const out = [...new Set((nodes.get(label)?.dependencies ?? []).filter((d) => nodes.has(d) && d !== label).map(rid))];
    return out.length ? out : undefined;
  };

  const MATH = { proved: 'proved', published: 'proved', sorry: 'in-progress', open: 'conjectured' };
  const ROLE = { formalizes: 'proof', proves: 'proof', background: 'background', implements: 'background', evidence: 'evidence' };
  const leanFiles = list('formal').filter((f) => f.endsWith('.lean')).map((f) => [f, readText(f)]);

  const results = [];
  const declarations = {};
  for (const t of theorems.sort((a, b) => a.id.localeCompare(b.id))) {
    const where = t.path;
    const assumptions = (t.region ?? []).map((id) => {
      if (!pathOf.has(id)) errors.push(`${where}: region names unknown primitive "${id}"`);
      return pathOf.get(id);
    });
    const node = t.blueprint ? nodes.get(t.blueprint) : undefined;
    if (t.blueprint && !node) errors.push(`${where}: blueprint label ${t.blueprint} not in blueprint.json`);
    const literature = (t.references ?? []).map((r) => {
      const e = bib.get(r.key);
      if (!e) errors.push(`${where}: reference ${r.key} not in references.bib`);
      return e ? { ...e, role: ROLE[r.relation] ?? 'background' } : null;
    }).filter(Boolean);

    results.push({
      id: t.id,
      title: t.heading.replace(/^T\d\s*:\s*/, ''),
      kind: 'theorem',
      pillar: t.pillar,
      status: MATH[t.status] ?? 'unexplored',
      summary: t.paragraphs.join('\n\n'),
      regionLean: t.region_lean === 'statement' || t.region_lean === 'informal' ? t.region_lean : undefined,
      assumptions,
      dependsOn: t.blueprint ? deps(t.blueprint) : undefined,
      blueprint: t.blueprint ?? undefined,
      proofSketch: node?.informalSketch ?? undefined,
      literature: literature.length ? literature : undefined,
      lean: t.lean?.length ? { decl: t.lean[0] } : undefined,
      registered: firstCommitMonth(t.path),
    });

    /* Formal status. The core's CI audits the axioms of every blueprint name and fails a proved
     * (\leanok) node that uses sorryAx, so a proved card is kernel-verified. */
    const formal = t.status === 'proved' ? 'verified' : t.status === 'sorry' ? 'sorry' : t.lean?.length ? 'statement' : null;
    if (formal && t.lean?.length) {
      const decl = t.lean[0];
      declarations[t.id] = { decl, status: formal, axioms: [], ...locate(decl) };
    }
  }

  /* ───────────────────────────── Proof library ─────────────────────────────
   * Every other blueprint entry (the full proof graph behind the atlas cards), placed by its
   * blueprint chapter. Only the atlas cards say which pillar and region a result covers, so library
   * entries carry neither: nothing is guessed. */
  const KIND = { theorem: 'theorem', lemma: 'lemma', corollary: 'corollary', definition: 'definition' };
  for (const n of blueprint.nodes) {
    if (byLabel.has(n.id)) continue;
    const kind = KIND[n.kind] ?? 'lemma';
    const definition = kind === 'definition';
    const proved = Boolean(n.proofFormalized && n.isVerified);
    const id = rid(n.id);
    results.push({
      id,
      title: n.title || n.id,
      kind,
      status: definition || proved ? 'proved' : 'conjectured',
      summary: '',
      chapter: chapterOf.get(n.id) ?? 'Other',
      blueprint: n.id,
      assumptions: [],
      dependsOn: deps(n.id),
      proofSketch: n.informalSketch ?? undefined,
      lean: n.leanName ? { decl: n.leanName } : undefined,
    });
    /* A definition is verified once its statement elaborates; a result once its proof does. */
    const formal = definition ? (n.statementFormalized && n.isVerified ? 'verified' : null) : proved ? 'verified' : n.statementFormalized ? 'statement' : null;
    if (formal && n.leanName) declarations[id] = { decl: n.leanName, status: formal, axioms: [], ...locate(n.leanName) };
  }

  /* An empty atlas means the core at this commit has none (or the layout moved): keep the current map. */
  if (!theorems.length || !pathOf.size) errors.push(`no atlas cards in ${REPO} at ${commit.slice(0, 7)} (atlas/theorems, atlas/assumptions)`);
  if (errors.length) {
    console.error('Atlas sync failed:\n  ' + errors.join('\n  '));
    process.exit(1);
  }

  writeJson(OUT_ATLAS, {
    schema: 'opentheory.atlas/v1',
    source: REPO,
    commit,
    committedAt,
    assumptions: tree,
    results,
  });
  writeJson(OUT_FORMAL, {
    schema: 'opentheory.formal/v1',
    source: REPO,
    commit,
    toolchain,
    generatedAt: committedAt,
    declarations,
  });

  const count = (ns) => ns.reduce((s, n) => s + 1 + count(n.children ?? []), 0);
  console.log(
    `Synced ${REPO} @ ${commit.slice(0, 7)}: ${count(tree)} assumption nodes, ${results.length} results, ` +
      `${Object.values(declarations).filter((d) => d.status === 'verified').length} verified in Lean.`,
  );

  /* ───────────────────────────── Helpers ───────────────────────────── */

  function locate(decl) {
    const name = decl.split('.').pop();
    const re = new RegExp(`^\\s*(?:@\\[[^\\]]*\\]\\s*)?(?:private\\s+|protected\\s+|noncomputable\\s+)*(?:theorem|lemma|def|abbrev|structure|class|instance)\\s+(?:[\\w.]*\\.)?${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w'.])`, 'm');
    const hits = [];
    for (const [file, text] of leanFiles) {
      const m = re.exec(text);
      if (m) hits.push({ file, line: text.slice(0, m.index + m[0].length - m[0].trimStart().length).split('\n').length });
    }
    if (hits.length <= 1) return hits[0] ?? {};
    /* Same short name in several files: keep the one that opens the declaration's namespace. */
    const ns = decl.split('.').slice(0, -1).join('.');
    const inNs = hits.filter(({ file }) => {
      const text = leanFiles.find(([f]) => f === file)[1];
      return [...text.matchAll(/^\s*namespace\s+([\w.]+)/gm)].some((m) => ns === m[1] || ns.endsWith('.' + m[1]));
    });
    return inNs.length === 1 ? inNs[0] : {};
  }

  function firstCommitMonth(path) {
    const dates = git(gitDir, 'log', '--diff-filter=A', '--format=%cs', commit === 'worktree' ? 'HEAD' : commit, '--', path).split('\n').filter(Boolean);
    return (dates.at(-1) ?? committedAt).slice(0, 7);
  }
}

/** Blueprint label → the \chapter it sits in (blueprint/src/content.tex). */
function chapters(tex) {
  const out = new Map();
  let chapter = null;
  for (const m of tex.matchAll(/\\chapter\{([^}]*)\}|\\label\{([^}]*)\}/g)) {
    if (m[1] !== undefined) chapter = m[1].trim();
    else if (chapter) out.set(m[2].trim(), chapter);
  }
  return out;
}

function reused(list) {
  const out = (list ?? []).filter((r) => r.startsWith('Mathlib:')).map((r) => r.slice('Mathlib:'.length).trim());
  return out.length ? out : undefined;
}

function readText(path) {
  const p = join(core, path);
  return existsSync(p) ? readFileSync(p, 'utf8') : null;
}

/** Files under a directory of the core, relative to the core root, sorted. */
function list(dir) {
  const root = join(core, dir);
  if (!existsSync(root)) return [];
  const out = [];
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(relative(core, p));
    }
  };
  walk(root);
  return out.sort();
}

function writeJson(url, data) {
  writeFileSync(url, JSON.stringify(data, null, 1) + '\n');
}

/** Minimal BibTeX reader: entry key → { authors, year, title, venue, arxiv, url }. */
function parseBib(text) {
  const out = new Map();
  for (const m of text.matchAll(/@\w+\s*\{\s*([^,\s]+)\s*,/g)) {
    let i = m.index + m[0].length;
    let depth = 1;
    const start = i;
    while (i < text.length && depth > 0) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}') depth--;
      i++;
    }
    const fields = {};
    const body = text.slice(start, i - 1);
    for (const f of body.matchAll(/(\w+)\s*=\s*/g)) {
      let j = f.index + f[0].length;
      let value;
      if (body[j] === '{') {
        let d = 1;
        const s = ++j;
        while (j < body.length && d > 0) {
          if (body[j] === '{') d++;
          else if (body[j] === '}') d--;
          j++;
        }
        value = body.slice(s, j - 1);
      } else if (body[j] === '"') {
        const e = body.indexOf('"', j + 1);
        value = body.slice(j + 1, e);
      } else value = body.slice(j).match(/^[^,\n]*/)[0];
      fields[f[1].toLowerCase()] ??= value.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
    }
    const surnames = (fields.author ?? '').split(/\s+and\s+/).map((a) => (a.includes(',') ? a.split(',')[0] : a.split(' ').at(-1)).trim()).filter(Boolean);
    const authors = surnames.length > 2 ? `${surnames[0]} et al.` : surnames.join(' and ');
    const arxiv = fields.eprint ?? fields.url?.match(/arxiv\.org\/(?:abs|pdf)\/([\w.]+)/)?.[1];
    out.set(m[1], {
      authors: authors || 'Unknown',
      year: Number(fields.year) || 0,
      title: fields.title ?? m[1],
      venue: fields.journal ?? fields.booktitle ?? fields.publisher ?? undefined,
      arxiv: arxiv ?? undefined,
      url: arxiv ? undefined : fields.url ?? undefined,
    });
  }
  return out;
}
