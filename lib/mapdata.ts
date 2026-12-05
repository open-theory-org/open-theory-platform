import { mapTree, type TreeDatum } from './trees';
import { layout, W, H } from './maplayout';
import { resultEdges } from './dag';
import { agentInfo, row, type AgentInfo, type Row } from './agent';
import {
  AXIS_IDS,
  COVERAGE,
  FORMAL,
  FORMAL_LABEL,
  PILLARS,
  STAGES,
  allAssumptions,
  allResults,
  assumptionPath,
  dependents,
  displayStatus,
  formalDeclaration,
  formalStatus,
  generalizedBy,
  getAssumption,
  getResult,
  pillarMeta,
  resultsForAssumption,
  resultsInPillar,
  stageOf,
  taskAssumption,
  type DisplayStatus,
} from './registry';
import { FinderIndex, PRESETS, checkPresets } from './finder';
import type { BridgeState, CellState, Citation, Pillar, Result } from './schema';
import type { BracketSummary, CardCertificate } from './unified6axis';
import {
  cardCertificateOf,
  edgeLeanUrl,
  extraLeanTheorems,
  extraOpenFrontiers,
  getExtraLeanTheorem,
  getExtraOpenFrontier,
  implicationsFrom,
  implicationsTo,
  typeclassesOf,
} from './unified6axis-server';

/**
 * The map's data, computed once on the server and served as static files (app/api/map/*):
 *
 * - skeleton: every node of the map in tree (preorder) order, with its rectangle, status and label.
 *   A subtree is a contiguous range of indices, so "everything inside this region" is a range check.
 * - chunks: the detail of each node (what the inspector shows, the edges a selection draws),
 *   CHUNK nodes per file, fetched only when a node in the range is selected.
 * - search: one row per selectable node, fetched on the first search.
 * - finder: the hand-written assumption tree and the atlas cards, for the theorem finder.
 *
 * The browser never sees the registry. This is what lets the map grow to the size of the whole
 * Lean library: the skeleton is a few numbers per node, and everything else is loaded on demand.
 */

export const CHUNK = 256;
export const STATUS_CODES: DisplayStatus[] = ['unexplored', 'conjectured', 'in-progress', 'proved', 'verified', 'refuted', 'definition'];
export const KIND_CODES: TreeDatum['kind'][] = ['root', 'group', 'leaf', 'empty'];
export const REF_CODES = ['', 'assumption', 'result', 'pillar', 'lean6', 'open-frontier'] as const;
/** Cap on list lengths in a node's detail; the full count is given alongside. */
const LIST_CAP = 300;

export type RefType = Exclude<(typeof REF_CODES)[number], ''>;
export type Selection = { type: RefType; id: string };
export type OverlayKind = 'depends' | 'generalizes' | 'assumes' | 'specializes';
export interface OverlayEdge {
  from: string;
  to: string;
  kind: OverlayKind;
}

export interface Skeleton {
  /** Core commit the map was built from (cache key for the other files). */
  commit: string | null;
  W: number;
  H: number;
  chunk: number;
  n: number;
  id: string[];
  label: string[];
  /** Secondary line ('' when none). */
  sub: string[];
  parent: number[];
  depth: number[];
  kind: number[];
  /** Index into STATUS_CODES, or -1. */
  status: number[];
  /** Leaf class: index into CLS (lib/trees.ts), 0 for groups. */
  cls: number[];
  /** Results held in the cell (see TreeDatum.count). */
  count: number[];
  /** x0, y0, x1, y1 per node, in world units. */
  rect: number[];
  refType: number[];
  /** What a click selects, when it is not the node itself ('' = the node's own id). */
  refId: string[];
  /** Result-to-result edges as index triples (from, to, 0 depends | 1 generalizes), for "All dependencies". */
  deps: number[];
  /**
   * The core's coverage cells, drawn as marks on primitive tiles: node index → one letter per cell
   * (see COV_CODES), quantity-major in the order of covAxes. Null until the core exports coverage.
   */
  cov: Record<number, string> | null;
  covAxes: { quantities: { id: string; name: string }[]; modalities: string[] } | null;
}

