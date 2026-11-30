import type { DisplayStatus } from './registry';
import type { FinderData } from './mapdata';

/**
 * Theorem finder: which results hold in a setting described by a set of assumptions.
 *
 * A setting is a conjunction of assumption ids (at most one per line of the tree).
 * A result applies when every hypothesis it states is the same as, or weaker than,
 * something in the setting. Matching uses the assumption tree only: it does not know
 * that, say, cross-entropy is unbounded, so the hypotheses on each card are shown in full.
 *
 * Pure: everything runs on a FinderIndex built from FinderData (lib/mapdata.ts, served at
 * /api/map/finder), so the browser needs only the hand-written tree and the atlas cards.
 */

type FAssumption = FinderData['assumptions'][number];
export type FResult = FinderData['results'][number];

/** a ⊒ b: `a` is `b` or one of its ancestors (a weaker assumption whose region contains b's). */
export function isAncestorOrSelf(a: string, b: string): boolean {
  return b === a || b.startsWith(a + '.');
}

export class FinderIndex {
  readonly data: FinderData;
  private byId: Map<string, FAssumption>;
  readonly vocab: { id: string; name: string[]; extra: string[] }[];

  constructor(data: FinderData) {
    this.data = data;
    this.byId = new Map(data.assumptions.map((a) => [a.id, a]));
    this.vocab = data.assumptions.filter((a) => a.depth > 0).map((a) => ({ id: a.id, name: words(a.name), extra: words(a.key) }));
  }
  get axes() {
    return this.data.axes;
  }
  getAssumption(id: string) {
    return this.byId.get(id);
  }
  allAssumptions() {
    return this.data.assumptions;
  }
  allResults() {
    return this.data.results;
  }
  pillarName(id: string) {
    return this.data.pillars.find((p) => p.id === id)?.name ?? id;
  }
  relevance(id: string) {
    return this.data.relevance[id] ?? 0;
  }
  /** Ancestors from the axis root down to (and including) the node. */
  assumptionPath(id: string): FAssumption[] {
    const out: FAssumption[] = [];
    let cur = this.byId.get(id);
    while (cur) {
      out.unshift(cur);
      cur = cur.parent ? this.byId.get(cur.parent) : undefined;
    }
    return out;
  }
}

/** What a result needs beyond the setting, for one of its hypotheses. */
export type Gap =
  /** The setting has a weaker assumption on this line; the result needs the stronger `need`. */
  | { kind: 'narrow'; need: string; have: string }
  /** The setting chose something else on the same facet (e.g. deep vs two-layer MLP). */
  | { kind: 'differs'; need: string; have: string }
  /** The setting says nothing about this facet. */
  | { kind: 'add'; need: string };

export interface Match {
  result: FResult;
  status: DisplayStatus;
  /** Hypotheses the setting satisfies, with the setting assumption that implies each. */
  met: { need: string; by: string }[];
  gaps: Gap[];
}

/** `task.alg.group.finite` → `task.alg`: the axis facet an assumption belongs to. */
export function facetOf(id: string): string {
  return id.split('.').slice(0, 2).join('.');
}

/** Add an assumption to a setting, replacing anything weaker or stronger on the same line. */
export function addToSetting(setting: string[], id: string): string[] {
  return [...setting.filter((s) => !isAncestorOrSelf(s, id) && !isAncestorOrSelf(id, s)), id];
}

/** Name with enough context to read on its own: option names like "Complete" get their facet. */
export function assumptionLabel(ix: FinderIndex, id: string): string {
  const a = ix.getAssumption(id);
  if (!a) return id;
  if (a.depth !== 2) return a.name;
  return `${ix.getAssumption(a.parent!)!.name}: ${a.name}`;
}

/** Breadcrumb of an assumption without its axis root, e.g. "Morphism › Additive morphism". */
export function assumptionTrail(ix: FinderIndex, id: string): string {
  return ix
    .assumptionPath(id)
    .slice(1)
    .map((a) => a.name)
    .join(' › ');
}

export function matchResult(r: FResult, setting: string[]): Match {
  const met: Match['met'] = [];
  const gaps: Gap[] = [];
  r.assumptions.forEach((need) => {
    const by = setting.find((s) => isAncestorOrSelf(need, s));
    if (by) return void met.push({ need, by });
    const weaker = setting.find((s) => isAncestorOrSelf(s, need));
    if (weaker) return void gaps.push({ kind: 'narrow', need, have: weaker });
    const sibling = setting.find((s) => facetOf(s) === facetOf(need));
    if (sibling) return void gaps.push({ kind: 'differs', need, have: sibling });
    gaps.push({ kind: 'add', need });
  });
  return { result: r, status: r.status, met, gaps };
}

/** Established results first, then by how much of the setting they use. */
const STATUS_ORDER: DisplayStatus[] = ['verified', 'proved', 'in-progress', 'conjectured', 'unexplored', 'refuted', 'definition'];

