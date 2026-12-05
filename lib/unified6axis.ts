import type { DisplayStatus } from './registry';

/**
 * Shared types & pure mathematical evaluators for OpenTheory's Unified 6+1 Systematic Atlas:
 *   - Transitive deductive closure over Lean-proved Mathlib/Axis `implies` edges
 *   - Compositional Models.Grammar Architecture evaluator (deriving Architecture primitives
 *     strictly from Lean-proved atom properties and combinator preservation laws)
 *   - Multi-axis Combination & "What changed" Delta evaluator
 *
 * Pure module (zero Node-only imports): shared safely between server routes and client UI.
 */

export interface ImplicationEdge {
  from: string;
  to: string;
  lean?: string;
  file?: string;
  line?: number;
}

export interface BracketSummary {
  status: string;
  sealed_rate?: string | null;
  upper_count: number;
  lower_count: number;
  upper?: string | null;
  lower?: string | null;
  certified_by_lean: boolean;
}

export interface CardCertificate {
  sequent_id: string;
  lean_decl: string;
  status: string;
  certified_by_lean: boolean;
  nonvacuity_kernel_certified: boolean;
  proved_subset_minimal: boolean;
  axioms: string[];
  bracket?: BracketSummary;
}

export interface Lean6AxisTheorem {
  id: string;
  leanDecl: string | null;
  file?: string;
  line?: number;
  status: string;
  certified: boolean;
  nonvacKernel: boolean;
  minimal: boolean;
  axioms: string[];
  observableId: string;
  observableLabel: string;
  modality: string;
  assumptions: string[];
  axes: string[];
  sideConditions: string[];
  conclusion: string;
  bracket?: BracketSummary;
}

export interface OpenFrontierItem {
  id: string;
  source: 'lean-open-frontier' | 'atlas-open-card';
  title: string;
  leanDecl: string | null;
  file?: string;
  line?: number;
  observableId: string;
  observableLabel: string;
  modality: string;
  assumptions: string[];
}

export interface GrammarAtom {
  id: string;
  label: string;
  category: string;
  lean_op: string;
  lean_expr: string;
  depth: number;
  properties: {
    piecewise_affine: boolean;
    positively_homogeneous: boolean;
    continuous: boolean;
    bias_free: boolean;
    smooth_activation: boolean;
    uses_attention: boolean;
    causal_attention: boolean;
    recurrent: boolean;
    input_lipschitz: boolean;
    activations: string[];
  };
  lean_proofs: string[];
  leanUrls?: Record<string, { file: string; line: number }>;
}

export interface GrammarCombinator {
  id: 'seq' | 'residual' | 'stack' | 'par' | 'scan' | 'tie';
  label: string;
  lean_decl: string;
  description: string;
  preserves: string[];
  introduces?: string[];
  lean_proofs: string[];
  leanUrls?: Record<string, { file: string; line: number }>;
}

export interface GrammarPropertyRule {
  property: string;
  primitive: string;
  shortId: string;
  leanProof: string;
  file?: string;
  line?: number;
  reason: string;
}

export interface GrammarCatalog {
  atoms: GrammarAtom[];
  combinators: GrammarCombinator[];
  propertyToPrimitive: GrammarPropertyRule[];
}

export interface BridgeTransferItem {
  id: string;
  metric: string;
  scope: string;
  targetClass: string;
  penalty: string;
  leanDecl: string | null;
  file?: string;
  line?: number;
  certified: boolean;
}

export interface Unified6AxisFile {
  schema: 'opentheory.unified6axis/v1';
  source: string;
  commit: string;
  committedAt: string;
  summary: {
    primitives: number;
    generated_primitives: number;
    total_primitives: number;
    implies_edges: number;
    specializes_edges: number;
    curated_theorems: number;
    lean_6axis_theorems: number;
    lean_6axis_nonvacuous: number;
    lean_6axis_minimal: number;
    open_frontiers: number;
    brackets_total: number;
    brackets_sealed: number;
    brackets_open_gap: number;
    bridge_cards: number;
    bridge_transfers: number;
    spec_claims: number;
    bridge_regions: number;
    bridge_open: number;
  };
  implications: ImplicationEdge[];
  specializations: { from: string; to: string }[];
  primitiveTypeclasses: Record<string, string[]>;
  grammar: GrammarCatalog | null;
  leanTheorems: Lean6AxisTheorem[];
  cardCertificates: Record<string, CardCertificate>;
  openFrontiers: OpenFrontierItem[];
  bridgeTransfers: BridgeTransferItem[];
}