/** Cell state letters in Skeleton.cov. */
export const COV_CODES: Record<CellState, string> = { covered: 'c', 'covered-informal': 'i', touched: 't', open: 'o' };

let cache: { skeleton: Skeleton; order: TreeDatum[]; index: Map<string, number> } | null = null;

function build() {
  if (cache) return cache;
  const tree = mapTree();
  const rects = layout(tree);
  const order: TreeDatum[] = [];
  const parent: number[] = [];
  const depth: number[] = [];
  const walk = (d: TreeDatum, p: number, dep: number) => {
    const i = order.length;
    order.push(d);
    parent.push(p);
    depth.push(dep);
    d.children?.forEach((c) => walk(c, i, dep + 1));
  };
  walk(tree, -1, 0);
  const index = new Map(order.map((d, i) => [d.id, i]));
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const deps: number[] = [];
  resultEdges().forEach((e) => {
    const a = index.get(e.from);
    const b = index.get(e.to);
    if (a !== undefined && b !== undefined && e.type !== 'contradicts') deps.push(a, b, e.type === 'generalizes' ? 1 : 0);
  });
  const skeleton: Skeleton = {
    commit: FORMAL.commit,
    W,
    H,
    chunk: CHUNK,
    n: order.length,
    id: order.map((d) => d.id),
    label: order.map((d) => d.label),
    sub: order.map((d) => d.sublabel ?? ''),
    parent,
    depth,
    kind: order.map((d) => KIND_CODES.indexOf(d.kind)),
    status: order.map((d) => (d.status ? STATUS_CODES.indexOf(d.status) : -1)),
    cls: order.map((d) => d.cls ?? 0),
    count: order.map((d) => d.count ?? 0),
    rect: order.flatMap((d) => {
      const r = rects.get(d.id)!;
      return [r1(r.x0), r1(r.y0), r1(r.x1), r1(r.y1)];
    }),
    refType: order.map((d) => (d.ref ? REF_CODES.indexOf(d.ref.type) : 0)),
    refId: order.map((d) => (d.ref && d.ref.id !== d.id ? d.ref.id : '')),
    deps,
    ...coverageMarks(order),
  };
  cache = { skeleton, order, index };
  return cache;
}

/** Coverage cells per primitive node, read from the core's export (never recomputed here). */
function coverageMarks(order: TreeDatum[]): Pick<Skeleton, 'cov' | 'covAxes'> {
  const C = COVERAGE;
  if (!C) return { cov: null, covAxes: null };
  const qs = Object.keys(C.quantities);
  const ms = C.modalities;
  const cov: Record<number, string> = {};
  // One grid per primitive: a primitive drawn as a group and again as its own leaf keeps the group's.
  const seen = new Set<string>();
  order.forEach((d, i) => {
    const ref = d.ref?.type === 'assumption' ? d.ref.id : '';
    const cells = ref && !seen.has(ref) ? C.cells[ref] : undefined;
    if (cells) seen.add(ref);
    if (cells) cov[i] = qs.flatMap((q) => ms.map((mo) => COV_CODES[cells[`${q}.${mo}`]?.state ?? 'open'])).join('');
  });
  return { cov, covAxes: { quantities: qs.map((id) => ({ id, name: C.quantities[id] })), modalities: ms } };
}

export function skeleton(): Skeleton {
  return build().skeleton;
}

export function chunkCount(): number {
  return Math.ceil(build().skeleton.n / CHUNK);
}

/* ─────────────────────────────── Node details ─────────────────────────────── */

export type NodeDetail = ResultDetail | AssumptionDetail | PillarDetail | Lean6Detail | OpenFrontierDetail | GroupDetail;

