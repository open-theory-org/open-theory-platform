/**
 * OpenTheory knowledge-graph schema.
 *
 * The assumption space and the results come from the core repo's atlas (content/atlas.json,
 * written by `npm run sync:atlas`); stages and programme questions are written here.
 *
 * One graph, many views. The map (the atlas's three parts in one treemap, with the proof graph
 * drawn on it), the research matrix, the timeline and the open-problem list are all derived from:
 *
 *   - the assumption space   (content/assumptions.ts, from content/atlas.json)
 *   - the result registry    (content/results.ts, from content/atlas.json): theorem cards, bridge
 *                            cards and the blueprint entries they are made of
 *   - the research stages    (content/stages.ts)
 *   - programme questions    (content/open-problems.ts)
 *   - formal status overlay  (content/formal/status.json, published by the Lean core repo)
 */

/** The six axes of the learning-problem space. A fully specified instance is a point in their product. */
/** The six axes, and `joint` for conditions that span several of them (core atlas/assumptions/joint). */
export type Axis = 'task' | 'population' | 'sampling' | 'architecture' | 'algorithm' | 'objective' | 'joint';

/** The six permanent theorem families. Once the core's cards carry a quantity and a modality, a
 *  theorem's pillar is its quantity (T1–T4), as in the core's blueprint metadata. */
export type Pillar = 'T1' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6';

/** What a theorem proves about its quantity on the region: a guarantee, a limit, or independence
 *  from the region's details. Upper and universal results pass down to subregions; lower ones up. */
export type Modality = 'upper' | 'lower' | 'universal' | 'exact';

/** How the theorem space is organized at the synced core commit. */
export type TheoremScheme = 'pillars' | 'quantity-modality';

/** The five kinds of bridge card (core atlas/bridge). */
export type BridgeKind = 'distance' | 'local-to-global' | 'tester' | 'transfer' | 'limit';

/** A bridge card's own fields: how a real task is located near a region, and what survives. */
export interface BridgeInfo {
  kind: BridgeKind;
  /** The axis whose region is located. */
  axis: Axis;
  /** samples: passive labelled examples; queries: evaluations at inputs the tester chooses. */
  access?: 'samples' | 'queries';
  /** Assumption ids of the alternative (limit and tester cards). */
  against?: string[];
  /** Limit cards: the obstruction holds for every subregion. */
  downward?: boolean;
  /** Local-to-global: the Lean local check. */
  check?: string;
  /** Local-to-global: the query law. */
  query?: string;
  /** The population of the distance. */
  population?: string;
  /** Local-to-global: the constant c; transfer: the price in ε. */
  constant?: string;
  /** Side conditions, in words. */
  hypotheses?: string[];
}

/**
 * Where a blueprint entry is used, as anchors the map can place: `result:<card id>` (a theorem or
 * bridge card), `assumption:<assumption id>` (a primitive, instance, generated family or axis) or
 * `quantity:<T1…T4>`.
 */
export type Anchor = string;

/** Authoring shape for the assumption tree. Ids are built from the parent path: `task.alg.group`. */
export interface AssumptionInput {
  key: string;
  name: string;
  summary?: string;
  /** Existing Mathlib declarations this assumption can be stated with. */
  mathlib?: string[];
  /** A fully specified point (an instance), rather than a region. */
  instance?: boolean;
  /** Lean declarations of the primitive in the core repo. */
  lean?: string[];
  /** defined (in formal/core/Assumptions) | informal (older declaration only) | planned (no Lean yet). */
  status?: 'defined' | 'informal' | 'planned';
  /** Generated from Mathlib/TorchLean by the core's tools/atlas/generate.py, not carded by hand. */
  generated?: boolean;
  children?: AssumptionInput[];
}

export interface Assumption {
  id: string;
  key: string;
  name: string;
  axis: Axis;
  parent: string | null;
  depth: number;
  summary?: string;
  mathlib?: string[];
  instance?: boolean;
  lean?: string[];
  status?: AssumptionInput['status'];
  generated?: boolean;
  children: string[];
}

export type ResultKind = 'definition' | 'lemma' | 'theorem' | 'corollary' | 'counterexample';

/** Mathematical status. Orthogonal to formal (Lean) status. */
export type MathStatus = 'unexplored' | 'conjectured' | 'in-progress' | 'proved' | 'refuted';

/** Formal status, read from the Lean core repository. Never authored by hand here. */
export type FormalStatus = 'none' | 'statement' | 'sorry' | 'verified';

export interface Citation {
  authors: string;
  year: number;
  title: string;
  venue?: string;
  arxiv?: string;
  url?: string;
  /** Where in the source the result lives, e.g. "Theorem 1". */
  locator?: string;
  /** 'proof' = the source proves the result (the Lean formalizes it); 'evidence' = empirical or
   *  heuristic support only; 'background' = context the result builds on. */
  role: 'proof' | 'evidence' | 'background';
}

