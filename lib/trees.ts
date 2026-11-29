import { allAssumptions, allResults, assumptionPath, displayStatus, getAssumption, PILLARS, resultsInPillar, taskAssumption, type DisplayStatus } from './registry';
import type { Pillar, Result } from './schema';

/** Node shape consumed by the map treemap. */
export interface TreeDatum {
  id: string;
  label: string;
  /** Secondary line: a question, Mathlib names, a result id. */
  sublabel?: string;
  kind: 'root' | 'group' | 'leaf' | 'empty';
  status?: DisplayStatus;
  /** What a click selects. Theorem-space groups select the assumption they add. */
  ref?: { type: 'assumption' | 'result' | 'pillar'; id: string };
  children?: TreeDatum[];
}

export type Branch = 'assumptions' | 'theorems';

/* ───────────────────────── Assumption space ───────────────────────── */

function assumptionTree(): TreeDatum {
  const build = (id: string): TreeDatum => {
    const a = getAssumption(id)!;
    const children = a.children.map(build);
    return {
      id: a.id,
      label: a.name,
      sublabel: a.mathlib?.join(' · '),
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
  return { id: r.id, label: r.title, sublabel: r.id, kind: 'leaf', status: displayStatus(r), ref: { type: 'result', id: r.id } };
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
    return {
      id: `${id}:${t.aid}`,
      label: '+ ' + names[names.length - 1],
      sublabel: names.length > 1 ? names.join(' › ') : undefined,
      kind: 'group',
      ref: { type: 'assumption', id: t.aid! },
      children: toDatum(t),
    };
  };

  const children = toDatum(root);
  return {
    id,
    label,
    sublabel,
    kind: 'group',
    ref,
    children: children.length ? children : [{ id: `${id}:empty`, label: 'No registered results', kind: 'empty', ref }],
  };
}

function theoremTree(): TreeDatum {
  const foundations = allResults().filter((r) => !r.pillar);
  return {
    id: 'theorems',
    label: 'Theorem space',
    sublabel: 'What we prove',
    kind: 'group',
    children: [
      ...PILLARS.map((p) => familyTree(p.id, `${p.id} · ${p.name}`, p.question, resultsInPillar(p.id as Pillar), { type: 'pillar', id: p.id })),
      familyTree('F', 'Foundations', 'Definitions every family uses', foundations),
    ],
  };
}

/* ─────────────────────────────── The map ─────────────────────────────── */

/** One tree holding both spaces. The map gives each a fixed share of the canvas. */
export function mapTree(): TreeDatum {
  return { id: 'map', label: 'Map', kind: 'root', children: [assumptionTree(), theoremTree()] };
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
