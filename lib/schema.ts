/**
 * OpenTheory knowledge-graph schema.
 *
 * The assumption space and the results come from the core repo's atlas (content/atlas.json,
 * written by `npm run sync:atlas`); stages and programme questions are written here.
 *
 * One graph, many views. The map (both spaces in one treemap, with the proof graph
 * drawn on it), the research matrix, the timeline and the open-problem list are all derived from:
 *
 *   - the assumption space   (content/assumptions.ts, from content/atlas.json)
 *   - the result registry    (content/results.ts, from content/atlas.json)
 *   - the research stages    (content/stages.ts)
 *   - programme questions    (content/open-problems.ts)
 *   - formal status overlay  (content/formal/status.json, published by the Lean core repo)
 */

/** The six axes of the learning-problem space. A fully specified instance is a point in their product. */
export type Axis = 'task' | 'population' | 'sampling' | 'architecture' | 'algorithm' | 'objective';

/** The six permanent theorem families. */
export type Pillar = 'T1' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6';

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
  /** Atlas cards have a pillar. Proof-library entries (blueprint lemmas, definitions…) do not. */
  pillar?: Pillar;
  /** Blueprint chapter of a proof-library entry (no pillar or region: only atlas cards carry those). */
  chapter?: string;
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