export interface Result {
  /** Stable id, e.g. `ALG.ZP.T4.001`. Shared with the Lean core repo. */
  id: string;
  title: string;
  kind: ResultKind;
  /** Theorem cards have a pillar (their quantity, under the quantity × modality scheme). */
  pillar?: Pillar;
  /** Theorem cards, once the core states it. */
  modality?: Modality;
  /** Bridge cards: their kind and fields. Their `assumptions` are the primitives they locate. */
  bridge?: BridgeInfo;
  /** A certificate card: a guarantee about one saved artifact, obtained from a theorem card (or a spec claim). */
  certificate?: { claim: string; artifact: string; assumes?: string[]; theorem?: string; spec?: string };
  /** Blueprint chapter of an entry that is not itself a card (no pillar or region: only cards carry those). */
  chapter?: string;
  /** Blueprint entries: the cards this entry is part of (it declares one of their Lean names). */
  partOf?: Anchor[];
  /** Blueprint entries: the cards that use it, directly or through other entries. */
  usedBy?: Anchor[];
  /** Blueprint entries no atlas card reaches but that a spec claim card names (core specs/). */
  specClaims?: string[];
  /** Why the core declares this blueprint entry needs no card (atlas/gaps.toml): it is shown in its part's Foundations. */
  dismissed?: string;
  /** Label in the core's blueprint, e.g. `lem:ridge_risk`. */
  blueprint?: string;
  status: MathStatus;
  /** One-paragraph plain statement. Inline math as $…$. */
  summary: string;
  /** Target statement in LaTeX (display mode). */
  statement?: string;
  /**
   * How the assumptions were matched to the Lean statement (atlas `region_lean`): 'statement' = the
   * Lean statement is phrased through these primitives (checked by the core's check_atlas.py);
   * 'informal' = mapped by reading it. The proof is kernel-checked either way.
   */
  regionLean?: 'statement' | 'informal';
  /** Assumption ids. Together they specify the region of the problem space the result covers. */
  assumptions: string[];
  /** Proof dependencies: results this one uses. */
  dependsOn?: string[];
  /** Results this one extends to a larger region. */
  generalizes?: string[];
  /** Results this one refutes (counterexamples). */
  contradicts?: string[];
  proofSketch?: string;
  literature?: Citation[];
  /** Planned declaration name in the Lean core repo. */
  lean?: { decl: string };
  /** YYYY-MM the atlas card was added. */
  registered?: string;
}

/** A cell's state in the core's coverage matrix (primitive × quantity × modality). */
export type CellState = 'covered' | 'covered-informal' | 'touched' | 'open';
/** A world primitive's bridge status under one access model. */
export type BridgeState = 'testable' | 'untestable' | 'split' | 'open';

/**
 * The core's coverage export (atlas/atlas.json, computed by check_atlas.py), keyed by assumption id.
 * Pairs are `<quantity>.<modality>`, e.g. `T4.upper`. Absent before the core exports it.
 */
export interface Coverage {
  quantities: Record<string, string>;
  modalities: Modality[];
  summary: Record<string, unknown>;
  cells: Record<string, Record<string, { state: CellState; covering?: string[]; touching?: string[] }>>;
  bridge: Record<string, Partial<Record<'samples' | 'queries', { status: BridgeState; testable: string[]; untestable: string[] }>>>;
  instances: { instance: string; pair: string; theorems: string[] }[];
  gaps: {
    emptyPairs: string[];
    instancePairs: { instance: string; pair: string }[];
    matchedBounds: { quantity: string; upper: string; lower: string }[];
    unmatchedUpper: { quantity: string; theorem: string }[];
    unmatchedLower: { quantity: string; theorem: string }[];
    openCards: { id: string; part: string; status: string }[];
  };
}

export interface Stage {
  id: string;
  index: number;
  name: string;
  /** Assumption region (task axis) this stage studies; none until the atlas has cards for it. */
  region?: string;
  state: 'active' | 'next' | 'planned' | 'reference';
  goal: string;
}

export interface Milestone {
  date?: string; // YYYY-MM; omitted when not yet scheduled
  title: string;
  detail: string;
  done: boolean;
}

export interface ProgrammeProblem {
  id: string;
  title: string;
  question: string;
  why: string;
  pillars: Pillar[];
  regions?: string[];
}

export interface FormalDeclaration {
  decl: string;
  status: Exclude<FormalStatus, 'none'>;
  axioms?: string[];
  file?: string;
  line?: number;
  /** Who completed the proof, from the `% proved-by:` line commit_proof writes into the blueprint. */
  provedBy?: ProvedBy;
}

export interface ProvedBy {
  /** git user.name of the committer. */
  author: string;
  /** GitHub login, when given. */
  github?: string;
  /** The agent named in commit_proof's `agent` argument, e.g. a model id. */
  agent?: string;
  /** YYYY-MM-DD. */
  date: string;
}

/** Contract published by the Lean core repo's CI. See docs/lean-integration.md. */
export interface FormalStatusFile {
  schema: 'opentheory.formal/v1';
  source: string | null;
  commit: string | null;
  toolchain: string | null;
  generatedAt: string | null;
  declarations: Record<string, FormalDeclaration>;
}
