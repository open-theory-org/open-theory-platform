import {
  allAssumptions,
  allResults,
  assumptionPath,
  bridgeCards,
  BRIDGE_KINDS,
  CHAPTER_PARTS,
  COVERAGE,
  displayStatus,
  getAssumption,
  getResult,
  isAncestorOrSelf,
  MODALITIES,
  PILLARS,
  resultsInPillar,
  THEOREM_SCHEME,
  type DisplayStatus,
} from './registry';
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
  /** Results in this cell: for an assumption, the cards that assume it or something inside it; for a
   *  theorem-space or bridge group, the cards it holds. Lets the map show where theorems actually are. */
  count?: number;
  /** What a click selects. A card's own tile selects the card. */
  ref?: { type: 'assumption' | 'result' | 'pillar' | 'gen-context' | 'gen-region' | 'gen-sequent' | 'gen-bracket' | 'gen-bridge'; id: string };
  /** Scope code for generative nodes (1 = core_general_dl, 2 = task_instance, 3 = m1_frozen_logic). */
  scope?: number;
  children?: TreeDatum[];
}

/** Leaf classes (TreeDatum.cls). */
export const CLS = ['', 'theorem', 'lemma', 'corollary', 'definition', 'generated', 'instance', 'counterexample', 'assumption'] as const;
const cls = (c: (typeof CLS)[number]) => CLS.indexOf(c);

/** The map's bands: the core atlas's three parts, and nothing else. */
export type Branch = 'assumptions' | 'theorems' | 'bridge';
type Part = Branch;

/**
 * PROVISIONAL, until the core exports its own assignment (CHAPTER_PARTS: "chapters" in
 * atlas/atlas.json, from atlas/chapters.toml; core PR #12): the part each blueprint chapter belongs to.
 * Mirrors that PR; delete it once the sync has brought the key in. The platform does not decide the taxonomy; this only
 * keeps every entry inside one of the three parts meanwhile. A chapter not listed goes to theorems.
 */
const PROVISIONAL_CHAPTER_PARTS: Record<string, Part> = {
  'The assumption space': 'assumptions',
  'Atlas of the assumption space': 'assumptions',
  'The model grammar': 'assumptions',
  Data: 'assumptions',
  Architectures: 'assumptions',
  Parameterization: 'assumptions',
  'The theorem space': 'theorems',
  Representation: 'theorems',
  Optimization: 'theorems',
  Generalization: 'theorems',
  Dynamics: 'theorems',
  'Gradient-descent plateau and singular learning': 'theorems',
  'Resolution of singularities and the learning coefficient': 'theorems',
  'Certified generalization of a trained network': 'theorems',
  'Checked reuse foundation': 'theorems',
  'The bridge: from a real task to a region': 'bridge',
  'From data to a guarantee': 'bridge',

  'Design-based certificates from a public seed': 'bridge',
  'Exact integer networks and region certificates': 'bridge',
  Specifications: 'bridge',
};

function partOf(chapter: string | undefined): Part {
  return (chapter && (CHAPTER_PARTS?.[chapter] ?? PROVISIONAL_CHAPTER_PARTS[chapter])) || 'theorems';
}

/* ──────────────────────── Where blueprint entries go ────────────────────────
 *
 * One rule: a blueprint entry sits in the smallest group of the map that holds every card it is
 * part of (it declares one of the card's Lean names) or, failing that, every card that uses it
 * (through blueprint dependencies; the sync records both). Inside a single card, it is one of the
 * card's tiles. Above a card, it goes in that group's Foundations; shared by several parts, in the
 * Foundations of the part its blueprint chapter belongs to. An entry no card reaches goes in its
 * chapter's part, under "No card yet", until the core gives it a card. */

/** Ids from the band down to the node an anchor names (a card, an assumption, a quantity). */
function anchorPath(anchor: string): string[] | null {
  const cut = anchor.indexOf(':');
  const type = anchor.slice(0, cut);
  const id = anchor.slice(cut + 1);
  if (type === 'assumption') return getAssumption(id) ? ['assumptions', ...assumptionPath(id).map((a) => a.id)] : null;
  if (type === 'quantity') return ['theorems', id];
  const r = type === 'result' ? getResult(id) : undefined;
  if (r?.bridge) return ['bridge', bridgeKindId(r.bridge.kind), r.id];
  if (r?.certificate) return ['bridge', CERTIFICATES, r.id];
  if (r?.pillar) return ['theorems', ...theoremPath(r)];
  return null;
}

