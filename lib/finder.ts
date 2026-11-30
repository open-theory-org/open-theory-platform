import { allResults, assumptionPath, displayStatus, getAssumption, isAncestorOrSelf, type DisplayStatus } from './registry';
import type { Result } from './schema';

/**
 * Theorem finder: which results hold in a setting described by a set of assumptions.
 *
 * A setting is a conjunction of assumption ids (at most one per line of the tree).
 * A result applies when every hypothesis it states is the same as, or weaker than,
 * something in the setting. Matching uses the assumption tree only: it does not know
 * that, say, cross-entropy is unbounded, so the hypotheses on each card are shown in full.
 */

/** What a result needs beyond the setting, for one of its hypotheses. */
export type Gap =
  /** The setting has a weaker assumption on this line; the result needs the stronger `need`. */
  | { kind: 'narrow'; need: string; have: string }
  /** The setting chose something else on the same facet (e.g. deep vs two-layer MLP). */
  | { kind: 'differs'; need: string; have: string }
  /** The setting says nothing about this facet. */
  | { kind: 'add'; need: string };

export interface Match {
  result: Result;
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
export function assumptionLabel(id: string): string {
  const a = getAssumption(id);
  if (!a) return id;
  if (a.depth !== 2) return a.name;
  return `${getAssumption(a.parent!)!.name}: ${a.name}`;
}

/** Breadcrumb of an assumption without its axis root, e.g. "Algebraic › Groups › Finite groups". */
export function assumptionTrail(id: string): string {
  return assumptionPath(id)
    .slice(1)
    .map((a) => a.name)
    .join(' › ');
}

export function matchResult(r: Result, setting: string[]): Match {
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
  return { result: r, status: displayStatus(r), met, gaps };
}

/** Established results first, then by how much of the setting they use. */
const STATUS_ORDER: DisplayStatus[] = ['verified', 'proved', 'in-progress', 'conjectured', 'unexplored', 'refuted', 'definition'];

export function findTheorems(setting: string[]): { applies: Match[]; nearby: Match[] } {
  if (!setting.length) return { applies: [], nearby: [] };
  const matches = allResults()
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

/** Worked examples drawn from the registry, to show what a setting looks like. */
export const PRESETS: { label: string; setting: string[] }[] = [
  {
    label: 'Grokking modular addition',
    setting: [
      'task.alg.group.finite.abelian.cyclic.prime.modadd97',
      'sampling.coverage.partial',
      'architecture.family.mlp.shallow',
      'architecture.activation.quadratic',
      'algorithm.optimizer.gd',
      'objective.prediction.crossentropy',
    ],
  },
  {
    label: 'Infinite-width deep networks',
    setting: ['architecture.family.mlp.deep', 'architecture.param.ntk', 'architecture.scale.infinite', 'algorithm.optimizer.flow', 'algorithm.init.gaussian'],
  },
  {
    label: 'Linear classifier, separable data',
    setting: ['task.geometric.separable', 'sampling.dependence.iid', 'architecture.family.linear', 'algorithm.optimizer.gd', 'objective.prediction.logistic'],
  },
];

PRESETS.forEach((p) =>
  p.setting.forEach((id) => {
    if (!getAssumption(id)) throw new Error(`Finder preset "${p.label}": unknown assumption "${id}"`);
  }),
);
