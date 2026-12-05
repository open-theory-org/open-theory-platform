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
const OUT_UNIFIED = new URL('../content/unified-6axis.json', import.meta.url);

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
  /* Single-pass declaration index for O(1) locate() across all Lean files. */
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
      const shortName = m[1].split('.').pop();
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

  syncUnified6Axis();

  /**
   * Sync `atlas/unified-6axis.json` (6+1 primitive implication edges, Models.Grammar atoms &
   * Lean preservation rules, auto-indexed Lean 6-axis theorems, open frontiers, and card
   * kernel certificates) into compact `content/unified-6axis.json`, resolving full platform
   * assumption paths and exact GitHub `formal/` file+line locations.
   */
  function syncUnified6Axis() {
    const raw = readText('atlas/unified-6axis.json');
    if (!raw) return;
    const u = JSON.parse(raw);
    const primPath = (id) => pathOf.get(id) ?? null;

    const implications = (u.implications ?? [])
      .map((e) => {
        const from = primPath(e.from);
        const to = primPath(e.to);
        if (!from || !to) return null;
        const loc = e.lean ? locate(e.lean) : {};
        return {
          from,
          to,
          ...(e.lean ? { lean: e.lean } : {}),
          ...(loc.file ? { file: loc.file, line: loc.line } : {}),
        };
      })
      .filter(Boolean);

    const specializations = (u.specializations ?? [])
      .map((e) => {
        const from = primPath(e.from);
        const to = primPath(e.to);
        return from && to ? { from, to } : null;
      })
      .filter(Boolean);

    const primitiveTypeclasses = {};
    for (const [pid, tcs] of Object.entries(u.primitive_typeclasses ?? {})) {
      const full = primPath(pid);
      if (full && tcs?.length) primitiveTypeclasses[full] = tcs;
    }

    const leanTheorems = (u.lean_theorems ?? [])
      .map((t) => {
        const assumptions = [...new Set((t.primitives ?? []).map(primPath).filter(Boolean))];
        if (!assumptions.length) return null;
        const loc = t.lean_decl ? locate(t.lean_decl) : {};
        return {
          id: t.id,
          leanDecl: t.lean_decl ?? null,
          ...(loc.file ? { file: loc.file, line: loc.line } : {}),
          status: t.status,
          certified: Boolean(t.certified_by_lean),
          nonvacKernel: Boolean(t.nonvacuity_kernel_certified),
          minimal: Boolean(t.proved_subset_minimal),
          axioms: t.axioms ?? [],
          observableId: t.observable_id,
          observableLabel: t.observable_label,
          modality: t.modality,
          assumptions,
          axes: t.axes ?? [],
          sideConditions: t.side_conditions ?? [],
          conclusion: t.conclusion_pretty ?? '',
          ...(t.bracket ? { bracket: t.bracket } : {}),
        };
      })
      .filter(Boolean);

    const openFrontiers = (u.open_frontiers ?? []).map((f) => {
      const loc = f.lean_decl ? locate(f.lean_decl) : {};
      return {
        id: f.id,
        source: f.source,
        title: f.title,
        leanDecl: f.lean_decl ?? null,
        ...(loc.file ? { file: loc.file, line: loc.line } : {}),
        observableId: f.observable_id,
        observableLabel: f.observable_label,
        modality: f.modality,
        assumptions: [...new Set((f.primitives ?? []).map(primPath).filter(Boolean))],
      };
    });

    const grammar = u.grammar
      ? {
          atoms: (u.grammar.atoms ?? []).map((a) => ({
            ...a,
            leanUrls: Object.fromEntries(
              [a.lean_op, ...(a.lean_proofs ?? [])]
                .map((d) => [d, locate(d)])
                .filter(([, loc]) => loc.file),
            ),
          })),
          combinators: (u.grammar.combinators ?? []).map((c) => ({
            ...c,
            introduces: (c.introduces ?? []).map(primPath).filter(Boolean),
            leanUrls: Object.fromEntries(
              [c.lean_decl, ...(c.lean_proofs ?? [])]
                .map((d) => [d, locate(d)])
                .filter(([, loc]) => loc.file),
            ),
          })),
          propertyToPrimitive: (u.grammar.property_to_primitive ?? [])
            .map((r) => {
              const full = primPath(r.primitive);
              if (!full) return null;
              const loc = locate(r.lean_proof);
              return {
                property: r.property,
                primitive: full,
                shortId: r.primitive,
                leanProof: r.lean_proof,
                ...(loc.file ? { file: loc.file, line: loc.line } : {}),
                reason: r.reason,
              };
            })
            .filter(Boolean),
        }
      : null;

    const bridgeTransfers = (u.bridge_transfers ?? []).map((t) => {
      const loc = t.lean_decl ? locate(t.lean_decl) : {};
      return {
        id: t.id,
        metric: t.distance_metric ?? '',
        scope: t.transfer_scope ?? '',
        targetClass: t.target_setting_class ?? '',
        penalty: t.penalty_formula ?? '',
        leanDecl: t.lean_decl ?? null,
        ...(loc.file ? { file: loc.file, line: loc.line } : {}),
        certified: Boolean(t.certified_by_lean),
      };
    });

    writeFileSync(
      OUT_UNIFIED,
      JSON.stringify({
        schema: 'opentheory.unified6axis/v1',
        source: REPO,
        commit,
        committedAt,
        summary: u.summary,
        implications,
        specializations,
        primitiveTypeclasses,
        grammar,
        leanTheorems,
        cardCertificates: u.card_certificates ?? {},
        openFrontiers,
        bridgeTransfers,
      }) + '\n',
    );
    console.log(
      `Synced unified 6+1 atlas @ ${commit.slice(0, 7)}: ${implications.length} implies edges, ` +
        `${specializations.length} specializes edges, ${leanTheorems.length} Lean 6-axis theorems, ` +
        `${openFrontiers.length} open frontiers, ${grammar?.atoms.length ?? 0} grammar atoms.`,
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