export interface Lean6Detail extends Common {
  type: 'lean6';
  id: string;
  title: string;
  status: DisplayStatus;
  statusWord: string;
  observable: string;
  modality: string;
  leanDecl: string | null;
  leanUrl?: string;
  conclusion: string;
  certified: boolean;
  nonvacKernel: boolean;
  minimal: boolean;
  axioms: string[];
  assumptions: { id: string; axis: string; name: string }[];
  sideConditions: string[];
  bracket?: BracketSummary;
}

export interface OpenFrontierDetail extends Common {
  type: 'open-frontier';
  id: string;
  title: string;
  observable: string;
  modality: string;
  leanDecl: string | null;
  leanUrl?: string;
  assumptions: { id: string; axis: string; name: string }[];
}

interface Common {
  /** Edges the selection draws, between node ids. */
  edges: OverlayEdge[];
  /** Assumption regions the selection lights: each id with everything inside it. */
  regions: string[];
  /** Other ids the selection lights. */
  related: string[];
}

export interface ResultDetail extends Common {
  type: 'result';
  id: string;
  title: string;
  kind: string;
  status: DisplayStatus;
  statusWord: string;
  mono: string;
  summary: string;
  statement?: string;
  formal: string;
  stage?: string;
  leanUrl?: string;
  leanMissing: string;
  path: { label: string; sel: Selection }[];
  assumptions: { id: string; axis: string; name: string }[];
  noAssumptions: string;
  deps: Row[];
  users: Row[];
  gens: Row[];
  genBy: Row[];
  literature: Citation[];
  agent: AgentInfo | null;
  /** A bridge card's fields, as label/value rows. */
  bridge?: { label: string; value: string }[];
  /** Lean kernel certification metadata from unified-6axis.json (axioms, non-vacuity, minimality, bracket). */
  cert?: CardCertificate;
}

export interface AssumptionDetail extends Common {
  type: 'assumption';
  id: string;
  name: string;
  axis: string;
  instance: boolean;
  summary?: string;
  mathlib?: string[];
  stage?: string;
  path: { id: string; name: string }[];
  covering: Row[];
  coveringTotal: number;
  specializing: Row[];
  specializingTotal: number;
  children: { id: string; name: string }[];
  /** The core's coverage cells for this primitive, and its bridge status per access model. */
  coverage?: CoverageDetail;
  /** Mathlib / TorchLean space-structure badges (MetricSpace, InnerProductSpace, AddCommGroup, …). */
  typeclasses?: string[];
  /** Weaker primitives implied by this one via Lean-proved Mathlib/Axis theorems (`this ⇒ to`). */
  implies?: { id: string; name: string; lean?: string; leanUrl?: string }[];
  /** Stronger primitives that imply this one via Lean-proved theorems (`from ⇒ this`). */
  impliedBy?: { id: string; name: string; lean?: string; leanUrl?: string }[];
  /** Auto-indexed Lean 6-axis theorems assuming this primitive. */
  leanTheorems?: { id: string; title: string; status: DisplayStatus; sub?: string }[];
}

export interface CoverageDetail {
  quantities: { id: string; name: string }[];
  modalities: string[];
  /** Quantity-major, like Skeleton.cov. */
  cells: { state: CellState; covering: Row[]; touching: Row[] }[];
  bridge: { access: 'samples' | 'queries'; status: BridgeState; testable: Row[]; untestable: Row[] }[];
}

function coverageDetail(id: string): CoverageDetail | undefined {
  const C = COVERAGE;
  const cells = C?.cells[id];
  const located = C?.bridge[id];
  if (!C || (!cells && !located)) return undefined;
  const qs = Object.keys(C.quantities);
  return {
    quantities: qs.map((q) => ({ id: q, name: C.quantities[q] })),
    modalities: C.modalities,
    cells: cells
      ? qs.flatMap((q) =>
          C.modalities.map((mo) => {
            const c = cells[`${q}.${mo}`];
            return { state: c?.state ?? 'open', covering: rowsOf(c?.covering ?? []), touching: rowsOf(c?.touching ?? []) };
          }),
        )
      : [],
    bridge: (['samples', 'queries'] as const).flatMap((access) => {
      const b = located?.[access];
      return b ? [{ access, status: b.status, testable: rowsOf(b.testable), untestable: rowsOf(b.untestable) }] : [];
    }),
  };
}