const bridgeKindId = (kind: string) => `bridge.${kind}`;
const CERTIFICATES = 'bridge.certificate';
/** Group ids of a theorem card: its pillar, or its quantity then its (quantity, modality) pair. */
function theoremPath(r: Result): string[] {
  return THEOREM_SCHEME === 'quantity-modality' && r.modality ? [r.pillar!, `${r.pillar}.${r.modality}`, r.id] : [r.pillar!, r.id];
}

function commonPrefix(paths: string[][]): string[] {
  const out: string[] = [];
  for (let k = 0; paths.every((p) => k < p.length && p[k] === paths[0][k]); k++) out.push(paths[0][k]);
  return out;
}

/** The node id each blueprint entry is placed in, and the entries placed in each node. */
function placeEntries(): { placed: Map<string, Result[]>; unplaced: Result[] } {
  const placed = new Map<string, Result[]>();
  const unplaced: Result[] = [];
  allResults()
    .filter((r) => r.chapter)
    .forEach((r) => {
      const anchors = r.partOf?.length ? r.partOf : (r.usedBy ?? []);
      // `chapter:` (reached only by something the map does not draw, such as a spec claim): its chapter's part.
      const paths = anchors.map((a) => (a === 'chapter:' ? [partOf(r.chapter)] : anchorPath(a))).filter((p): p is string[] => p !== null);
      // Declared by the core as needing no card: its part's Foundations, not "No card yet".
      if (!paths.length && r.dismissed) paths.push([partOf(r.chapter)]);
      if (!paths.length) return void unplaced.push(r);
      const at = commonPrefix(paths);
      // Shared across parts: the part its chapter belongs to.
      const home = at.length ? at[at.length - 1] : partOf(r.chapter);
      if (!placed.has(home)) placed.set(home, []);
      placed.get(home)!.push(r);
    });
  return { placed, unplaced };
}

/* ───────────────────────────── Tiles ───────────────────────────── */

function leaf(r: Result): TreeDatum {
  // On the map a definition is coloured as a definition: green means a proof, not an elaborated statement.
  return {
    id: r.id,
    label: r.title,
    sublabel: r.specClaims?.length ? `${r.id} · in specs: ${r.specClaims.join(', ')}` : r.id,
    kind: 'leaf',
    status: r.kind === 'definition' ? 'definition' : displayStatus(r),
    cls: cls(r.kind),
    ref: { type: 'result', id: r.id },
  };
}

/** Definitions are many and small: a third of the area of a theorem or lemma. */
const entryLeaf = (r: Result): TreeDatum => (r.kind === 'definition' ? { ...leaf(r), weight: 1 / 3 } : leaf(r));
const proofs = (rs: Result[]) => rs.filter((r) => r.kind !== 'definition').length;
const byKindThenTitle = (a: Result, b: Result) => (a.kind === 'definition' ? 1 : 0) - (b.kind === 'definition' ? 1 : 0) || a.title.localeCompare(b.title);

/**
 * A card with blueprint entries placed in it becomes a group under the card's id (so selecting the
 * card frames all of it): the card's own tile first, then its entries.
 */
function withEntries(self: TreeDatum, entries: Result[] | undefined): TreeDatum {
  if (!entries?.length) return self;
  return {
    id: self.id,
    label: self.label,
    sublabel: self.sublabel,
    kind: 'group',
    count: self.count,
    ref: self.ref,
    children: [{ ...self, id: `${self.id}:self` }, ...entries.sort(byKindThenTitle).map(entryLeaf)],
  };
}