/* ─────────────────────────── Explorer Payload (served to browser) ─────────────────────────── */

export interface ExplorerPrimitive {
  id: string;
  name: string;
  axis: string;
  generated?: boolean;
  typeclasses?: string[];
  bridge?: {
    samples?: string;
    queries?: string;
  };
}

export interface ExplorerTheorem {
  id: string;
  /** Node id on the map treemap (for lighting / flying). */
  nodeId: string;
  title: string;
  source: 'card' | 'lean-6axis' | 'open-frontier' | 'bridge-card';
  observableId: string;
  observableLabel: string;
  modality: string;
  status: DisplayStatus;
  assumptions: string[];
  leanDecl?: string | null;
  leanUrl?: string;
  nonvacKernel?: boolean;
  minimal?: boolean;
  axioms?: string[];
  sideConditions?: string[];
  bracket?: BracketSummary;
}

export interface ExplorerPayload {
  source: string;
  commit: string | null;
  summary: Unified6AxisFile['summary'] | null;
  primitives: ExplorerPrimitive[];
  /** from -> [to, ...] (Lean-proved implications, excluding trivial self-edges). */
  impliesOut: Record<string, string[]>;
  theorems: ExplorerTheorem[];
  quantities: { id: string; name: string }[];
  modalities: string[];
  grammar: GrammarCatalog | null;
}

/* ─────────────────────────── Deductive Closure ─────────────────────────── */

/**
 * Exact transitive deductive closure of a set of pinned primitives under:
 *   1. Tree ancestry (e.g. `task.morphism.ring-hom` implies `task.morphism`, `task`),
 *   2. All Lean-proved `implies` edges (`RingHom ⇒ AddMonoidHom`, `GradientDescent ⇒ Deterministic`, …).
 */
export function expandClosure(
  pinned: readonly string[],
  impliesOut: Record<string, string[]>,
): { closure: Set<string>; implied: string[] } {
  const closure = new Set<string>();
  const pinnedSet = new Set(pinned);
  const queue: string[] = [];

  const enqueue = (id: string) => {
    if (!closure.has(id)) {
      closure.add(id);
      queue.push(id);
    }
  };

  for (const id of pinned) enqueue(id);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    // Follow Lean-proved implication edges
    const outs = impliesOut[cur];
    if (outs) {
      for (const nxt of outs) enqueue(nxt);
    }
    // Also include enclosing hierarchy path segments when a primitive sits inside a parent primitive
    const cut = cur.lastIndexOf('.');
    if (cut > 0) {
      const parent = cur.slice(0, cut);
      if (parent.includes('.')) enqueue(parent);
    }
  }

  const implied = [...closure].filter((id) => !pinnedSet.has(id)).sort();
  return { closure, implied };
}

/* ─────────────────────────── Custom Architecture Composer ─────────────────────────── */

export type ArchBlock =
  | { uid: string; kind: 'atom'; atomId: string }
  | { uid: string; kind: 'residual'; body: ArchBlock[] }
  | { uid: string; kind: 'stack'; times: number; body: ArchBlock[] }
  | { uid: string; kind: 'par'; left: ArchBlock[]; right: ArchBlock[] }
  | { uid: string; kind: 'scan'; steps: number; body: ArchBlock[] }
  | { uid: string; kind: 'tie'; body: ArchBlock[] };

export interface DerivedPrimitiveBadge {
  primitive: string;
  shortId: string;
  property: string;
  leanProof: string;
  leanUrl?: string;
  reason: string;
}

export interface EvaluatedArchitecture {
  empty: boolean;
  leanExpr: string;
  summary: string;
  depth: number;
  atomCount: number;
  activations: string[];
  flags: Record<string, boolean>;
  derivedPrimitives: DerivedPrimitiveBadge[];
}

interface RawFlags {
  piecewise_affine: boolean;
  positively_homogeneous: boolean;
  continuous: boolean;
  bias_free: boolean;
  smooth_activation: boolean;
  has_residual: boolean;
  uses_attention: boolean;
  causal_attention: boolean;
  recurrent: boolean;
  weight_tied: boolean;
  uses_activation: boolean;
  input_lipschitz: boolean;
  depth: number;
  atomCount: number;
  activations: Set<string>;
}