export interface PillarDetail extends Common {
  type: 'pillar';
  id: Pillar;
  name: string;
  question: string;
  target: string;
  results: Row[];
}

/** A plain group (a library chapter, a kind group): nothing to inspect beyond its tile. */
export interface GroupDetail extends Common {
  type: 'group';
  id: string;
}

const cap = <T,>(xs: T[]) => xs.slice(0, LIST_CAP);
const rowsOf = (ids: string[]) => cap(ids).map(row);

function statusWord(id: string): string {
  const r = getResult(id)!;
  if (r.kind === 'definition') return 'Definition';
  return { definition: 'Definition', unexplored: 'Unexplored', conjectured: 'Conjectured', 'in-progress': 'In progress', proved: 'Proved', verified: 'Verified', refuted: 'Refuted' }[displayStatus(r)];
}

function resultDetail(id: string): ResultDetail {
  const r = getResult(id)!;
  const users = dependents(id).map((u) => u.id);
  const genBy = generalizedBy(id).map((g) => g.id);
  const decl = formalDeclaration(id);
  const t = taskAssumption(r);
  const stage = stageOf(r);
  const assumptions = [...r.assumptions].sort((a, b) => AXIS_IDS.indexOf(a.split('.')[0] as never) - AXIS_IDS.indexOf(b.split('.')[0] as never));
  const edges: OverlayEdge[] = [
    ...r.assumptions.map((a) => ({ from: a, to: id, kind: 'assumes' as const })),
    ...(r.dependsOn ?? []).map((d) => ({ from: d, to: id, kind: 'depends' as const })),
    ...users.map((u) => ({ from: id, to: u, kind: 'depends' as const })),
    ...(r.generalizes ?? []).map((g) => ({ from: g, to: id, kind: 'generalizes' as const })),
    ...genBy.map((g) => ({ from: id, to: g, kind: 'generalizes' as const })),
  ];
  return {
    type: 'result',
    id,
    title: r.title,
    kind: r.certificate ? 'certificate' : r.kind,
    status: displayStatus(r),
    statusWord: statusWord(id),
    mono: r.lean?.decl ?? id,
    summary: r.summary,
    statement: r.statement,
    formal: FORMAL_LABEL[formalStatus(id)],
    stage: stage ? `${stage.id} · ${stage.name}` : undefined,
    leanUrl: decl?.file && FORMAL.source && FORMAL.commit ? `${FORMAL.source}/blob/${FORMAL.commit}/${decl.file}${decl.line ? `#L${decl.line}` : ''}` : undefined,
    leanMissing: FORMAL.source ? 'No declaration reported for this id' : 'Lean core repository not linked yet',
    path: [
      ...(r.pillar ? [{ label: `${r.pillar} ${pillarMeta(r.pillar).name}`, sel: { type: 'pillar' as const, id: r.pillar } }] : []),
      ...(r.chapter && !r.pillar ? [{ label: r.chapter, sel: { type: 'result' as const, id } }] : []),
      ...(t ? [{ label: getAssumption(t)!.name, sel: { type: 'assumption' as const, id: t } }] : []),
    ],
    assumptions: assumptions.map((a) => ({ id: a, axis: a.split('.')[0], name: getAssumption(a)?.name ?? a })),
    noAssumptions:
      r.chapter && !r.pillar
        ? 'Not stated: only atlas cards record the region a result covers.'
        : r.kind === 'definition'
          ? 'None: a foundations definition.'
          : 'None: it holds in every setting.',
    deps: rowsOf(r.dependsOn ?? []),
    users: rowsOf(users),
    gens: rowsOf(r.generalizes ?? []),
    genBy: rowsOf(genBy),
    literature: r.literature ?? [],
    agent: agentInfo(id),
    bridge: r.bridge ? bridgeRows(r.bridge) : r.certificate ? certificateRows(r.certificate) : undefined,
    cert: cardCertificateOf(id),
    edges,
    regions: r.assumptions,
    related: [],
  };
}

