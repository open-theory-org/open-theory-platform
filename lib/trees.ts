import { allAssumptions, allResults, assumptionPath, displayStatus, formalDeclaration, getAssumption, isAncestorOrSelf, PILLARS, resultsInPillar, taskAssumption, type DisplayStatus } from './registry';
import type { Pillar, Result } from './schema';

/** Node shape consumed by the map treemap. */
export interface TreeDatum {
  id: string;
  label: string;
  /** Secondary line: a question, Mathlib names, a result id. */
  sublabel?: string;
  kind: 'root' | 'group' | 'leaf' | 'empty';
  status?: DisplayStatus;
  /** What a leaf is, for colouring: one of CLS (a result's kind, or a kind of assumption). */
  cls?: number;
  /** Area of a leaf relative to an ordinary one (default 1). Keeps large generated or definition-heavy
   *  groups from crowding out the cards that results are stated with. */
  weight?: number;
  /** Results in this cell: for an assumption, those that assume it or something inside it; for a
   *  theorem-space group, the results it holds. Lets the map show where theorems actually are. */
  count?: number;
  /** What a click selects. Theorem-space groups select the assumption they add. */
  ref?: { type: 'assumption' | 'result' | 'pillar'; id: string };
  children?: TreeDatum[];
}

/** Leaf classes (TreeDatum.cls). */
export const CLS = ['', 'theorem', 'lemma', 'corollary', 'definition', 'generated', 'instance', 'counterexample', 'assumption'] as const;
const cls = (c: (typeof CLS)[number]) => CLS.indexOf(c);

export type Branch = 'assumptions' | 'theorems' | 'library';

/* ───────────────────────── Assumption space ───────────────────────── */

function assumptionTree(): TreeDatum {
  const results = allResults();
  const build = (id: string): TreeDatum => {
    const a = getAssumption(id)!;
    const children = a.children.map(build);
    /* A generated family (often dozens of Mathlib cases) gets half the area of one hand-written card. */
    const weight = a.generated && !children.length ? 0.5 / Math.max(1, getAssumption(a.parent!)?.children.length ?? 1) : undefined;
    return {
      id: a.id,
      label: a.name,
      weight,
      cls: children.length ? undefined : cls(a.generated ? 'generated' : a.instance ? 'instance' : 'assumption'),
      sublabel: a.mathlib?.join(' · '),
      count: results.filter((r) => r.assumptions.some((x) => isAncestorOrSelf(a.id, x))).length,
      kind: children.length ? 'group' : 'leaf',
      ref: { type: 'assumption', id: a.id },
      children: children.length ? children : undefined,
    };
  };
  const axes = allAssumptions().filter((a) => a.parent === null);
  return { id: 'assumptions', label: 'Assumption space', sublabel: 'What we assume', kind: 'group', children: axes.map((a) => build(a.id)) };
}

/* ─────────────────────────── Theorem space ─────────────────────────── */

interface Trie {
  aid: string | null;
  children: Map<string, Trie>;
  leaves: TreeDatum[];
}

function leaf(r: Result): TreeDatum {
  // On the map a definition is coloured as a definition: green means a proof, not an elaborated statement.
  return {
    id: r.id,
    label: r.title,
    sublabel: r.id,
    kind: 'leaf',
    status: r.kind === 'definition' ? 'definition' : displayStatus(r),
    cls: cls(r.kind),
    ref: { type: 'result', id: r.id },
  };
}

/**
 * A theorem family nested by progressively stronger task assumptions.
 * Single-child chains are merged so deep, sparse branches stay legible;
 * the merged path is kept in the sublabel.
 */
function familyTree(id: string, label: string, sublabel: string, rs: Result[], ref?: TreeDatum['ref']): TreeDatum {
  const root: Trie = { aid: null, children: new Map(), leaves: [] };
  rs.forEach((r) => {
    const t = taskAssumption(r);
    let node = root;
    (t ? assumptionPath(t).slice(1) : []).forEach((a) => {
      if (!node.children.has(a.id)) node.children.set(a.id, { aid: a.id, children: new Map(), leaves: [] });
      node = node.children.get(a.id)!;
    });
    node.leaves.push(leaf(r));
  });

  const toDatum = (t: Trie): TreeDatum[] => [...t.leaves, ...[...t.children.values()].map((c) => collapse(c, []))];
  const collapse = (t: Trie, chain: string[]): TreeDatum => {
    const names = [...chain, getAssumption(t.aid!)!.name];
    if (t.leaves.length === 0 && t.children.size === 1) return collapse([...t.children.values()][0], names);
    const children = toDatum(t);
    return {
      id: `${id}:${t.aid}`,
      label: '+\u00a0' + names[names.length - 1], // no break after the +
      count: countLeaves(children),
      sublabel: names.length > 1 ? names.join(' › ') : undefined,
      kind: 'group',
      ref: { type: 'assumption', id: t.aid! },
      children,
    };
  };

  const children = toDatum(root);
  return {
    id,
    label,
    sublabel,
    count: rs.length,
    kind: 'group',
    ref,
    children: children.length ? children : [{ id: `${id}:empty`, label: 'No registered results', kind: 'empty', ref }],
  };
}