function emptyFlags(): RawFlags {
  return {
    piecewise_affine: true,
    positively_homogeneous: true,
    continuous: true,
    bias_free: true,
    smooth_activation: true,
    has_residual: false,
    uses_attention: false,
    causal_attention: false,
    recurrent: false,
    weight_tied: false,
    uses_activation: false,
    input_lipschitz: true,
    depth: 0,
    atomCount: 0,
    activations: new Set(),
  };
}

function mergeSeq(a: RawFlags, b: RawFlags): RawFlags {
  return {
    piecewise_affine: a.piecewise_affine && b.piecewise_affine,
    positively_homogeneous: a.positively_homogeneous && b.positively_homogeneous,
    continuous: a.continuous && b.continuous,
    bias_free: a.bias_free && b.bias_free,
    smooth_activation: a.smooth_activation && b.smooth_activation,
    has_residual: a.has_residual || b.has_residual,
    uses_attention: a.uses_attention || b.uses_attention,
    causal_attention: a.causal_attention || b.causal_attention,
    recurrent: a.recurrent || b.recurrent,
    weight_tied: a.weight_tied || b.weight_tied,
    uses_activation: a.uses_activation || b.uses_activation,
    input_lipschitz: a.input_lipschitz && b.input_lipschitz,
    depth: a.depth + b.depth,
    atomCount: a.atomCount + b.atomCount,
    activations: new Set([...a.activations, ...b.activations]),
  };
}

function mergePar(a: RawFlags, b: RawFlags): RawFlags {
  return {
    ...mergeSeq(a, b),
    depth: Math.max(a.depth, b.depth),
  };
}

function renderSeq(blocks: ArchBlock[], atomById: Map<string, GrammarAtom>): { expr: string; flags: RawFlags } {
  if (!blocks.length) return { expr: 'Arch.id', flags: emptyFlags() };
  let acc = renderBlock(blocks[0], atomById);
  for (let i = 1; i < blocks.length; i++) {
    const next = renderBlock(blocks[i], atomById);
    acc = {
      expr: `Arch.seq (${acc.expr}) (${next.expr})`,
      flags: mergeSeq(acc.flags, next.flags),
    };
  }
  return acc;
}

function renderBlock(b: ArchBlock, atomById: Map<string, GrammarAtom>): { expr: string; flags: RawFlags } {
  if (b.kind === 'atom') {
    const a = atomById.get(b.atomId);
    if (!a) return { expr: 'Arch.id', flags: emptyFlags() };
    const p = a.properties;
    return {
      expr: a.lean_expr,
      flags: {
        piecewise_affine: p.piecewise_affine,
        positively_homogeneous: p.positively_homogeneous,
        continuous: p.continuous,
        bias_free: p.bias_free,
        smooth_activation: p.smooth_activation,
        has_residual: false,
        uses_attention: p.uses_attention,
        causal_attention: p.causal_attention,
        recurrent: p.recurrent,
        weight_tied: false,
        uses_activation: p.activations.length > 0,
        input_lipschitz: p.input_lipschitz,
        depth: a.depth,
        atomCount: 1,
        activations: new Set(p.activations),
      },
    };
  }
  if (b.kind === 'residual') {
    const inner = renderSeq(b.body, atomById);
    return {
      expr: `Arch.residual (${inner.expr})`,
      flags: { ...inner.flags, has_residual: true },
    };
  }
  if (b.kind === 'stack') {
    const k = Math.max(1, Math.floor(b.times));
    const inner = renderSeq(b.body, atomById);
    return {
      expr: `Arch.stack ${k} (${inner.expr})`,
      flags: { ...inner.flags, depth: inner.flags.depth * k, atomCount: inner.flags.atomCount * k },
    };
  }
  if (b.kind === 'par') {
    const l = renderSeq(b.left, atomById);
    const r = renderSeq(b.right, atomById);
    return {
      expr: `Arch.par (${l.expr}) (${r.expr})`,
      flags: mergePar(l.flags, r.flags),
    };
  }
  if (b.kind === 'scan') {
    const T = Math.max(1, Math.floor(b.steps));
    const inner = renderSeq(b.body, atomById);
    return {
      expr: `Arch.scan ${T} (${inner.expr})`,
      flags: {
        ...inner.flags,
        recurrent: true,
        piecewise_affine: false,
        positively_homogeneous: false,
      },
    };
  }
  const inner = renderSeq(b.body, atomById);
  return {
    expr: `Arch.tie (${inner.expr})`,
    flags: { ...inner.flags, weight_tied: true },
  };
}