const BRIDGE_KIND: Record<string, string> = {
  distance: 'Distance',
  'local-to-global': 'Local-to-global',
  tester: 'Tester',
  transfer: 'Transfer',
  limit: 'Limit',
};

/** A certificate's fields in words, for the inspector. */
function certificateRows(c: NonNullable<Result['certificate']>): { label: string; value: string }[] {
  const rows = [{ label: 'Certifies', value: c.claim }];
  if (c.theorem) rows.push({ label: 'From', value: `${getResult(c.theorem)?.title ?? c.theorem} (\`${c.theorem}\`)` });
  if (c.spec) rows.push({ label: 'Spec claim', value: `\`${c.spec}\`` });
  rows.push({ label: 'Artifact', value: `\`${c.artifact}\`` });
  c.assumes?.forEach((a, i) => rows.push({ label: i ? '' : 'Assumes', value: a }));
  return rows;
}

/** A bridge card's fields in words, for the inspector. */
function bridgeRows(b: NonNullable<Result['bridge']>): { label: string; value: string }[] {
  const name = (a: string) => getAssumption(a)?.name ?? a;
  const rows: { label: string; value: string }[] = [
    { label: 'Bridge', value: BRIDGE_KIND[b.kind] ?? b.kind },
    { label: 'Locates', value: `the ${b.axis} axis` },
  ];
  if (b.access) rows.push({ label: 'Access', value: b.access === 'samples' ? 'labelled samples' : 'queries the tester chooses' });
  if (b.against?.length) rows.push({ label: 'Against', value: b.against.map(name).join(', ') });
  if (b.downward) rows.push({ label: 'Holds', value: 'for every subregion' });
  if (b.check) rows.push({ label: 'Local check', value: b.check });
  if (b.query) rows.push({ label: 'Query law', value: b.query });
  if (b.population) rows.push({ label: 'Population', value: b.population });
  if (b.constant) rows.push({ label: b.kind === 'transfer' ? 'Price' : 'Constant', value: b.constant });
  b.hypotheses?.forEach((h, i) => rows.push({ label: i ? '' : 'Conditions', value: h }));
  return rows;
}

function assumptionDetail(id: string): AssumptionDetail {
  const a = getAssumption(id)!;
  const { covering, specializing } = resultsForAssumption(id);
  const stage = STAGES.find((s) => s.region === id);
  const cov = cap(covering);
  const spec = cap(specializing);
  const tcs = typeclassesOf(id);
  const impOut = implicationsFrom(id).slice(0, 60).map((e) => ({
    id: e.to,
    name: getAssumption(e.to)?.name ?? e.to,
    lean: e.lean,
    leanUrl: edgeLeanUrl(e),
  }));
  const impIn = implicationsTo(id).slice(0, 60).map((e) => ({
    id: e.from,
    name: getAssumption(e.from)?.name ?? e.from,
    lean: e.lean,
    leanUrl: edgeLeanUrl(e),
  }));
  const leanHit = extraLeanTheorems()
    .filter((t) => t.raw.assumptions.includes(id))
    .slice(0, 80);
  return {
    type: 'assumption',
    id,
    name: a.name,
    axis: a.axis,
    instance: !!a.instance,
    summary: a.summary,
    mathlib: a.mathlib,
    stage: stage?.id,
    path: assumptionPath(id)
      .slice(0, -1)
      .map((p) => ({ id: p.id, name: p.name })),
    covering: cov.map((r) => row(r.id)),
    coveringTotal: covering.length,
    specializing: spec.map((r) => row(r.id)),
    specializingTotal: specializing.length,
    children: a.children.map((c) => ({ id: c, name: getAssumption(c)!.name })),
    coverage: coverageDetail(id),
    typeclasses: tcs.length ? tcs : undefined,
    implies: impOut.length ? impOut : undefined,
    impliedBy: impIn.length ? impIn : undefined,
    leanTheorems: leanHit.length
      ? leanHit.map((t) => ({ id: t.nodeId, title: t.title, status: t.status, sub: t.raw.leanDecl ?? undefined }))
      : undefined,
    edges: [
      ...cov.map((r) => ({ from: id, to: r.id, kind: 'assumes' as const })),
      ...spec.map((r) => ({ from: id, to: r.id, kind: 'specializes' as const })),
      ...leanHit.slice(0, 24).map((t) => ({ from: id, to: t.nodeId, kind: 'assumes' as const })),
      ...impOut.slice(0, 16).map((e) => ({ from: id, to: e.id, kind: 'specializes' as const })),
    ],
    regions: [id],
    related: [...cov.map((r) => r.id), ...spec.map((r) => r.id), ...leanHit.map((t) => t.nodeId), ...impOut.map((e) => e.id)],
  };
}