function countLeaves(ds: TreeDatum[]): number {
  return ds.reduce((n, d) => n + (d.children ? countLeaves(d.children) : d.status ? 1 : 0), 0);
}

function theoremTree(): TreeDatum {
  const foundations = allResults().filter((r) => !r.pillar && !r.chapter);
  return {
    id: 'theorems',
    label: 'Theorem space',
    sublabel: 'What we prove',
    kind: 'group',
    children: [
      ...PILLARS.map((p) => familyTree(p.id, `${p.id} · ${p.name}`, p.question, resultsInPillar(p.id as Pillar), { type: 'pillar', id: p.id })),
      ...(foundations.length ? [familyTree('F', 'Foundations', 'Definitions every family uses', foundations)] : []),
    ],
  };
}

/* ──────────────────────────── Proof library ──────────────────────────── */

/** Definitions are many and small: a third of the area of a theorem or lemma. */
const libLeaf = (r: Result): TreeDatum => (r.kind === 'definition' ? { ...leaf(r), weight: 1 / 3 } : leaf(r));
const proofs = (rs: Result[]) => rs.filter((r) => r.kind !== 'definition').length;

/**
 * Every blueprint entry that is not an atlas card: by blueprint chapter, then by the Lean file that
 * holds it, so the library reads as its chapters and their files. Kind is shown by colour.
 */
function libraryTree(): TreeDatum {
  const byChapter = new Map<string, Result[]>();
  allResults()
    .filter((r) => r.chapter && !r.pillar)
    .forEach((r) => {
      if (!byChapter.has(r.chapter!)) byChapter.set(r.chapter!, []);
      byChapter.get(r.chapter!)!.push(r);
    });
  const chapters = [...byChapter].map(([chapter, rs], i): TreeDatum => {
    const id = `library:${i}`;
    const byFile = new Map<string, Result[]>();
    rs.forEach((r) => {
      const f = formalDeclaration(r.id)?.file ?? '';
      if (!byFile.has(f)) byFile.set(f, []);
      byFile.get(f)!.push(r);
    });
    const files = [...byFile].sort(([a], [b]) => (a ? (b ? a.localeCompare(b) : -1) : 1));
    const children: TreeDatum[] =
      files.length === 1
        ? files[0][1].map(libLeaf)
        : files.map(([file, frs]) => {
            const path = file.replace(/^formal\/(core\/)?/, '').replace(/\.lean$/, '');
            const cut = path.lastIndexOf('/');
            return {
              id: `${id}:${file || 'unlocated'}`,
              label: file ? path.slice(cut + 1) : 'Source file not pinned down',
              sublabel: file && cut > 0 ? path.slice(0, cut).replace(/\//g, ' › ') : undefined,
              count: proofs(frs),
              kind: 'group',
              children: frs.map(libLeaf),
            };
          });
    return { id, label: chapter, count: proofs(rs), kind: 'group', children };
  });
  return { id: 'library', label: 'Proof library', sublabel: 'Every entry of the Lean blueprint, by chapter and file', kind: 'group', children: chapters };
}

/* ─────────────────────────────── The map ─────────────────────────────── */

/** One tree holding the two spaces and the proof library. The map gives each a fixed share of the canvas. */
export function mapTree(): TreeDatum {
  const library = libraryTree();
  return { id: 'map', label: 'Map', kind: 'root', children: [assumptionTree(), theoremTree(), ...(library.children?.length ? [library] : [])] };
}

export interface IndexEntry {
  datum: TreeDatum;
  parent: string | null;
  depth: number;
  branch: Branch | null;
  /** Ids of this node and everything under it. */
  descendants: Set<string>;
}

export function indexTree(root: TreeDatum): Map<string, IndexEntry> {
  const map = new Map<string, IndexEntry>();
  const walk = (d: TreeDatum, parent: string | null, depth: number, branch: Branch | null): Set<string> => {
    const b = depth === 1 ? (d.id as Branch) : branch;
    const desc = new Set<string>([d.id]);
    d.children?.forEach((c) => walk(c, d.id, depth + 1, b).forEach((x) => desc.add(x)));
    map.set(d.id, { datum: d, parent, depth, branch: b, descendants: desc });
    return desc;
  };
  walk(root, null, 0, null);
  return map;
}

/** Ids from the root down to `id`. */
export function pathTo(index: Map<string, IndexEntry>, id: string): string[] {
  const out: string[] = [];
  let cur: string | null = id;
  while (cur && index.has(cur)) {
    out.unshift(cur);
    cur = index.get(cur)!.parent;
  }
  return out;
}