/**
 * Evaluate a user-composed Models.Grammar architecture strictly via Lean-proved preservation laws.
 */
export function evaluateArchitecture(
  blocks: ArchBlock[],
  grammar: GrammarCatalog,
  sourceRepo: string,
  commit: string | null,
): EvaluatedArchitecture {
  const atomById = new Map(grammar.atoms.map((a) => [a.id, a]));
  if (!blocks.length) {
    return {
      empty: true,
      leanExpr: '',
      summary: 'Empty architecture',
      depth: 0,
      atomCount: 0,
      activations: [],
      flags: {},
      derivedPrimitives: [],
    };
  }
  const { expr, flags } = renderSeq(blocks, atomById);
  const boolMap: Record<string, boolean> = {
    architecture_is: true,
    piecewise_affine: flags.piecewise_affine,
    positively_homogeneous: flags.positively_homogeneous,
    bias_free: flags.bias_free,
    has_residual: flags.has_residual,
    uses_attention: flags.uses_attention,
    causal_attention: flags.causal_attention,
    recurrent: flags.recurrent,
    weight_tied: flags.weight_tied,
    uses_activation: flags.uses_activation,
    smooth_activation: flags.uses_activation && flags.smooth_activation,
    input_lipschitz: flags.input_lipschitz,
    depth_bounded: flags.depth > 0,
    width_bounded: flags.atomCount > 0,
  };
  const derivedPrimitives: DerivedPrimitiveBadge[] = [];
  for (const rule of grammar.propertyToPrimitive) {
    if (boolMap[rule.property]) {
      derivedPrimitives.push({
        primitive: rule.primitive,
        shortId: rule.shortId,
        property: rule.property,
        leanProof: rule.leanProof,
        leanUrl: rule.file && sourceRepo && commit ? `${sourceRepo}/blob/${commit}/${rule.file}${rule.line ? `#L${rule.line}` : ''}` : undefined,
        reason: rule.reason,
      });
    }
  }
  const acts = [...flags.activations].sort();
  const tags = [
    flags.depth ? `depth ${flags.depth}` : null,
    flags.has_residual ? 'residual' : null,
    flags.causal_attention ? 'causal-attn' : flags.uses_attention ? 'attention' : null,
    flags.recurrent ? 'recurrent' : null,
    flags.weight_tied ? 'tied' : null,
    acts.length ? acts.join('+') : null,
    flags.piecewise_affine ? 'piecewise-affine' : null,
  ].filter(Boolean);
  return {
    empty: false,
    leanExpr: expr,
    summary: tags.length ? `Custom Arch (${tags.join(', ')})` : `Custom Arch (${flags.atomCount} ops)`,
    depth: flags.depth,
    atomCount: flags.atomCount,
    activations: acts,
    flags: boolMap,
    derivedPrimitives,
  };
}

/* ─────────────────────────── Combination & Delta Evaluator ─────────────────────────── */

export interface CombinationEvaluation {
  pinned: string[];
  closure: Set<string>;
  implied: string[];
  applicable: ExplorerTheorem[];
  provedUpper: ExplorerTheorem[];
  lowerBounds: ExplorerTheorem[];
  openTheorems: ExplorerTheorem[];
  bridgeApplicable: ExplorerTheorem[];
  /** Theorems missing exactly 1 extra assumption to become applicable. */
  oneAway: { theorem: ExplorerTheorem; missing: string }[];
  /** Uncovered (quantity × modality) cells for this combination. */
  openGaps: { observableId: string; observableLabel: string; modality: string }[];
  /** World-axis Bridge status for every world primitive in `pinned`. */
  worldBridge: { id: string; name: string; axis: string; samples: string; queries: string }[];
  delta: {
    added: string[];
    removed: string[];
    newlyImplied: string[];
    newlyUnlocked: ExplorerTheorem[];
    droppedLowerBounds: ExplorerTheorem[];
  } | null;
}