function pillarDetail(id: Pillar): PillarDetail {
  const p = pillarMeta(id);
  const rs = resultsInPillar(id);
  const inside = new Set(rs.map((r) => r.id));
  const edges = resultEdges()
    .filter((e) => e.type !== 'contradicts' && (inside.has(e.from) || inside.has(e.to)))
    .map((e) => ({ from: e.from, to: e.to, kind: e.type as OverlayKind }));
  return {
    type: 'pillar',
    id,
    name: p.name,
    question: p.question,
    target: p.target,
    results: rs.map((r) => row(r.id)),
    edges,
    regions: [...new Set(rs.flatMap((r) => r.assumptions))],
    related: [id, ...inside],
  };
}

function lean6Detail(nodeId: string): Lean6Detail | GroupDetail {
  const item = getExtraLeanTheorem(nodeId);
  if (!item) return { type: 'group', id: nodeId, edges: [], regions: [], related: [] };
  const t = item.raw;
  const statusWord =
    t.status === 'proved-nonvacuous'
      ? t.nonvacKernel
        ? 'Kernel-verified (non-vacuous)'
        : 'Proved (non-vacuous)'
      : t.status === 'proved-unwitnessed'
        ? 'Kernel-verified (unwitnessed)'
        : t.status === 'disproved'
          ? 'Disproved (countermodel)'
          : t.status;
  const assumptions = [...t.assumptions]
    .sort((a, b) => AXIS_IDS.indexOf(a.split('.')[0] as never) - AXIS_IDS.indexOf(b.split('.')[0] as never))
    .map((a) => ({ id: a, axis: a.split('.')[0], name: getAssumption(a)?.name ?? a }));
  return {
    type: 'lean6',
    id: nodeId,
    title: item.title,
    status: item.status,
    statusWord,
    observable: t.observableLabel,
    modality: t.modality,
    leanDecl: t.leanDecl,
    leanUrl: item.leanUrl,
    conclusion: t.conclusion,
    certified: t.certified,
    nonvacKernel: t.nonvacKernel,
    minimal: t.minimal,
    axioms: t.axioms,
    assumptions,
    sideConditions: t.sideConditions,
    bracket: t.bracket,
    edges: assumptions.map((a) => ({ from: a.id, to: nodeId, kind: 'assumes' as const })),
    regions: assumptions.map((a) => a.id),
    related: [],
  };
}

function openFrontierDetail(nodeId: string): OpenFrontierDetail | GroupDetail {
  const item = getExtraOpenFrontier(nodeId);
  if (!item) return { type: 'group', id: nodeId, edges: [], regions: [], related: [] };
  const f = item.raw;
  const assumptions = f.assumptions.map((a) => ({ id: a, axis: a.split('.')[0], name: getAssumption(a)?.name ?? a }));
  return {
    type: 'open-frontier',
    id: nodeId,
    title: item.title,
    observable: f.observableLabel,
    modality: f.modality,
    leanDecl: f.leanDecl,
    leanUrl: item.leanUrl,
    assumptions,
    edges: assumptions.map((a) => ({ from: a.id, to: nodeId, kind: 'assumes' as const })),
    regions: assumptions.map((a) => a.id),
    related: [],
  };
}