/** Entries shared by several cards of a group: the group's Foundations. */
function foundations(groupId: string, groupLabel: string, entries: Result[] | undefined, sublabel?: string): TreeDatum[] {
  if (!entries?.length) return [];
  return [
    {
      id: `${groupId}:foundations`,
      label: 'Foundations',
      sublabel: sublabel ?? `Used by several cards in ${groupLabel}`,
      count: proofs(entries),
      kind: 'group',
      children: entries.sort(byKindThenTitle).map(entryLeaf),
    },
  ];
}

const empty = (id: string, label: string): TreeDatum => ({ id: `${id}:empty`, label, kind: 'empty' });

/* ───────────────────────── Assumption space ───────────────────────── */

function assumptionTree(placed: Map<string, Result[]>, nocard: Result[]): TreeDatum {
  const cards = allResults().filter((r) => !r.chapter);
  const build = (id: string): TreeDatum => {
    const a = getAssumption(id)!;
    const children = a.children.map(build);
    /* A generated family (often dozens of Mathlib cases) gets half the area of one hand-written card. */
    const weight = a.generated && !children.length ? 0.5 / Math.max(1, getAssumption(a.parent!)?.children.length ?? 1) : undefined;
    const count = cards.filter((r) => r.assumptions.some((x) => isAncestorOrSelf(a.id, x))).length;
    const ref = { type: 'assumption' as const, id: a.id };
    if (!children.length) {
      const self: TreeDatum = { id: a.id, label: a.name, weight, cls: cls(a.generated ? 'generated' : a.instance ? 'instance' : 'assumption'), sublabel: a.mathlib?.join(' · '), count, kind: 'leaf', ref };
      return withEntries(self, placed.get(a.id));
    }
    return { id: a.id, label: a.name, sublabel: a.mathlib?.join(' · '), count, kind: 'group', ref, children: [...children, ...foundations(a.id, a.name, placed.get(a.id))] };
  };
  const axes = allAssumptions().filter((a) => a.parent === null);
  return {
    id: 'assumptions',
    label: 'Assumption space',
    sublabel: 'What we assume',
    kind: 'group',
    children: [...axes.map((a) => build(a.id)), ...partEnd('assumptions', placed, nocard)],
  };
}

/* ─────────────────────────── Theorem space ─────────────────────────── */

const cardTile = (r: Result, placed: Map<string, Result[]>) => withEntries(leaf(r), placed.get(r.id));

/**
 * The core's theorem space: 4 quantities × 3 modalities, each theorem in exactly one pair, every
 * pair shown even when empty (a gap). Before the core's cards carry modalities: six pillars.
 */
function theoremTree(placed: Map<string, Result[]>, nocard: Result[]): TreeDatum {
  const quantityNames = COVERAGE?.quantities ?? {};
  const quantities = THEOREM_SCHEME === 'quantity-modality' ? PILLARS.filter((p) => ['T1', 'T2', 'T3', 'T4'].includes(p.id)) : PILLARS;
  const children = quantities.map((p): TreeDatum => {
    const rs = resultsInPillar(p.id as Pillar).filter((r) => !r.bridge);
    const name = quantityNames[p.id] ?? p.name;
    const inner: TreeDatum[] =
      THEOREM_SCHEME === 'quantity-modality'
        ? MODALITIES.filter((m) => (COVERAGE?.modalities ?? ['upper', 'lower', 'universal']).includes(m.id)).map((m) => {
            const id = `${p.id}.${m.id}`;
            const ms = rs.filter((r) => r.modality === m.id);
            return {
              id,
              label: m.name,
              sublabel: m.meaning,
              count: ms.length,
              kind: 'group' as const,
              children: ms.length ? [...ms.map((r) => cardTile(r, placed)), ...foundations(id, `${p.id} ${m.name.toLowerCase()}`, placed.get(id))] : [empty(id, 'No theorem yet')],
            };
          })
        : rs.length
          ? rs.map((r) => cardTile(r, placed))
          : [empty(p.id, 'No theorem yet')];
    return {
      id: p.id,
      label: `${p.id} · ${name}`,
      sublabel: p.question,
      count: rs.length,
      kind: 'group',
      ref: { type: 'pillar', id: p.id },
      children: [...inner, ...foundations(p.id, `${p.id} ${name}`, placed.get(p.id))],
    };
  });
  return {
    id: 'theorems',
    label: 'Theorem space',
    sublabel: THEOREM_SCHEME === 'quantity-modality' ? `What we prove: 4 quantities × ${COVERAGE?.modalities.length ?? 3} modalities` : 'What we prove',
    kind: 'group',
    children: [...children, ...partEnd('theorems', placed, nocard)],
  };
}

