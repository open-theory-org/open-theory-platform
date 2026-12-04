#!/usr/bin/env node
/**
 * Sync the map's content from the core repository's atlas (open-theory-org/open-theory).
 *
 *   npm run sync:atlas                                  # clone the core at main from GitHub
 *   OPENTHEORY_CORE=../open-theory npm run sync:atlas   # a local checkout: reads its committed HEAD,
 *                                                       # never uncommitted work in its tree
 *   OPENTHEORY_REF=<branch or commit>                   # default: main (remote) or HEAD (local)
 *
 * Reads the three parts of the core's atlas: atlas/assumptions and atlas/instances (the assumption
 * space), atlas/theorems (the theorem space) and atlas/bridge (TOML front matter, checked by the
 * core's tests/regression/check_atlas.py); atlas/atlas.json when the core exports it (coverage
 * cells, bridge status, gap views); blueprint/blueprint.json (dependencies and informal sketches,
 * checked by export_blueprint.py --check) and blueprint/src/references.bib.
 *
 * Every blueprint entry records the cards it is part of (it declares one of their Lean names) and
 * the cards that use it (through blueprint dependencies), so the map can place it inside them.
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
const OUT_GENERATIVE = new URL('../content/generative-atlas.json', import.meta.url);

const AXES = [
  ['task', 'Task structure', 'Properties of the input/output spaces, the target map and the target family.'],
  ['population', 'Population structure', 'Properties of the input distribution $P_X$.'],
  ['sampling', 'Sampling structure', 'Properties of the observation mechanism and the realized dataset $S$.'],
  ['architecture', 'Architecture', 'The model class $\\mathcal F$.'],
  ['algorithm', 'Algorithm', 'The learning procedure $\\mathcal A_t$.'],
  ['objective', 'Objective', 'The loss $\\ell$ and the evaluation criterion.'],
  /* Not a world axis: conditions that span several axes (the loss landscape, singular models). */
  ['joint', 'Joint conditions', 'Hypotheses that span several axes at once, such as the empirical risk being smooth, convex or PL in the parameters.'],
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
  'torch-layer': 'TorchLean layers',
  'torch-loss': 'TorchLean losses',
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
  /** Core file of each assumption-space card (primitive, instance, generated file) → the ids it holds. */
  const fileCards = new Map();
  /** Lean names a card owns: a blueprint entry declaring one of them is part of that card. */
  const leanOfCard = new Map();
  const own = (path, id, names) => {
    fileCards.set(path, [...(fileCards.get(path) ?? []), id]);
    if (names.length) leanOfCard.set(id, new Set([...(leanOfCard.get(id) ?? []), ...names]));
  };

  for (const [axis, name, summary] of AXES) {
    const root = { key: axis, name, summary, children: [] };
    tree.push(root);
    const short = axis[0].toUpperCase() + axis.slice(1);

    /* Hand-written primitives, grouped by family. */
    const families = new Map();
    for (const path of mdIn(`atlas/assumptions/${axis}`)) {
      const c = card(path);
      if (c.axis !== axis) errors.push(`${path}: axis ${c.axis} in the ${axis} folder`);
      own(path, c.id, [...(c.lean ?? []), ...(c.implies ?? []).map((i) => i.lean).filter(Boolean)]);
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
        own(path, c.id, [...(c.lean ?? []), ...(c.facts ?? [])]);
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

    /* Generated primitives (one per case found in Mathlib/TorchLean), grouped by source and family. */
    const gen = new Map();
    for (const path of list(`atlas/assumptions/${axis}/generated`).filter((f) => f.endsWith('.toml'))) {
      for (const c of parseToml(readText(path)).card ?? []) {
        own(path, c.id, []);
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

  /* ───────────────────────────── Theorem space and bridge ───────────────────────────── */

  const blueprint = JSON.parse(readText('blueprint/blueprint.json'));
  const nodes = new Map(blueprint.nodes.map((n) => [n.id, n]));
  const bib = parseBib(readText('blueprint/src/references.bib') ?? '');
  const theorems = mdIn('atlas/theorems').map(card);
  const bridge = mdIn('atlas/bridge').map(card);
  /* Certificates: a guarantee about one saved artifact, from a theorem card (or a spec claim). Filed in the bridge. */
  const certificates = mdIn('atlas/certificates').map(card);
  /** What the core's check_atlas.py computes for map.md (cells, bridge status, gap views), when it exports it. */
  const coreAtlas = JSON.parse(readText('atlas/atlas.json') ?? 'null');
  /* The theorem space: 4 quantities × 3 modalities once the cards carry them, six pillars before. */
  const scheme = theorems.some((t) => t.quantity) ? 'quantity-modality' : 'pillars';
  /** A card's `blueprint` label is the card itself, not a separate entry. */
  const byLabel = new Map([...theorems, ...bridge, ...certificates].filter((c) => c.blueprint).map((c) => [c.blueprint, c.id]));
  const isAtlas = (label) => label.startsWith('atlas:');
  /** Result id of a blueprint entry: its atlas card when it has one, else the label (`lem:x` → `lem-x`). */
  const rid = (label) => byLabel.get(label) ?? label.replace(/:/g, '-');
  const chapterOf = chapters(readText('blueprint/src/content.tex') ?? '');

  const MATH = { proved: 'proved', published: 'proved', sorry: 'in-progress', open: 'conjectured' };
  /* An open bridge card has its local check in Lean but no proved constant yet. */
  const BRIDGE_MATH = { proved: 'proved', published: 'proved', open: 'in-progress' };
  const BRIDGE_KINDS = ['distance', 'local-to-global', 'tester', 'transfer', 'limit'];
  const ROLE = { formalizes: 'proof', proves: 'proof', background: 'background', implements: 'background', evidence: 'evidence' };
  const leanFiles = list('formal').filter((f) => f.endsWith('.lean')).map((f) => [f, readText(f)]);
  /* Single-pass index of every Lean declaration short-name → [{ file, line, namespaces }] for O(1) locate(). */
  const declIndex = new Map();
  const DECL_RE = /^\s*(?:@\[[^\]]*\]\s*)?(?:private\s+|protected\s+|noncomputable\s+)*(?:theorem|lemma|def|abbrev|structure|class|instance)\s+([\w.']+)(?![\w'.])/gm;
  for (const [file, text] of leanFiles) {
    const namespaces = [...text.matchAll(/^\s*namespace\s+([\w.]+)/gm)].map((m) => m[1]);
    let line = 1;
    let lastIdx = 0;
    for (const m of text.matchAll(DECL_RE)) {
      const target = m.index + m[0].length - m[0].trimStart().length;
      for (let i = lastIdx; i < target; i++) if (text.charCodeAt(i) === 10) line++;
      lastIdx = target;
      const fullName = m[1];
      const shortName = fullName.split('.').pop();
      if (!declIndex.has(shortName)) declIndex.set(shortName, []);
      declIndex.get(shortName).push({ file, line, namespaces });
    }
  }
  const locateCache = new Map();

  for (const t of theorems) own(t.path, t.id, t.lean ?? []);
  for (const c of bridge) own(c.path, c.id, [...(c.lean ?? []), c.check].filter(Boolean));
  for (const c of certificates) own(c.path, c.id, c.lean ?? []);

  /* ── Where each blueprint entry belongs ──
   * An anchor is what the map can place: `result:<card id>` (theorem or bridge card),
   * `assumption:<tree id>` (a primitive, instance, generated family or axis) or `quantity:<T>`.
   * An entry is part of a card when it declares one of the card's Lean names; it is used by every
   * anchor whose card reaches it through blueprint dependencies. lib/trees.ts places it inside
   * the smallest group holding all of them. */
  const cardIds = new Set([...theorems, ...bridge, ...certificates].map((c) => c.id));
  const anchorOf = (id) => (cardIds.has(id) ? `result:${id}` : pathOf.has(id) ? `assumption:${pathOf.get(id)}` : null);
  /** Anchor of a core file: its card, or the smallest group holding every card in it (a generated file). */
  const fileAnchor = (path) => {
    const ids = fileCards.get(path);
    if (!ids) return null;
    if (ids.length === 1) return anchorOf(ids[0]);
    const paths = ids.map((id) => pathOf.get(id).split('.'));
    let k = 0;
    while (paths.every((p) => k < p.length && p[k] === paths[0][k])) k++;
    return `assumption:${paths[0].slice(0, k).join('.')}`;
  };
  /** The anchors a blueprint node stands for: a card's label, or one of the core's atlas: nodes. */
  const anchorsOfNode = (n) => {
    if (byLabel.has(n.id)) return [`result:${byLabel.get(n.id)}`];
    if (!isAtlas(n.id)) return [];
    if (n.atlas?.card) return [fileAnchor(n.atlas.card)].filter(Boolean);
    const [, kind, ...rest] = n.id.split(':');
    if (kind === 'axis') return [`assumption:${rest[0]}`];
    if (kind === 'pillar') return [`quantity:${n.atlas?.quantity ?? n.atlas?.pillar ?? rest[0]}`];
    if (kind === 'instance-facts') return [anchorOf(rest[0])].filter(Boolean);
    if (kind === 'implies') {
      const [axis, from, to] = rest;
      if (from === 'gen') return [fileAnchor(`atlas/assumptions/${axis}/generated/${to}.toml`) ?? `assumption:${axis}`];
      return [anchorOf(from), anchorOf(to)].filter(Boolean);
    }
    return [];
  };
  const leanNames = (n) => (n.leanNames?.length ? n.leanNames : n.leanName ? [n.leanName] : []);
  const leanOfAnchor = [...leanOfCard].map(([id, names]) => [anchorOf(id), names]).filter(([a]) => a);

  /** label → anchors the entry is part of (it declares one of their Lean names). */
  const partOf = new Map();
  /** label → anchors it stands for or is part of: the roots the dependency walk starts from. */
  const roots = new Map();
  for (const n of blueprint.nodes) {
    let anchors = anchorsOfNode(n);
    if (isAtlas(n.id) && !anchors.length) errors.push(`blueprint node ${n.id}: no atlas card, axis or quantity to place it on`);
    if (!anchors.length && !isAtlas(n.id)) {
      const names = leanNames(n);
      anchors = [...new Set(leanOfAnchor.filter(([, set]) => names.some((x) => set.has(x))).map(([a]) => a))];
      if (anchors.length) partOf.set(n.id, anchors);
    }
    if (anchors.length) roots.set(n.id, anchors);
  }
  /** label → anchors whose cards use it, directly or through other entries. */
  const usedBy = new Map();
  for (const [label, anchors] of roots) {
    const seen = new Set();
    const stack = [...(nodes.get(label).dependencies ?? [])];
    while (stack.length) {
      const d = stack.pop();
      if (seen.has(d) || !nodes.has(d)) continue;
      seen.add(d);
      if (!usedBy.has(d)) usedBy.set(d, new Set());
      anchors.forEach((a) => usedBy.get(d).add(a));
      stack.push(...(nodes.get(d).dependencies ?? []));
    }
  }
  const entries = blueprint.nodes.filter((n) => !isAtlas(n.id) && !byLabel.has(n.id));
  const coreUnreached = coreAtlas?.gaps?.unreached_blueprint;

  /*
   * When the core publishes reach as data ("reach" in atlas/atlas.json: per reached entry, the atlas
   * nodes it is part of and those that use it), the map places entries from it and recomputes
   * nothing: every rule change stays in the core.
   */
  if (coreAtlas?.reach) {
    partOf.clear();
    usedBy.clear();
    const anchorsOfReacher = (r) => {
      const cut = r.indexOf(':');
      const kind = r.slice(0, cut);
      const id = r.slice(cut + 1);
      if (kind === 'theorem' || kind === 'bridge' || kind === 'certificate') return cardIds.has(id) ? [`result:${id}`] : null;
      if (kind === 'primitive' || kind === 'instance') return anchorOf(id) ? [anchorOf(id)] : null;
      // A spec claim is not drawn on the map: the entry goes to its chapter's part.
      if (kind === 'spec') return [`chapter:`];
      if (kind === 'atlas') return nodes.has(r) ? anchorsOfNode(nodes.get(r)) : null;
      return null;
    };
    const place = (label, reachers, into) => {
      const out = new Set();
      for (const r of reachers ?? []) {
        const a = anchorsOfReacher(r);
        if (!a) errors.push(`atlas/atlas.json reach: ${label} is reached by "${r}", which the map cannot place`);
        else a.forEach((x) => out.add(x));
      }
      if (out.size) into.set(label, into === usedBy ? out : [...out]);
    };
    for (const [label, r] of Object.entries(coreAtlas.reach)) {
      place(label, r.part, partOf);
      place(label, r.used, usedBy);
    }
    const unreachedSet = new Set((coreUnreached ?? []).map((e) => e.label));
    for (const n of entries)
      if (!(n.id in coreAtlas.reach) && !unreachedSet.has(n.id)) errors.push(`atlas/atlas.json: blueprint entry ${n.id} is neither in reach nor in gaps.unreached_blueprint`);
  }
  const unreached = entries.filter((n) => !partOf.has(n.id) && !usedBy.has(n.id)).map((n) => n.id);
  /* The core computes the same list for map.md: the two definitions must agree. */
  if (coreUnreached) {
    const theirs = new Set(coreUnreached.map((e) => e.label));
    const mine = new Set(unreached);
    const diff = [...[...mine].filter((x) => !theirs.has(x)).map((x) => `+${x}`), ...[...theirs].filter((x) => !mine.has(x)).map((x) => `-${x}`)];
    if (diff.length) errors.push(`entries no card reaches differ from the core's atlas/atlas.json (+ here only, - core only): ${diff.join(', ')}`);
  }
  const specClaims = new Map((coreUnreached ?? []).filter((e) => e.spec_claims?.length).map((e) => [e.label, e.spec_claims]));
  /* Entries the core declares as needing no card (atlas/gaps.toml): the map shows them in their part's Foundations. */
  const dismissed = new Map((coreUnreached ?? []).filter((e) => e.dismissed).map((e) => [e.label, e.dismissed]));
  /** Entries that are part of a card, by card id: the card uses them. */
  const partsOfCard = new Map();
  for (const [label, anchors] of partOf)
    anchors.filter((a) => a.startsWith('result:')).forEach((a) => partsOfCard.set(a.slice(7), [...(partsOfCard.get(a.slice(7)) ?? []), label]));

  /** What a card or entry uses, as result ids (atlas: nodes are the assumption space, not results). */
  const depsOf = (label, extra = []) => {
    const self = label ? rid(label) : null;
    const out = [...new Set([...(label ? nodes.get(label)?.dependencies ?? [] : []), ...extra].filter((d) => nodes.has(d) && !isAtlas(d)).map(rid))].filter((d) => d !== self);
    return out.length ? out : undefined;
  };
  const cite = (c) => {
    const out = (c.references ?? []).map((r) => {
      const e = bib.get(r.key);
      if (!e) errors.push(`${c.path}: reference ${r.key} not in references.bib`);
      return e ? { ...e, role: ROLE[r.relation] ?? 'background' } : null;
    }).filter(Boolean);
    return out.length ? out : undefined;
  };
  const primitives = (c, field) =>
    (c[field] ?? []).map((id) => {
      if (!pathOf.has(id)) errors.push(`${c.path}: ${field} names unknown primitive "${id}"`);
      return pathOf.get(id);
    }).filter(Boolean);

  const results = [];
  const declarations = {};
  /* Formal status. The core's CI audits the axioms of every blueprint name and fails a proved
   * (\leanok) node that uses sorryAx, so a proved card is kernel-verified. */
  const declareCard = (c) => {
    const formal = c.status === 'proved' ? 'verified' : c.status === 'sorry' ? 'sorry' : c.lean?.length ? 'statement' : null;
    if (formal && c.lean?.length) declarations[c.id] = { decl: c.lean[0], status: formal, axioms: [], ...locate(c.lean[0]) };
  };

  for (const t of theorems.sort((a, b) => a.id.localeCompare(b.id))) {
    const node = t.blueprint ? nodes.get(t.blueprint) : undefined;
    if (t.blueprint && !node) errors.push(`${t.path}: blueprint label ${t.blueprint} not in blueprint.json`);
    const quantity = t.quantity ?? t.pillar;
    const modalities = coreAtlas?.modalities ?? ['upper', 'lower', 'universal'];
    if (scheme === 'quantity-modality' && !modalities.includes(t.modality)) errors.push(`${t.path}: modality "${t.modality}" is not ${modalities.join(', ')}`);
    results.push({
      id: t.id,
      title: t.heading.replace(/^T\d\s*:\s*/, ''),
      kind: 'theorem',
      pillar: quantity,
      modality: scheme === 'quantity-modality' ? t.modality : undefined,
      status: MATH[t.status] ?? 'unexplored',
      summary: t.paragraphs.join('\n\n'),
      regionLean: t.region_lean === 'statement' || t.region_lean === 'informal' ? t.region_lean : undefined,
      assumptions: primitives(t, 'region'),
      dependsOn: depsOf(t.blueprint, partsOfCard.get(t.id)),
      blueprint: t.blueprint ?? undefined,
      proofSketch: node?.informalSketch ?? undefined,
      literature: cite(t),
      lean: t.lean?.length ? { decl: t.lean[0] } : undefined,
      registered: firstCommitMonth(t.path),
    });
    declareCard(t);
  }

  for (const c of bridge.sort((a, b) => a.id.localeCompare(b.id))) {
    if (!BRIDGE_KINDS.includes(c.kind)) errors.push(`${c.path}: unknown bridge kind "${c.kind}"`);
    const node = c.blueprint ? nodes.get(c.blueprint) : undefined;
    if (c.blueprint && !node) errors.push(`${c.path}: blueprint label ${c.blueprint} not in blueprint.json`);
    const against = primitives(c, 'against');
    results.push({
      id: c.id,
      title: stripPrefix(c.heading, ['Distance', 'Local-to-global', 'Tester', 'Transfer', 'Limit']).replace(/^./, (x) => x.toUpperCase()),
      kind: 'theorem',
      status: BRIDGE_MATH[c.status] ?? 'unexplored',
      summary: c.paragraphs.join('\n\n'),
      assumptions: primitives(c, 'primitives'),
      bridge: {
        kind: c.kind,
        axis: c.axis,
        access: c.access ?? undefined,
        against: against.length ? against : undefined,
        downward: c.downward ?? undefined,
        check: c.check ?? undefined,
        query: c.query ?? undefined,
        population: c.population ?? undefined,
        constant: c.constant ?? undefined,
        hypotheses: c.hypotheses?.length ? c.hypotheses : undefined,
      },
      dependsOn: depsOf(c.blueprint, partsOfCard.get(c.id)),
      blueprint: c.blueprint ?? undefined,
      proofSketch: node?.informalSketch ?? undefined,
      literature: cite(c),
      lean: c.lean?.length ? { decl: c.lean[0] } : undefined,
      registered: firstCommitMonth(c.path),
    });
    declareCard(c);
  }

  for (const c of certificates.sort((a, b) => a.id.localeCompare(b.id))) {
    if (c.theorem && !theorems.some((t) => t.id === c.theorem)) errors.push(`${c.path}: theorem "${c.theorem}" is not a theorem card`);
    if (!c.theorem && !c.spec) errors.push(`${c.path}: neither a theorem nor a spec claim`);
    const node = c.blueprint ? nodes.get(c.blueprint) : undefined;
    if (c.blueprint && !node) errors.push(`${c.path}: blueprint label ${c.blueprint} not in blueprint.json`);
    const deps = depsOf(c.blueprint, partsOfCard.get(c.id)) ?? [];
    results.push({
      id: c.id,
      title: stripPrefix(c.heading, ['Certificate']).replace(/^./, (x) => x.toUpperCase()),
      kind: 'theorem',
      status: MATH[c.status] ?? 'unexplored',
      summary: c.paragraphs.join('\n\n'),
      assumptions: [],
      certificate: { claim: c.claim, artifact: c.artifact, assumes: c.assumes?.length ? c.assumes : undefined, theorem: c.theorem ?? undefined, spec: c.spec ?? undefined },
      // The theorem it instantiates comes first: selecting the certificate draws the edge to it.
      dependsOn: [...new Set([...(c.theorem ? [c.theorem] : []), ...deps])],
      blueprint: c.blueprint ?? undefined,
      proofSketch: node?.informalSketch ?? undefined,
      literature: cite(c),
      lean: c.lean?.length ? { decl: c.lean[0] } : undefined,
      registered: firstCommitMonth(c.path),
    });
    declareCard(c);
  }

  /* ── Blueprint entries: the lemmas and definitions the cards are made of ── */
  const KIND = { theorem: 'theorem', lemma: 'lemma', corollary: 'corollary', definition: 'definition' };
  const sorted = (set) => (set ? [...set].sort() : undefined);
  for (const n of entries) {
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
      dependsOn: depsOf(n.id),
      proofSketch: n.informalSketch ?? undefined,
      lean: n.leanName ? { decl: n.leanName } : undefined,
      partOf: sorted(partOf.get(n.id)),
      usedBy: sorted(usedBy.get(n.id)),
      specClaims: specClaims.get(n.id),
      dismissed: dismissed.get(n.id),
    });
    /* A definition is verified once its statement elaborates; a result once its proof does. */
    const formal = definition ? (n.statementFormalized && n.isVerified ? 'verified' : null) : proved ? 'verified' : n.statementFormalized ? 'statement' : null;
    if (formal && n.leanName) declarations[id] = { decl: n.leanName, status: formal, axioms: [], ...locate(n.leanName) };
  }

  const coverage = coverageOf(coreAtlas);

  /*
   * The atlas part of each blueprint chapter (atlas/chapters.toml, exported as "chapters"): the map
   * draws every entry inside one of the three parts. Once the core exports it, every chapter an
   * entry is in must have a part.
   */
  const PARTS = ['assumptions', 'theorems', 'bridge'];
  const chapterParts = coreAtlas?.chapters ?? undefined;
  if (chapterParts) {
    for (const [ch, part] of Object.entries(chapterParts)) if (!PARTS.includes(part)) errors.push(`atlas/atlas.json chapters: "${ch}" has part "${part}", not ${PARTS.join(', ')}`);
    const missing = [...new Set(results.map((r) => r.chapter).filter((ch) => ch && !(ch in chapterParts)))];
    if (missing.length) errors.push(`atlas/atlas.json chapters: no part for ${missing.map((c) => `"${c}"`).join(', ')}`);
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
    theoremSpace: scheme,
    assumptions: tree,
    results,
    coverage,
    chapterParts,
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
    `Synced ${REPO} @ ${commit.slice(0, 7)}: ${count(tree)} assumption nodes, ${theorems.length} theorem cards (${scheme}), ` +
      `${bridge.length} bridge cards, ${entries.length} blueprint entries (${entries.filter((n) => partOf.has(n.id)).length} part of a card, ${unreached.length} reached by no card), ` +
      `${Object.values(declarations).filter((d) => d.status === 'verified').length} verified in Lean${coreAtlas ? ', coverage from atlas/atlas.json' : ''}.`,
  );

  syncGenerative();

  /**
   * Sync the Lean-certified Generative Atlas views (`atlas/views/*.json`) into a single compact,
   * normalized static dataset (`content/generative-atlas.json`) for the platform treemap.
   *
   * Zero verification status or axioms are computed here: every status, axiom list, frontier role,
   * sharp bracket, and Bridge classification is copied faithfully from the core's Lean-certified views.
   */
  function syncGenerative() {
    const rawAssump = readText('atlas/views/assumptions-treemap.json');
    const rawTheorems = readText('atlas/views/theorems-treemap.json');
    if (!rawAssump || !rawTheorems) return;

    const assumpTree = JSON.parse(rawAssump);
    const theoremTree = JSON.parse(rawTheorems);
    const bridgeOverlay = JSON.parse(readText('atlas/views/bridge-overlay.json') ?? 'null');
    const frontierBrackets = JSON.parse(readText('atlas/views/frontier-brackets.json') ?? 'null');
    const auditView = JSON.parse(readText('atlas/views/audit-view.json') ?? 'null');
    const proofDag = JSON.parse(readText('atlas/views/proof-dag.json') ?? 'null');

    /* Fallback metadata maps (used seamlessly when syncing against commits before views.py display polish). */
    const M1_CTXS = new Set(['ctx_bare', 'ctx_top', 'ctx_metric', 'ctx_meas', 'ctx_prob', 'ctx_cost', 'ctx_borel_prob', 'ctx_full']);
    const ACRONYMS = {
      iid: 'i.i.d.', slt: 'SLT', icl: 'ICL', dro: 'DRO', l3: 'L3', sota: 'SOTA',
      ml: 'ML', dl: 'DL', gd: 'GD', sgd: 'SGD', tv: 'TV', kl: 'KL',
      prob: 'Probability', meas: 'Measurable', top: 'Topological', wellposed: 'Well-Posed',
      borel: 'Borel', info: 'Information', arch: 'Architecture', archs: 'Architectures',
    };
    const NOISE_PREFIXES = ['Decidable', 'NeZero', 'Subsingleton', 'Inhabited'];
    const scopeFromAudit = new Map();
    for (const [instName, info] of Object.entries(auditView?.scope_breakdown?.task_instance_labs ?? {})) {
      for (const cid of info?.context_ids ?? []) scopeFromAudit.set(cid, { scope: 'task_instance', instanceName: instName });
    }
    const formatTitle = (cid, desc, scope) => {
      if (cid.startsWith('ctx_instance_')) {
        const m = String(desc ?? '').match(/\bfor\s+([A-Za-z][A-Za-z0-9_]*)\s*$/);
        if (m) {
          const split = m[1].replace(/(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/g, ' ').replace(/_/g, ' ');
          return split.split(/\s+/).map((w) => ACRONYMS[w.toLowerCase()] ?? w).join(' ') + ' (Instance)';
        }
      }
      if (scope === 'task_instance' && String(desc ?? '').includes(': ')) {
        const phrase = String(desc).split(': ', 2)[1].split(' (', 1)[0].trim();
        if (phrase && phrase.length <= 64) {
          return phrase.replace(/_/g, ' ').split(/\s+/).map((w) => ACRONYMS[w.toLowerCase()] ?? (w[0].toUpperCase() + w.slice(1))).join(' ');
        }
      }
      const stem = cid.replace(/^ctx_(?:instance_)?/, '');
      const title = stem.split('_').filter(Boolean).map((p) => ACRONYMS[p.toLowerCase()] ?? (p[0].toUpperCase() + p.slice(1))).join(' ') || cid;
      return cid.startsWith('ctx_instance_') ? `${title} (Instance)` : title;
    };
    const cleanStructs = (raw) => {
      const out = new Set();
      for (const s of raw ?? []) {
        const t = String(s).trim();
        if (!t || t.includes('fun ') || t.includes('→')) continue;
        const head = t.split(/[\s\[]/, 1)[0].replace(/^\(|\)$/g, '');
        const short = head.includes('.') ? head.split('.').pop() : head;
        if (!short || NOISE_PREFIXES.some((p) => short.startsWith(p))) continue;
        out.add(short);
      }
      return [...out].sort();
    };

    /* Proof DAG lookup for lean_decl, axioms, composed steps, and sequent-to-sequent dependencies. */
    const dagNodeById = new Map((proofDag?.nodes ?? []).map((n) => [n.sequent_id, n]));
    const depsBySeq = new Map();
    for (const e of proofDag?.edges ?? []) {
      if (!depsBySeq.has(e.to_sequent_id)) depsBySeq.set(e.to_sequent_id, []);
      depsBySeq.get(e.to_sequent_id).push(e.from_sequent_id);
    }

    /* Bridge regions per closure class (with distance metric when available). */
    const bridgeByClass = new Map();
    for (const br of bridgeOverlay?.bridge_regions ?? []) {
      const cid = br.closure_class_id;
      if (!bridgeByClass.has(cid)) bridgeByClass.set(cid, []);
      bridgeByClass.get(cid).push({
        access: br.access_model,
        status: br.bridge_status,
        ...(br.distance_metric && br.distance_metric !== 'unspecified' ? { metric: br.distance_metric } : {}),
      });
    }

    /* 1 · Contexts & canonical Hasse assumption classes. */
    const contexts = [];
    const classes = [];
    const ctxScopeMap = new Map();
    for (const ctxNode of assumpTree.root?.children ?? []) {
      const cid = ctxNode.context_id;
      const fallbackScope = M1_CTXS.has(cid)
        ? { scope: 'm1_frozen_logic', instanceName: null }
        : scopeFromAudit.get(cid) ?? (cid.startsWith('ctx_instance_') ? { scope: 'task_instance', instanceName: cid.slice('ctx_instance_'.length) } : { scope: 'core_general_dl', instanceName: null });
      const scope = ctxNode.scope ?? fallbackScope.scope;
      const instanceName = ctxNode.instance_name ?? fallbackScope.instanceName ?? null;
      const description = ctxNode.description ?? '';
      const title = ctxNode.display_title ?? formatTitle(cid, description, scope);
      const structs = ctxNode.display_structs ?? cleanStructs(ctxNode.active_structs);
      ctxScopeMap.set(cid, { scope, instanceName, title });
      contexts.push({
        id: cid,
        title,
        scope,
        instanceName,
        description,
        parentIds: ctxNode.parent_context_ids ?? [],
        structs,
        rawStructCount: (ctxNode.active_structs ?? []).length,
      });

      const walkClass = (node, parentId) => {
        if (node.kind === 'closure_class') {
          const loc = node.consistency_lean ? locate(node.consistency_lean) : {};
          classes.push({
            id: node.closure_class_id,
            ctx: node.context_id,
            parent: parentId,
            label: node.label,
            closureSize: node.closure_size ?? 0,
            consistency: node.consistency_status ?? 'unknown',
            consistencyLean: node.consistency_lean ?? null,
            ...(loc.file ? { consistencyFile: loc.file, consistencyLine: loc.line } : {}),
            sequentIds: node.sequent_ids ?? [],
            bridge: bridgeByClass.get(node.closure_class_id) ?? (node.bridge_status ?? []).map((b) => ({ access: b.access_model, status: b.bridge_status })),
          });
          for (const ch of node.children ?? []) walkClass(ch, node.closure_class_id);
        }
      };
      for (const rootCls of ctxNode.children ?? []) walkClass(rootCls, null);
    }

    /* 2 · Single-occurrence sequent leaves from theorems-treemap.json. */
    const sequents = [];
    const walkTheorems = (node, ctxId, clsId, headLabel) => {
      if (node.kind === 'context') {
        for (const ch of node.children ?? []) walkTheorems(ch, node.context_id, null, null);
      } else if (node.kind === 'assumption_region') {
        for (const ch of node.children ?? []) walkTheorems(ch, ctxId, node.closure_class_id, null);
      } else if (node.kind === 'conclusion_head') {
        for (const ch of node.children ?? []) walkTheorems(ch, ctxId, clsId, node.head ?? node.label);
      } else if (node.kind === 'sequent_leaf') {
        const dag = dagNodeById.get(node.sequent_id);
        const leanDecl = node.lean_decl ?? dag?.lean_decl ?? null;
        const axioms = node.axioms ?? dag?.axioms ?? [];
        const steps = Array.isArray(dag?.steps) ? dag.steps.map((s) => s.lean_decl).filter(Boolean) : undefined;
        const loc = leanDecl ? locate(leanDecl) : steps?.[0] ? locate(steps[0]) : {};
        const deps = depsBySeq.get(node.sequent_id);
        sequents.push({
          id: node.sequent_id,
          ctx: ctxId,
          cls: clsId,
          head: headLabel ?? node.observable_head ?? 'native:unknown',
          observable: node.observable_head ?? headLabel ?? 'unknown',
          label: node.label,
          status: node.status,
          tier: node.tier,
          layer: node.view_layer === 'audit' ? 'audit' : 'substantive',
          role: node.frontier_role ?? 'open-frontier',
          certified: Boolean(node.certified_by_lean),
          minimal: Boolean(node.proved_subset_minimal),
          nonvacKernel: Boolean(node.nonvacuity_kernel_certified),
          proofKind: dag?.proof_kind ?? null,
          leanDecl,
          ...(loc.file ? { leanFile: loc.file, leanLine: loc.line } : {}),
          ...(steps?.length ? { steps } : {}),
          axioms,
          ...(node.bridge_transfer_ids?.length ? { transfers: node.bridge_transfer_ids } : {}),
          ...(deps?.length ? { deps: [...new Set(deps)].sort() } : {}),
        });
      }
    };
    for (const ctxNode of theoremTree.root?.children ?? []) walkTheorems(ctxNode, null, null, null);

    /* 3 · Sharp quantitative brackets [L_R, U_R]. */
    const brackets = (frontierBrackets?.sharp_brackets ?? []).map((b) => ({
      ctx: b.context_id,
      cls: b.closure_class_id,
      observable: b.observable_head,
      status: b.bracket_status,
      sealedRate: b.sealed_rate ?? null,
      upper: b.upper_bounds?.[0]?.rate_expr ?? null,
      lower: b.lower_bounds?.[0]?.rate_expr ?? null,
      upperSeqId: b.upper_bounds?.[0]?.sequent_id || null,
      lowerSeqId: b.lower_bounds?.[0]?.sequent_id || null,
      upperCount: (b.upper_bounds ?? []).length,
      lowerCount: (b.lower_bounds ?? []).length,
      certified: Boolean(b.certified_by_lean),
    }));

    /* 4 · Bridge cards, transfers, and spec claims. */
    const bridgeCards = (bridgeOverlay?.bridge_cards ?? []).map((c) => {
      const decl = c.lean_decls?.[0] ?? null;
      const loc = decl ? locate(decl) : {};
      return {
        id: c.id,
        status: c.bridge_statuses?.[0] ?? c.bridge_status ?? 'bridge-open',
        access: (c.access_models ?? [c.access_model]).filter(Boolean).join(', '),
        metric: (c.distance_metrics ?? [c.distance_metric]).filter(Boolean).join(', '),
        notes: c.notes ?? '',
        constSummary: (c.local_to_global_consts ?? []).join('; '),
        leanDecls: c.lean_decls ?? [],
        ...(loc.file ? { leanFile: loc.file, leanLine: loc.line } : {}),
        certified: Boolean(c.certified_by_lean),
      };
    });
    const bridgeTransfers = (bridgeOverlay?.bridge_transfers ?? []).map((t) => {
      const loc = t.lean_decl ? locate(t.lean_decl) : {};
      return {
        id: t.id,
        sequentId: t.sequent_id ?? null,
        metric: t.distance_metric ?? '',
        scope: t.transfer_scope ?? '',
        targetClass: t.target_setting_class ?? '',
        penalty: t.penalty_formula ?? '',
        leanDecl: t.lean_decl ?? null,
        ...(loc.file ? { leanFile: loc.file, leanLine: loc.line } : {}),
        certified: Boolean(t.certified_by_lean),
      };
    });
    const specClaims = (bridgeOverlay?.spec_claims ?? []).map((s) => {
      const decl = s.sound_lean_decls?.[0] ?? s.lean_decls?.[0] ?? null;
      const loc = decl ? locate(decl) : {};
      return {
        id: s.id,
        observable: s.observable ?? '',
        domain: s.domain ?? '',
        assuranceLevel: s.assurance_level ?? '',
        regionLean: s.region_lean ?? 'informal',
        sequentIds: s.sequent_ids ?? [],
        leanDecls: s.lean_decls ?? [],
        ...(loc.file ? { leanFile: loc.file, leanLine: loc.line } : {}),
        certified: Boolean(s.certified_by_lean),
      };
    });

    /* 5 · Summary counters (straight from Lean-certified views). */
    const scopeBreakdown = {};
    for (const ctx of contexts) {
      scopeBreakdown[ctx.scope] ??= { contexts: 0, sequents: 0, substantive: 0, audit: 0 };
      scopeBreakdown[ctx.scope].contexts++;
    }
    for (const s of sequents) {
      const sc = ctxScopeMap.get(s.ctx)?.scope ?? 'core_general_dl';
      scopeBreakdown[sc] ??= { contexts: 0, sequents: 0, substantive: 0, audit: 0 };
      scopeBreakdown[sc].sequents++;
      if (s.layer === 'audit') scopeBreakdown[sc].audit++;
      else scopeBreakdown[sc].substantive++;
    }

    const fbSum = frontierBrackets?.summary_counts ?? {};
    const brSum = bridgeOverlay?.summary_counts ?? {};
    const avToggle = auditView?.toggle_summary ?? {};
    const toggle = theoremTree.audit_toggle_summary ?? {};
    const summary = {
      contexts: contexts.length,
      closureClasses: classes.length,
      sequents: sequents.length,
      substantiveSequents: toggle.substantive_leaves ?? sequents.filter((s) => s.layer === 'substantive').length,
      auditSequents: toggle.audit_leaves ?? sequents.filter((s) => s.layer === 'audit').length,
      trueCeiling: toggle.true_ceiling_leaves ?? 0,
      falseFloor: toggle.false_floor_leaves ?? 0,
      openFrontier: toggle.open_frontier_leaves ?? 0,
      inheritedTrue: toggle.inherited_true_leaves ?? 0,
      nonvacuityKernelCertified: avToggle.nonvacuity_kernel_certified_count ?? sequents.filter((s) => s.nonvacKernel).length,
      provedSubsetMinimal: avToggle.proved_subset_minimal_count ?? sequents.filter((s) => s.minimal).length,
      frontierCount: fbSum.total_frontiers ?? 0,
      frontierGridCells: fbSum.total_frontier_grid_cells ?? 0,
      inheritedCompressed: fbSum.total_inherited_compressed_entries ?? 0,
      sharpBrackets: brackets.length,
      sealedBrackets: fbSum.sealed_brackets ?? brackets.filter((b) => b.status === 'sealed').length,
      openGapBrackets: fbSum.open_gap_brackets ?? brackets.filter((b) => b.status === 'open-gap').length,
      bridgeRegions: (bridgeOverlay?.bridge_regions ?? []).length,
      bridgeCounts: {
        whiteBoxCheckable: brSum.white_box_checkable ?? 0,
        blackBoxTestable: brSum.black_box_testable ?? 0,
        provablyUntestable: brSum.provably_untestable ?? 0,
        bridgeOpen: brSum.bridge_open ?? 0,
        certifiedTransfers: brSum.certified_transfers ?? bridgeTransfers.filter((t) => t.certified).length,
        certifiedBridgeCards: brSum.certified_bridge_cards ?? bridgeCards.filter((c) => c.certified).length,
        certifiedSpecClaims: brSum.certified_spec_claims ?? specClaims.filter((s) => s.certified).length,
      },
      missingMinimalityQueue: avToggle.missing_minimality_queue_count ?? (auditView?.missing_minimality_queue ?? []).length,
      missingWitnessQueue: avToggle.missing_witness_queue_count ?? (auditView?.missing_witness_queue ?? []).length,
      scopeBreakdown,
    };

    writeFileSync(
      OUT_GENERATIVE,
      JSON.stringify({
        schema: 'opentheory.generative/v1',
        source: REPO,
        commit,
        committedAt,
        summary,
        contexts,
        classes,
        sequents,
        brackets,
        bridgeCards,
        bridgeTransfers,
        specClaims,
      }) + '\n',
    );
    console.log(
      `Synced generative atlas @ ${commit.slice(0, 7)}: ${summary.contexts} contexts, ${summary.closureClasses} assumption classes, ` +
        `${summary.sequents} sequents (${summary.substantiveSequents} substantive, ${summary.auditSequents} audit), ` +
        `${summary.sharpBrackets} sharp brackets (${summary.sealedBrackets} sealed), ${summary.bridgeRegions} bridge regions.`,
    );
  }

  /**
   * The core's coverage export (atlas/atlas.json, written by check_atlas.py), keyed by the map's
   * assumption ids. The platform shows these; it never recomputes the closure and modality rules.
   */
  function coverageOf(a) {
    if (!a) return undefined;
    const at = (id) => {
      if (!pathOf.has(id)) errors.push(`atlas/atlas.json names unknown primitive or instance "${id}"`);
      return pathOf.get(id) ?? id;
    };
    const cells = {};
    for (const c of a.cells ?? []) {
      const cell = { state: c.state };
      if (c.covering?.length) cell.covering = c.covering;
      if (c.touching?.length) cell.touching = c.touching;
      (cells[at(c.primitive)] ??= {})[`${c.quantity}.${c.modality}`] = cell;
    }
    const located = {};
    for (const b of a.bridge ?? []) {
      const ids = (xs) => [...new Set((xs ?? []).map((x) => x.card))];
      (located[at(b.primitive)] ??= {})[b.access] = { status: b.status, testable: ids(b.testable), untestable: ids(b.untestable) };
    }
    const g = a.gaps ?? {};
    return {
      quantities: a.quantities,
      modalities: a.modalities,
      summary: a.summary,
      cells,
      bridge: located,
      instances: (a.instances ?? []).map((i) => ({ instance: at(i.instance), pair: `${i.quantity}.${i.modality}`, theorems: i.theorems })),
      gaps: {
        emptyPairs: (g.empty_pairs ?? []).map((p) => `${p.quantity}.${p.modality}`),
        instancePairs: (g.instance_pairs ?? []).map((p) => ({ instance: at(p.instance), pair: `${p.quantity}.${p.modality}` })),
        matchedBounds: g.matched_bounds ?? [],
        unmatchedUpper: g.unmatched_upper ?? [],
        unmatchedLower: g.unmatched_lower ?? [],
        openCards: g.open_cards ?? [],
      },
    };
  }

  /* ───────────────────────────── Helpers ───────────────────────────── */

  function locate(decl) {
    if (locateCache.has(decl)) return locateCache.get(decl);
    const name = decl.split('.').pop();
    const hits = declIndex.get(name) ?? [];
    let res;
    if (hits.length <= 1) res = hits[0] ? { file: hits[0].file, line: hits[0].line } : {};
    else {
      /* Same short name in several files: keep the one that opens the declaration's namespace. */
      const ns = decl.split('.').slice(0, -1).join('.');
      const inNs = hits.filter(({ namespaces }) => namespaces.some((m) => ns === m || ns.endsWith('.' + m)));
      res = inNs.length === 1 ? { file: inNs[0].file, line: inNs[0].line } : {};
    }
    locateCache.set(decl, res);
    return res;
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