function nodeDetail(d: TreeDatum): NodeDetail {
  if (d.ref?.id === d.id) {
    if (d.ref.type === 'result') return resultDetail(d.id);
    if (d.ref.type === 'assumption') return assumptionDetail(d.id);
    if (d.ref.type === 'pillar') return pillarDetail(d.id as Pillar);
    if (d.ref.type === 'lean6') return lean6Detail(d.id);
    if (d.ref.type === 'open-frontier') return openFrontierDetail(d.id);
  }
  return { type: 'group', id: d.id, edges: [], regions: [], related: [] };
}

/** Details of the nodes in chunk `k` (indices k·CHUNK … k·CHUNK + CHUNK − 1). */
export function chunk(k: number): NodeDetail[] {
  const { order } = build();
  return order.slice(k * CHUNK, (k + 1) * CHUNK).map(nodeDetail);
}

/* ─────────────────────────────── Search ─────────────────────────────── */

/** [label, selection id, ref type code, status code or -1, meta] per selectable node. */
export type SearchRow = [string, string, number, number, string];

export function searchIndex(): SearchRow[] {
  return [
    ...allResults().map((r): SearchRow => [r.title, r.id, 2, STATUS_CODES.indexOf(displayStatus(r)), r.id]),
    ...extraLeanTheorems().map((t): SearchRow => [t.title, t.nodeId, 4, STATUS_CODES.indexOf(t.status), t.raw.leanDecl ?? t.raw.id]),
    ...extraOpenFrontiers().map((f): SearchRow => [f.title, f.nodeId, 5, STATUS_CODES.indexOf('conjectured'), `Open frontier · ${f.raw.observableId}`]),
    ...allAssumptions().map((a): SearchRow => [a.name, a.id, 1, -1, a.id]),
    ...PILLARS.map((p): SearchRow => [`${p.id} ${p.name}`, p.id, 3, -1, 'Theorem family']),
  ];
}

/* ─────────────────────────────── Finder ─────────────────────────────── */

/** What the theorem finder needs: the hand-written assumption tree and the atlas cards. */
export interface FinderData {
  axes: string[];
  assumptions: { id: string; key: string; name: string; summary?: string; axis: string; parent: string | null; depth: number; children: string[] }[];
  results: { id: string; title: string; kind: string; pillar: Pillar; summary: string; assumptions: string[]; status: DisplayStatus }[];
  pillars: { id: string; name: string }[];
  /** Per assumption: how many atlas cards apply there or need something inside it. */
  relevance: Record<string, number>;
  presets: typeof PRESETS;
}

export function finderData(): FinderData {
  const hand = allAssumptions().filter((a) => !a.generated);
  const keep = new Set(hand.map((a) => a.id));
  const cards = allResults().filter((r) => r.pillar);
  const data: FinderData = {
    axes: AXIS_IDS,
    assumptions: hand.map((a) => ({ id: a.id, key: a.key, name: a.name, summary: a.summary, axis: a.axis, parent: a.parent, depth: a.depth, children: a.children.filter((c) => keep.has(c)) })),
    results: cards.map((r) => ({ id: r.id, title: r.title, kind: r.kind, pillar: r.pillar!, summary: r.summary, assumptions: r.assumptions, status: displayStatus(r) })),
    pillars: PILLARS.map((p) => ({ id: p.id, name: p.name })),
    relevance: Object.fromEntries(
      hand.map((a) => {
        const { covering, specializing } = resultsForAssumption(a.id);
        return [a.id, [...covering, ...specializing].filter((r) => r.kind !== 'definition').length];
      }),
    ),
    presets: PRESETS,
  };
  // The worked examples must read back as their settings: fails the build otherwise.
  checkPresets(new FinderIndex(data));
  return data;
}
