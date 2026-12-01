import { ASSUMPTION_SPACE } from '@/content/assumptions';
import { CHAPTER_PARTS, COVERAGE, RESULTS, THEOREM_SCHEME } from '@/content/results';
import { STAGES } from '@/content/stages';
import { PROGRAMME_PROBLEMS } from '@/content/open-problems';
import { BRIDGE_KINDS, MODALITIES, PILLARS } from '@/content/pillars';
import formalJson from '@/content/formal/status.json';
import type {
  Assumption,
  AssumptionInput,
  Axis,
  FormalStatus,
  FormalStatusFile,
  Pillar,
  Result,
  Stage,
} from './schema';

/* ───────────────────────────── Assumption space ───────────────────────────── */

const assumptions = new Map<string, Assumption>();

function flatten(input: AssumptionInput, parent: Assumption | null, axis: Axis) {
  const id = parent ? `${parent.id}.${input.key}` : input.key;
  if (assumptions.has(id)) throw new Error(`Duplicate assumption id: ${id}`);
  const node: Assumption = {
    id,
    key: input.key,
    name: input.name,
    axis,
    parent: parent?.id ?? null,
    depth: parent ? parent.depth + 1 : 0,
    summary: input.summary,
    mathlib: input.mathlib,
    instance: input.instance,
    lean: input.lean,
    status: input.status,
    generated: input.generated,
    children: [],
  };
  assumptions.set(id, node);
  parent?.children.push(id);
  input.children?.forEach((c) => flatten(c, node, axis));
}
ASSUMPTION_SPACE.forEach((a) => flatten(a, null, a.key as Axis));

export const AXIS_IDS = ASSUMPTION_SPACE.map((a) => a.key as Axis);

export function getAssumption(id: string): Assumption | undefined {
  return assumptions.get(id);
}
export function allAssumptions(): Assumption[] {
  return [...assumptions.values()];
}

/** Ancestors from the axis root down to (and including) the node. */
export function assumptionPath(id: string): Assumption[] {
  const out: Assumption[] = [];
  let cur = assumptions.get(id);
  while (cur) {
    out.unshift(cur);
    cur = cur.parent ? assumptions.get(cur.parent) : undefined;
  }
  return out;
}

/** a ⊒ b: `a` is `b` or one of its ancestors (a weaker assumption whose region contains b's). */
export function isAncestorOrSelf(a: string, b: string): boolean {
  return b === a || b.startsWith(a + '.');
}

/* ─────────────────────────────── Results ─────────────────────────────── */

const results = new Map<string, Result>();
RESULTS.forEach((r) => {
  if (results.has(r.id)) throw new Error(`Duplicate result id: ${r.id}`);
  results.set(r.id, r);
});

const STAGE_IDS = new Set(STAGES.map((s) => s.id));

function validate() {
  const errors: string[] = [];
  for (const r of results.values()) {
    r.assumptions.forEach((a) => !assumptions.has(a) && errors.push(`${r.id}: unknown assumption "${a}"`));
    [...(r.dependsOn ?? []), ...(r.generalizes ?? []), ...(r.contradicts ?? [])].forEach(
      (d) => !results.has(d) && errors.push(`${r.id}: unknown result "${d}"`),
    );
    if (r.kind !== 'definition' && !r.pillar && !r.bridge && !r.certificate && !r.chapter)
      errors.push(`${r.id}: a result needs a pillar (theorem card), bridge fields (bridge card), certificate fields or a chapter (blueprint entry)`);
    if (r.certificate?.theorem && !results.has(r.certificate.theorem)) errors.push(`${r.id}: certificate of unknown theorem "${r.certificate.theorem}"`);
    if (
      r.status === 'proved' &&
      r.kind !== 'definition' &&
      !r.literature?.some((c) => c.role === 'proof') &&
      formalStatus(r.id) !== 'verified'
    )
      errors.push(`${r.id}: status "proved" requires a kernel-verified proof or a literature entry with role "proof"`);
  }
  STAGES.forEach((s) => s.region && !assumptions.has(s.region) && errors.push(`stage ${s.id}: unknown region "${s.region}"`));
  PROGRAMME_PROBLEMS.forEach((p) =>
    p.regions?.forEach((a) => !assumptions.has(a) && errors.push(`${p.id}: unknown region "${a}"`)),
  );
  if (STAGE_IDS.size !== STAGES.length) errors.push('duplicate stage ids');
  if (errors.length) throw new Error('OpenTheory registry is invalid:\n  ' + errors.join('\n  '));
}

export function getResult(id: string): Result | undefined {
  return results.get(id);
}
export function allResults(): Result[] {
  return [...results.values()];
}
export function resultsInPillar(p: Pillar): Result[] {
  return allResults().filter((r) => r.pillar === p);
}
/** The bridge cards (core atlas/bridge). */
export function bridgeCards(): Result[] {
  return allResults().filter((r) => r.bridge);
}

/* ───────────────────────────── Formal overlay ───────────────────────────── */

export const FORMAL = formalJson as FormalStatusFile;
export const FORMAL_LINKED = FORMAL.source !== null;

