import unifiedJson from '@/content/unified-6axis.json';
import {
  COVERAGE,
  FORMAL,
  PILLARS,
  allAssumptions,
  allResults,
  displayStatus,
  type DisplayStatus,
} from './registry';
import type {
  CardCertificate,
  ExplorerPayload,
  ExplorerPrimitive,
  ExplorerTheorem,
  ImplicationEdge,
  Lean6AxisTheorem,
  OpenFrontierItem,
  Unified6AxisFile,
} from './unified6axis';

/**
 * Server-side accessors for `content/unified-6axis.json` (synced from `open-theory/atlas/unified-6axis.json`).
 * Feeds:
 *   - `lib/trees.ts` (Mathlib implication nesting inside Assumption Space + Lean 6-axis theorems & Open Frontiers in Theorem Space)
 *   - `lib/mapdata.ts` (Lean kernel certificates, Mathlib implications, side conditions & brackets in Inspector chunks)
 *   - `app/api/map/explorer/route.ts` (static payload for the live Combination Bar & Custom Architecture Composer)
 */

export const UNIFIED = unifiedJson as unknown as Unified6AxisFile;

function ghUrl(file?: string, line?: number): string | undefined {
  if (!file || !UNIFIED.source || !UNIFIED.commit) return undefined;
  return `${UNIFIED.source}/blob/${UNIFIED.commit}/${file}${line ? `#L${line}` : ''}`;
}

export function leanTheoremStatus(t: Lean6AxisTheorem): DisplayStatus {
  if (t.status === 'proved-nonvacuous') return 'verified';
  if (t.status === 'proved-unwitnessed') return 'proved';
  if (t.status === 'disproved') return 'refuted';
  if (t.status === 'unresolved') return 'conjectured';
  return 'unexplored';
}

export function leanTheoremTitle(t: Lean6AxisTheorem): string {
  if (t.leanDecl) {
    const short = t.leanDecl.split('.').pop() ?? t.leanDecl;
    return short.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  }
  return t.conclusion.length > 64 ? t.conclusion.slice(0, 61) + '…' : t.conclusion;
}

/* ─────────────────────────── Implication Graph ─────────────────────────── */

let edgeCache: {
  outMap: Map<string, ImplicationEdge[]>;
  inMap: Map<string, ImplicationEdge[]>;
  outIds: Record<string, string[]>;
} | null = null;

function edgeMaps() {
  if (edgeCache) return edgeCache;
  const outMap = new Map<string, ImplicationEdge[]>();
  const inMap = new Map<string, ImplicationEdge[]>();
  const outIds: Record<string, string[]> = {};
  for (const e of UNIFIED.implications) {
    const o = outMap.get(e.from) ?? [];
    o.push(e);
    outMap.set(e.from, o);
    const i = inMap.get(e.to) ?? [];
    i.push(e);
    inMap.set(e.to, i);
    (outIds[e.from] ??= []).push(e.to);
  }
  edgeCache = { outMap, inMap, outIds };
  return edgeCache;
}

/** Lean-proved implications where `id` implies weaker primitives (`id ⇒ to`). */
export function implicationsFrom(id: string): ImplicationEdge[] {
  return edgeMaps().outMap.get(id) ?? [];
}

/** Lean-proved implications where stronger primitives imply `id` (`from ⇒ id`). */
export function implicationsTo(id: string): ImplicationEdge[] {
  return edgeMaps().inMap.get(id) ?? [];
}

export function implicationAdjacency(): Record<string, string[]> {
  return edgeMaps().outIds;
}

export function typeclassesOf(id: string): string[] {
  return UNIFIED.primitiveTypeclasses[id] ?? [];
}

export function cardCertificateOf(cardId: string): CardCertificate | undefined {
  return UNIFIED.cardCertificates[cardId];
}

export function edgeLeanUrl(e: ImplicationEdge): string | undefined {
  return ghUrl(e.file, e.line);
}

/* ─────────────────────────── Deduplicated Lean 6-Axis Theorems & Open Frontiers ─────────────────────────── */

export interface IndexedLeanTheorem {
  nodeId: string;
  title: string;
  status: DisplayStatus;
  leanUrl?: string;
  raw: Lean6AxisTheorem;
}

export interface IndexedOpenFrontier {
  nodeId: string;
  title: string;
  leanUrl?: string;
  raw: OpenFrontierItem;
}

let extraCache: {
  leanTheorems: IndexedLeanTheorem[];
  leanByNodeId: Map<string, IndexedLeanTheorem>;
  openFrontiers: IndexedOpenFrontier[];
  openByNodeId: Map<string, IndexedOpenFrontier>;
} | null = null;

function buildExtras() {
  if (extraCache) return extraCache;
  const existingDecls = new Set(
    allResults()
      .map((r) => r.lean?.decl)
      .filter((x): x is string => Boolean(x)),
  );
  const leanTheorems: IndexedLeanTheorem[] = [];
  const leanByNodeId = new Map<string, IndexedLeanTheorem>();
  for (const t of UNIFIED.leanTheorems) {
    if (t.leanDecl && existingDecls.has(t.leanDecl)) continue;
    const nodeId = `lean6:${t.id}`;
    const item: IndexedLeanTheorem = {
      nodeId,
      title: leanTheoremTitle(t),
      status: leanTheoremStatus(t),
      leanUrl: ghUrl(t.file, t.line),
      raw: t,
    };
    leanTheorems.push(item);
    leanByNodeId.set(nodeId, item);
  }

  const openFrontiers: IndexedOpenFrontier[] = [];
  const openByNodeId = new Map<string, IndexedOpenFrontier>();
  for (const f of UNIFIED.openFrontiers) {
    if (f.source !== 'lean-open-frontier') continue;
    const short = f.id.split('.').pop() ?? f.id;
    const nodeId = `open:${short}`;
    const item: IndexedOpenFrontier = {
      nodeId,
      title: short.replace(/^OpenFrontier_/, '').replace(/_/g, ' '),
      leanUrl: ghUrl(f.file, f.line),
      raw: f,
    };
    openFrontiers.push(item);
    openByNodeId.set(nodeId, item);
  }

  extraCache = { leanTheorems, leanByNodeId, openFrontiers, openByNodeId };
  return extraCache;
}