/** Only atlas cards state a region; FinderData holds only those. */
export function findTheorems(ix: FinderIndex, setting: string[]): { applies: Match[]; nearby: Match[] } {
  if (!setting.length) return { applies: [], nearby: [] };
  const matches = ix
    .allResults()
    .filter((r) => r.kind !== 'definition')
    .map((r) => matchResult(r, setting));

  const applies = matches
    .filter((m) => m.gaps.length === 0)
    .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || b.met.length - a.met.length);

  /* Nearby: touches the setting (uses part of it, or refines it), ranked by how far off it is. */
  const differs = (m: Match) => m.gaps.filter((g) => g.kind === 'differs').length;
  const nearby = matches
    .filter((m) => m.gaps.length > 0 && (m.met.length > 0 || m.gaps.some((g) => g.kind !== 'add')))
    .sort(
      (a, b) =>
        differs(a) - differs(b) ||
        a.gaps.length - b.gaps.length ||
        b.met.length - a.met.length ||
        STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
    );

  return { applies, nearby };
}

/* ─────────────────────── Describing a setting in words ─────────────────────── */

const STOP = new Set(
  'a an the of for in on with and or to by via from into using use used trained train training learn learning learned model models data dataset task problem setting my our we is are be that which where when it its over under than then as at network networks net nets neural loss losses regime samples sample'.split(
    ' ',
  ),
);

function words(s: string): string[] {
  return s
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !STOP.has(w));
}

/** Two words match when they are equal, or one starts the other and the shorter has 4+ letters ("transformers" ~ "transformer"). */
function same(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return short.length >= 4 && long.startsWith(short);
}

/** Assumptions that match a phrase, best first. */
function rank(ix: FinderIndex, phrase: string[]): { id: string; score: number; cover: number }[] {
  return ix.vocab
    .map((v) => {
      const hit = phrase.filter((w) => v.name.some((n) => same(w, n)) || v.extra.some((n) => same(w, n)));
      const cover = v.name.length ? v.name.filter((n) => phrase.some((w) => same(w, n))).length / v.name.length : 0;
      return { id: v.id, score: hit.length, cover };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.cover - a.cover || b.id.split('.').length - a.id.split('.').length);
}

/**
 * Read a plain description ("modular addition, two-layer MLP with quadratic activation, trained by gradient descent")
 * and propose assumptions. Each clause (split on commas, "with", "and", "by"…) is matched greedily: take the
 * assumption that explains most of its words, drop those words, repeat. Other close matches are offered as alternatives.
 */
export function readDescription(ix: FinderIndex, text: string): { recognised: string[]; alternatives: string[] } {
  const clauses = text
    .split(/[,;\n]|\s(?:with|and|on|by|using|via|under|trained|from|in)\s/i)
    .map(words)
    .filter((c) => c.length);
  let recognised: string[] = [];
  const alternatives = new Set<string>();
  clauses.forEach((clause) => {
    let rest = clause;
    for (let round = 0; rest.length && round < 4; round++) {
      const ranked = rank(ix, rest);
      const best = ranked[0];
      /* The match must explain at least half of what is left, or the clause is too vague to commit to. */
      const take = best && best.score / rest.length >= 0.5 ? best : null;
      if (round === 0) ranked.slice(take ? 1 : 0, 4).forEach((x) => alternatives.add(x.id));
      if (!take) break;
      /* Keep the stronger assumption when the clause also names a weaker one on the same line ("gaussian init"). */
      if (!recognised.some((s) => isAncestorOrSelf(take.id, s))) recognised = addToSetting(recognised, take.id);
      const v = ix.vocab.find((x) => x.id === take.id)!;
      rest = rest.filter((w) => !v.name.some((n) => same(w, n)) && !v.extra.some((n) => same(w, n)));
    }
  });
  recognised.forEach((id) => alternatives.delete(id));
  return { recognised, alternatives: [...alternatives].filter((id) => !recognised.some((s) => isAncestorOrSelf(id, s))).slice(0, 10) };
}

/** Worked examples, to show what a setting looks like. Checked on the server (checkPresets). */
export const PRESETS: { label: string; text: string; setting: string[] }[] = [
  {
    label: 'Two-layer network, gradient descent',
    text: 'two-layer network, gradient descent, squared loss',
    setting: ['architecture.family.two-layer', 'algorithm.dynamics.gradient-descent', 'objective.form.squared'],
  },
  {
    label: 'Ridge regression on a fixed design',
    text: 'fixed design, additive noise, linear predictor, squared loss',
    setting: ['sampling.independent.fixed-design', 'task.noise.additive-noise', 'architecture.family.linear', 'objective.form.squared'],
  },
  {
    label: 'Countable class, zero-one loss',
    text: 'iid samples, zero-one loss, countable class',
    setting: ['sampling.independent.iid', 'objective.form.zero-one', 'architecture.capacity.countable-class'],
  },
];

/* Each example's words must read back as exactly its setting, so the examples also test the reader. */
export function checkPresets(ix: FinderIndex) {
  PRESETS.forEach((p) => {
    p.setting.forEach((id) => {
      if (!ix.getAssumption(id)) throw new Error(`Finder preset "${p.label}": unknown assumption "${id}"`);
    });
    const read = readDescription(ix, p.text).recognised;
    if (read.length !== p.setting.length || !p.setting.every((id) => read.includes(id)))
      throw new Error(`Finder preset "${p.label}" reads as [${read.join(', ')}], expected [${p.setting.join(', ')}]`);
  });
}