export function formalStatus(id: string): FormalStatus {
  return FORMAL.declarations[id]?.status ?? 'none';
}
export function formalDeclaration(id: string) {
  return FORMAL.declarations[id];
}

/* Validate once the formal overlay is loaded: a kernel-verified proof counts as proof. */
validate();

/* ───────────────────────────── Derived views ───────────────────────────── */

/** The single colour-carrying status. Verified = proved on paper AND kernel-checked. */
export type DisplayStatus = 'definition' | 'unexplored' | 'conjectured' | 'in-progress' | 'proved' | 'verified' | 'refuted';

export function displayStatus(r: Result): DisplayStatus {
  if (r.kind === 'definition') return formalStatus(r.id) === 'verified' ? 'verified' : 'definition';
  if (r.status === 'proved' && formalStatus(r.id) === 'verified') return 'verified';
  return r.status;
}

/** Order used to summarise several results by their most advanced status. */
export const STATUS_RANK: DisplayStatus[] = ['unexplored', 'conjectured', 'in-progress', 'proved', 'verified'];

export function bestStatus(rs: Result[]): DisplayStatus | null {
  let best = -1;
  rs.forEach((r) => {
    best = Math.max(best, STATUS_RANK.indexOf(displayStatus(r)));
  });
  return best < 0 ? null : STATUS_RANK[best];
}

/** The most specific task-axis assumption of a result, if any. */
export function taskAssumption(r: Result): string | null {
  const ts = r.assumptions.filter((a) => a.startsWith('task.'));
  if (!ts.length) return null;
  return ts.sort((a, b) => b.split('.').length - a.split('.').length)[0];
}

/** Assign a result to the most specific stage whose region contains its task assumption. */
export function stageOf(r: Result): Stage | null {
  // Stages place atlas cards; proof-library entries record no region, so no stage.
  if (!r.pillar) return null;
  const t = taskAssumption(r) ?? 'task';
  const candidates = STAGES.filter((s) => s.region && isAncestorOrSelf(s.region, t));
  candidates.sort((a, b) => b.region!.split('.').length - a.region!.split('.').length);
  return candidates[0] ?? null;
}

export function dependents(id: string): Result[] {
  return allResults().filter((r) => r.dependsOn?.includes(id));
}
export function generalizedBy(id: string): Result[] {
  return allResults().filter((r) => r.generalizes?.includes(id));
}

/**
 * Unproved prerequisites, transitively: what blocks a result.
 * A generalization is blocked by the special case it extends, so `generalizes` counts too.
 */
export function blockers(id: string): Result[] {
  const seen = new Set<string>();
  const out: Result[] = [];
  const visit = (rid: string) => {
    const r = getResult(rid);
    [...(r?.dependsOn ?? []), ...(r?.generalizes ?? [])].forEach((d) => {
      if (seen.has(d)) return;
      seen.add(d);
      const dr = getResult(d)!;
      if (dr.kind !== 'definition' && dr.status !== 'proved') out.push(dr);
      visit(d);
    });
  };
  visit(id);
  return out;
}

/** Generalization path of a result: its task region, widening outward to the axis root. */
export function generalizationPath(r: Result): Assumption[] {
  const t = taskAssumption(r);
  return t ? assumptionPath(t).slice(1).reverse() : [];
}

/**
 * Results related to an assumption, split by direction:
 * - covering: the result assumes a weaker (ancestor-or-equal) assumption on the same axis, so it applies here
 * - specializing: the result assumes something strictly stronger inside this region
 */
export function resultsForAssumption(aid: string): { covering: Result[]; specializing: Result[] } {
  const covering: Result[] = [];
  const specializing: Result[] = [];
  allResults().forEach((r) => {
    if (r.assumptions.some((a) => isAncestorOrSelf(a, aid))) covering.push(r);
    else if (r.assumptions.some((a) => isAncestorOrSelf(aid, a))) specializing.push(r);
  });
  return { covering, specializing };
}

export function pillarMeta(p: Pillar) {
  return PILLARS.find((x) => x.id === p)!;
}

/** Where a result sits in the atlas, in words: its theorem family, bridge kind or blueprint chapter. */
export function familyLabel(r: Result): string {
  if (r.bridge) return `Bridge · ${BRIDGE_KINDS.find((k) => k.id === r.bridge!.kind)?.name ?? r.bridge.kind}`;
  if (r.certificate) return 'Bridge · Certificate';
  if (r.pillar) {
    const name = COVERAGE?.quantities[r.pillar] ?? pillarMeta(r.pillar).name;
    const modality = r.modality ? MODALITIES.find((m) => m.id === r.modality)?.name : undefined;
    return [`${r.pillar} · ${name}`, modality].filter(Boolean).join(' · ');
  }
  return r.chapter ? `Blueprint · ${r.chapter}` : 'Foundations';
}

export { STAGES, PILLARS, MODALITIES, BRIDGE_KINDS, PROGRAMME_PROBLEMS, THEOREM_SCHEME, COVERAGE, CHAPTER_PARTS };

export const FORMAL_LABEL: Record<FormalStatus, string> = {
  none: 'Not formalized',
  statement: 'Statement only',
  sorry: 'Contains sorry',
  verified: 'Kernel-verified',
};