export function extraLeanTheorems(): IndexedLeanTheorem[] {
  return buildExtras().leanTheorems;
}

export function getExtraLeanTheorem(nodeId: string): IndexedLeanTheorem | undefined {
  return buildExtras().leanByNodeId.get(nodeId);
}

export function extraOpenFrontiers(): IndexedOpenFrontier[] {
  return buildExtras().openFrontiers;
}

export function getExtraOpenFrontier(nodeId: string): IndexedOpenFrontier | undefined {
  return buildExtras().openByNodeId.get(nodeId);
}

/* ─────────────────────────── Explorer Payload ─────────────────────────── */

let payloadCache: ExplorerPayload | null = null;

export function explorerPayload(): ExplorerPayload {
  if (payloadCache) return payloadCache;
  const C = COVERAGE;
  const primitives: ExplorerPrimitive[] = allAssumptions()
    .filter((a) => a.depth > 0 && a.key !== 'generated')
    .map((a) => {
      const br = C?.bridge[a.id];
      const tcs = UNIFIED.primitiveTypeclasses[a.id];
      return {
        id: a.id,
        name: a.name,
        axis: a.axis,
        ...(a.generated ? { generated: true } : {}),
        ...(tcs?.length ? { typeclasses: tcs } : {}),
        ...(br ? { bridge: { samples: br.samples?.status, queries: br.queries?.status } } : {}),
      };
    });

  const theorems: ExplorerTheorem[] = [];

  // 1 · Curated theorem & bridge cards (enriched with kernel certificates)
  for (const r of allResults()) {
    if (!r.pillar && !r.bridge) continue;
    const cert = UNIFIED.cardCertificates[r.id];
    const decl = FORMAL.declarations[r.id];
    theorems.push({
      id: r.id,
      nodeId: r.id,
      title: r.title,
      source: r.bridge ? 'bridge-card' : 'card',
      observableId: r.bridge ? 'bridge' : (r.pillar ?? 'T4'),
      observableLabel: r.bridge ? 'Bridge' : `${r.pillar} · ${C?.quantities[r.pillar!] ?? r.pillar}`,
      modality: r.modality ?? (r.bridge?.kind === 'limit' ? 'lower' : 'upper'),
      status: displayStatus(r),
      assumptions: r.assumptions,
      leanDecl: r.lean?.decl ?? cert?.lean_decl ?? null,
      leanUrl: decl?.file && FORMAL.source && FORMAL.commit ? `${FORMAL.source}/blob/${FORMAL.commit}/${decl.file}${decl.line ? `#L${decl.line}` : ''}` : undefined,
      nonvacKernel: cert?.nonvacuity_kernel_certified,
      minimal: cert?.proved_subset_minimal,
      axioms: cert?.axioms,
      bracket: cert?.bracket,
    });
  }

  // 2 · Auto-indexed Lean 6-axis theorems
  for (const item of extraLeanTheorems()) {
    const t = item.raw;
    theorems.push({
      id: item.nodeId,
      nodeId: item.nodeId,
      title: item.title,
      source: 'lean-6axis',
      observableId: t.observableId,
      observableLabel: t.observableLabel,
      modality: t.modality,
      status: item.status,
      assumptions: t.assumptions,
      leanDecl: t.leanDecl,
      leanUrl: item.leanUrl,
      nonvacKernel: t.nonvacKernel,
      minimal: t.minimal,
      axioms: t.axioms,
      sideConditions: t.sideConditions,
      bracket: t.bracket,
    });
  }

  // 3 · Lean-registered OpenFrontier_* targets
  for (const item of extraOpenFrontiers()) {
    const f = item.raw;
    theorems.push({
      id: item.nodeId,
      nodeId: item.nodeId,
      title: item.title,
      source: 'open-frontier',
      observableId: f.observableId,
      observableLabel: f.observableLabel,
      modality: f.modality,
      status: 'conjectured',
      assumptions: f.assumptions,
      leanDecl: f.leanDecl,
      leanUrl: item.leanUrl,
    });
  }

  const qs = C
    ? Object.entries(C.quantities).map(([id, name]) => ({ id, name }))
    : PILLARS.filter((p) => ['T1', 'T2', 'T3', 'T4'].includes(p.id)).map((p) => ({ id: p.id, name: p.name }));
  const modalities = C?.modalities ?? ['upper', 'lower', 'universal', 'exact'];

  payloadCache = {
    source: UNIFIED.source,
    commit: UNIFIED.commit,
    summary: UNIFIED.summary,
    primitives,
    impliesOut: implicationAdjacency(),
    theorems,
    quantities: qs,
    modalities,
    grammar: UNIFIED.grammar,
  };
  return payloadCache;
}