/* ─────────────────────────────── Bridge ─────────────────────────────── */

/** The bridge: how a real task is located near a region, and what survives the move. By kind. */
function bridgeTree(placed: Map<string, Result[]>, nocard: Result[]): TreeDatum {
  const cards = bridgeCards();
  return {
    id: 'bridge',
    label: 'Bridge',
    sublabel: 'From a real task to a region',
    kind: 'group',
    children: [
      ...BRIDGE_KINDS.map((k): TreeDatum => {
        const id = bridgeKindId(k.id);
        const ks = cards.filter((r) => r.bridge!.kind === k.id);
        return {
          id,
          label: k.name,
          sublabel: k.meaning,
          count: ks.length,
          kind: 'group',
          children: ks.length ? [...ks.map((r) => cardTile(r, placed)), ...foundations(id, k.name, placed.get(id))] : [empty(id, 'No card yet')],
        };
      }),
      ...certificateGroup(placed),
      ...partEnd('bridge', placed, nocard),
    ],
  };
}

/** Certificates: guarantees about one saved network or pool, each obtained from a theorem card. */
function certificateGroup(placed: Map<string, Result[]>): TreeDatum[] {
  const cs = allResults().filter((r) => r.certificate);
  if (!cs.length) return [];
  return [
    {
      id: CERTIFICATES,
      label: 'Certificates',
      sublabel: 'A guarantee about one saved artifact, from a theorem',
      count: cs.length,
      kind: 'group',
      children: [...cs.map((r) => cardTile(r, placed)), ...foundations(CERTIFICATES, 'the certificates', placed.get(CERTIFICATES))],
    },
  ];
}

/* ──────────────────── A part's Foundations and its entries with no card ──────────────────── */

const PART_NAME: Record<Part, string> = { assumptions: 'the assumption space', theorems: 'the theorem space', bridge: 'the bridge' };

/**
 * What closes a part: its Foundations (entries shared by several of its cards, or by several parts
 * and written in its chapters), then its blueprint entries no card reaches yet, by chapter.
 */
function partEnd(part: Part, placed: Map<string, Result[]>, nocard: Result[]): TreeDatum[] {
  const mine = nocard.filter((r) => partOf(r.chapter) === part);
  const byChapter = new Map<string, Result[]>();
  mine.forEach((r) => {
    if (!byChapter.has(r.chapter!)) byChapter.set(r.chapter!, []);
    byChapter.get(r.chapter!)!.push(r);
  });
  const waiting: TreeDatum[] = mine.length
    ? [
        {
          id: `${part}:nocard`,
          label: 'No card yet',
          sublabel: 'In the Lean blueprint; no atlas card uses them yet',
          count: proofs(mine),
          kind: 'group',
          children: [...byChapter].map(([chapter, rs], i) => ({
            id: `${part}:nocard:${i}`,
            label: chapter,
            count: proofs(rs),
            kind: 'group' as const,
            // Half the area of a placed entry, so a part's cards, not what waits for one, set its look.
            children: rs.sort(byKindThenTitle).map((r) => {
              const d = entryLeaf(r);
              return { ...d, weight: (d.weight ?? 1) / 2 };
            }),
          })),
        },
      ]
    : [];
  return [...foundations(part, PART_NAME[part], placed.get(part), `Used by several cards in ${PART_NAME[part]}, or across parts`), ...waiting];
}

/* ─────────────────────────────── The map ─────────────────────────────── */

/** One tree holding the atlas's three parts. The map gives each a share of the canvas. */
export function mapTree(): TreeDatum {
  const { placed, unplaced } = placeEntries();
  return {
    id: 'map',
    label: 'Map',
    kind: 'root',
    children: [assumptionTree(placed, unplaced), theoremTree(placed, unplaced), bridgeTree(placed, unplaced)],
  };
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