export function evaluateCombination(
  pinned: readonly string[],
  data: ExplorerPayload,
  prevPinned?: readonly string[] | null,
): CombinationEvaluation {
  const { closure, implied } = expandClosure(pinned, data.impliesOut);
  const primById = new Map(data.primitives.map((p) => [p.id, p]));

  const applicable: ExplorerTheorem[] = [];
  const oneAway: { theorem: ExplorerTheorem; missing: string }[] = [];

  for (const thm of data.theorems) {
    if (!thm.assumptions.length) {
      // Universal/unconditional results apply everywhere (keep open frontiers with empty assumptions separately)
      if (thm.source === 'open-frontier') continue;
      applicable.push(thm);
      continue;
    }
    const missing = thm.assumptions.filter((a) => !closure.has(a));
    if (missing.length === 0) {
      applicable.push(thm);
    } else if (missing.length === 1 && thm.source !== 'open-frontier') {
      oneAway.push({ theorem: thm, missing: missing[0] });
    }
  }

  const provedUpper = applicable.filter((t) => t.source !== 'bridge-card' && t.modality !== 'lower' && t.status !== 'conjectured' && t.status !== 'unexplored');
  const lowerBounds = applicable.filter((t) => t.modality === 'lower' && t.status !== 'conjectured');
  const openTheorems = applicable.filter((t) => t.status === 'conjectured' || t.status === 'unexplored' || t.source === 'open-frontier');
  const bridgeApplicable = applicable.filter((t) => t.source === 'bridge-card' || t.observableId === 'bridge');

  // Uncovered (quantity × modality) cells across T1-T4
  const coveredCells = new Set(
    applicable
      .filter((t) => t.status === 'verified' || t.status === 'proved')
      .map((t) => `${t.observableId}.${t.modality}`),
  );
  const openGaps: { observableId: string; observableLabel: string; modality: string }[] = [];
  for (const q of data.quantities) {
    for (const mo of data.modalities) {
      if (!coveredCells.has(`${q.id}.${mo}`)) {
        openGaps.push({ observableId: q.id, observableLabel: `${q.id} · ${q.name}`, modality: mo });
      }
    }
  }

  // World-axis Bridge status for pinned task/population/sampling primitives
  const worldBridge = pinned
    .map((id) => primById.get(id))
    .filter((p): p is ExplorerPrimitive => Boolean(p && (p.axis === 'task' || p.axis === 'population' || p.axis === 'sampling')))
    .map((p) => ({
      id: p.id,
      name: p.name,
      axis: p.axis,
      samples: p.bridge?.samples ?? 'open',
      queries: p.bridge?.queries ?? 'open',
    }));

  // Compute exact delta when the user just added/removed a Mathlib assumption
  let delta: CombinationEvaluation['delta'] = null;
  if (prevPinned && (prevPinned.length !== pinned.length || prevPinned.some((x, i) => x !== pinned[i]))) {
    const prevSet = new Set(prevPinned);
    const curSet = new Set(pinned);
    const added = pinned.filter((x) => !prevSet.has(x));
    const removed = prevPinned.filter((x) => !curSet.has(x));
    const prevClosure = expandClosure(prevPinned, data.impliesOut).closure;
    const newlyImplied = [...closure].filter((id) => !prevClosure.has(id) && !curSet.has(id)).sort();
    const prevAppIds = new Set(
      data.theorems
        .filter((t) => t.assumptions.length > 0 && t.assumptions.every((a) => prevClosure.has(a)))
        .map((t) => t.id),
    );
    const newlyUnlocked = applicable.filter((t) => t.assumptions.length > 0 && !prevAppIds.has(t.id));
    // Lower bounds proved on a strictly weaker region whose assumption set was satisfied before,
    // flagged when an extra assumption was added (a lower bound on R does not automatically transfer to R ∩ A!).
    const droppedLowerBounds =
      added.length > 0
        ? data.theorems.filter(
            (t) =>
              t.modality === 'lower' &&
              t.assumptions.length > 0 &&
              t.assumptions.every((a) => prevClosure.has(a)) &&
              !added.every((a) => t.assumptions.includes(a)),
          )
        : [];
    delta = { added, removed, newlyImplied, newlyUnlocked, droppedLowerBounds };
  }

  return {
    pinned: [...pinned],
    closure,
    implied,
    applicable,
    provedUpper,
    lowerBounds,
    openTheorems,
    bridgeApplicable,
    oneAway: oneAway.slice(0, 20),
    openGaps,
    worldBridge,
    delta,
  };
}
