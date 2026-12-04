import genJson from '@/content/generative-atlas.json';
import { layout, W, H } from './maplayout';
import {
  CHUNK,
  KIND_CODES,
  REF_CODES,
  STATUS_CODES,
  type GenBracketDetail,
  type GenBridgeDetail,
  type GenContextDetail,
  type GenLinkRow,
  type GenRegionDetail,
  type GenSequentDetail,
  type NodeDetail,
  type OverlayEdge,
  type SearchRow,
  type Skeleton,
} from './mapdata';
import type { DisplayStatus } from './registry';
import type {
  GenBracket,
  GenBridgeCard,
  GenBridgeTransfer,
  GenClass,
  GenContext,
  GenScope,
  GenSequent,
  GenSpecClaim,
  GenerativeAtlasFile,
} from './generative-schema';
import type { TreeDatum } from './trees';

/**
 * Server-side builder for OpenTheory's Lean-certified Generative Atlas treemap.
 *
 * Mirrors `lib/mapdata.ts`: builds static `Skeleton` + lazy `CHUNK = 256` node details +
 * `SearchRow[]` once at build time from `content/generative-atlas.json`. The browser never
 * downloads the full dataset.
 *
 * Supports two precomputed views:
 *   - `audit = false` (default): Substantive frontier view (hides `tier1-logical` & vacuous audit checks)
 *   - `audit = true`: Full audit view (all sequents including `tier1-logical` & vacuity checks)
 */

const DATA = genJson as unknown as GenerativeAtlasFile;

const GEN_SHARES: Record<string, number> = { assumptions: 0.36, theorems: 0.44, bridge: 0.2 };
const LIST_CAP = 200;

export const SCOPE_CODE: Record<GenScope, number> = {
  core_general_dl: 1,
  task_instance: 2,
  m1_frozen_logic: 3,
};

export const SCOPE_LABEL: Record<GenScope, string> = {
  core_general_dl: 'Core General DL',
  task_instance: 'Task Instance',
  m1_frozen_logic: 'M1 Frozen Logic',
};

const BRIDGE_STATUS_LABEL: Record<string, string> = {
  'white-box-checkable': 'White-box checkable',
  'black-box-testable': 'Black-box testable',
  'provably-untestable': 'Provably untestable',
  'bridge-open': 'Bridge open',
};

const BRACKET_STATUS_LABEL: Record<string, string> = {
  sealed: 'Sealed [L_R = U_R]',
  'open-gap': 'Open gap [L_R < U_R]',
  'upper-only': 'Upper bound only',
  'lower-only': 'Lower bound only',
  open: 'Open',
};

function seqDisplayStatus(s: GenSequent): DisplayStatus {
  if (s.status === 'proved-nonvacuous') return 'verified';
  if (s.status === 'proved-unwitnessed') return 'proved';
  if (s.status === 'disproved') return 'refuted';
  if (s.status === 'proved-vacuous' || s.status === 'proved-antecedent-vacuous') return 'in-progress';
  if (s.status === 'unresolved') return 'conjectured';
  return 'unexplored';
}

function seqStatusWord(s: GenSequent): string {
  switch (s.status) {
    case 'proved-nonvacuous':
      return s.nonvacKernel ? 'Kernel-verified (non-vacuous)' : 'Proved (non-vacuous)';
    case 'proved-unwitnessed':
      return 'Kernel-verified (unwitnessed)';
    case 'disproved':
      return 'Disproved (countermodel)';
    case 'proved-vacuous':
      return 'Proved (vacuous audit)';
    case 'proved-antecedent-vacuous':
      return 'Proved (antecedent vacuous)';
    case 'unresolved':
      return 'Unresolved (open frontier)';
    case 'uninvestigated':
      return 'Uninvestigated';
    default:
      return s.status;
  }
}

function regionDisplayStatus(cls: GenClass): DisplayStatus | undefined {
  if (cls.consistency === 'witnessed') return 'verified';
  if (cls.consistency === 'refuted-inconsistent') return 'refuted';
  return undefined;
}

function formatHeadLabel(head: string): string {
  if (head.startsWith('template:')) {
    return head
      .slice('template:'.length)
      .replace(/_/g, ' ')
      .replace(/^./, (c) => c.toUpperCase());
  }
  if (head.startsWith('native:')) {
    const raw = head.slice('native:'.length);
    const parts = raw.split('.');
    return parts.length > 2 ? parts.slice(-2).join('.') : raw;
  }
  if (head.startsWith('pred:')) return head.slice('pred:'.length);
  return head;
}

function shortSeqTitle(s: GenSequent): string {
  if (s.leanDecl) {
    const short = s.leanDecl.split('.').pop() ?? s.leanDecl;
    return short.replace(/_/g, ' ');
  }
  if (s.steps?.length) {
    const last = s.steps[s.steps.length - 1].split('.').pop() ?? s.id;
    return `${last.replace(/_/g, ' ')} (${s.steps.length}-step DAG)`;
  }
  const parts = s.label.split(' ⊢ ');
  const concl = parts[1] ?? s.label;
  return concl.length > 64 ? concl.slice(0, 61) + '…' : concl;
}

function shortRegionTitle(label: string): string {
  if (label.length <= 72) return label;
  return label.slice(0, 69) + '…';
}

function leanGitHubUrl(file?: string, line?: number): string | undefined {
  if (!file || !DATA.source || !DATA.commit) return undefined;
  return `${DATA.source}/blob/${DATA.commit}/${file}${line ? `#L${line}` : ''}`;
}

function bracketNodeId(b: GenBracket, idx: number): string {
  return `gen:br:${b.status}:${idx}`;
}

/* ─────────────────────────── Indexed lookups ─────────────────────────── */

interface Indexes {
  ctxById: Map<string, GenContext>;
  clsById: Map<string, GenClass>;
  seqById: Map<string, GenSequent>;
  childrenByCls: Map<string, GenClass[]>;
  rootClsByCtx: Map<string, GenClass[]>;
  seqsByCls: Map<string, GenSequent[]>;
  seqsByCtx: Map<string, GenSequent[]>;
  usersBySeq: Map<string, string[]>;
  bracketsByCls: Map<string, { b: GenBracket; id: string }[]>;
  bracketByKey: Map<string, { b: GenBracket; id: string }>;
  bracketsByCtx: Map<string, { b: GenBracket; id: string }[]>;
  bracketById: Map<string, GenBracket>;
  cardById: Map<string, GenBridgeCard>;
  transferById: Map<string, GenBridgeTransfer>;
  specById: Map<string, GenSpecClaim>;
}

let idxCache: Indexes | null = null;
function indexes(): Indexes {
  if (idxCache) return idxCache;
  const ctxById = new Map(DATA.contexts.map((c) => [c.id, c]));
  const clsById = new Map(DATA.classes.map((c) => [c.id, c]));
  const seqById = new Map(DATA.sequents.map((s) => [s.id, s]));
  const childrenByCls = new Map<string, GenClass[]>();
  const rootClsByCtx = new Map<string, GenClass[]>();
  for (const c of DATA.classes) {
    if (c.parent && clsById.has(c.parent)) {
      const list = childrenByCls.get(c.parent) ?? [];
      list.push(c);
      childrenByCls.set(c.parent, list);
    } else {
      const list = rootClsByCtx.get(c.ctx) ?? [];
      list.push(c);
      rootClsByCtx.set(c.ctx, list);
    }
  }
  const seqsByCls = new Map<string, GenSequent[]>();
  const seqsByCtx = new Map<string, GenSequent[]>();
  const usersBySeq = new Map<string, string[]>();
  for (const s of DATA.sequents) {
    const cl = seqsByCls.get(s.cls) ?? [];
    cl.push(s);
    seqsByCls.set(s.cls, cl);
    const cx = seqsByCtx.get(s.ctx) ?? [];
    cx.push(s);
    seqsByCtx.set(s.ctx, cx);
    for (const d of s.deps ?? []) {
      const u = usersBySeq.get(d) ?? [];
      u.push(s.id);
      usersBySeq.set(d, u);
    }
  }
  const bracketsByCls = new Map<string, { b: GenBracket; id: string }[]>();
  const bracketByKey = new Map<string, { b: GenBracket; id: string }>();
  const bracketsByCtx = new Map<string, { b: GenBracket; id: string }[]>();
  const bracketById = new Map<string, GenBracket>();
  DATA.brackets.forEach((b, i) => {
    const id = bracketNodeId(b, i);
    bracketById.set(id, b);
    const entry = { b, id };
    const byC = bracketsByCls.get(b.cls) ?? [];
    byC.push(entry);
    bracketsByCls.set(b.cls, byC);
    const byCtx = bracketsByCtx.get(b.ctx) ?? [];
    byCtx.push(entry);
    bracketsByCtx.set(b.ctx, byCtx);
    bracketByKey.set(`${b.ctx}|${b.cls}|${b.observable}`, entry);
  });
  const cardById = new Map(DATA.bridgeCards.map((c) => [c.id, c]));
  const transferById = new Map(DATA.bridgeTransfers.map((t) => [t.id, t]));
  const specById = new Map(DATA.specClaims.map((s) => [s.id, s]));

  idxCache = {
    ctxById,
    clsById,
    seqById,
    childrenByCls,
    rootClsByCtx,
    seqsByCls,
    seqsByCtx,
    usersBySeq,
    bracketsByCls,
    bracketByKey,
    bracketsByCtx,
    bracketById,
    cardById,
    transferById,
    specById,
  };
  return idxCache;
}

/* ─────────────────────────── Tree builder ─────────────────────────── */

interface BucketMeta {
  kind: 'coverage-bucket';
  title: string;
  subtitle: string;
  statusWord: string;
  status: DisplayStatus;
  fields: { label: string; value: string }[];
  related: GenLinkRow[];
  regions: string[];
}

interface BuiltView {
  skeleton: Skeleton;
  order: TreeDatum[];
  index: Map<string, number>;
  buckets: Map<string, BucketMeta>;
  audit: boolean;
}

function buildTree(audit: boolean): { tree: TreeDatum; buckets: Map<string, BucketMeta> } {
  const ix = indexes();
  const buckets = new Map<string, BucketMeta>();
  const activeSequents = audit ? DATA.sequents : DATA.sequents.filter((s) => s.layer === 'substantive');
  const activeSeqSet = new Set(activeSequents.map((s) => s.id));

  /* ── 1 · Assumption Space band (Contexts → Canonical Hasse tree of Moore-closure classes) ── */
  const assumpCtxNodes: TreeDatum[] = DATA.contexts.map((ctx) => {
    const scopeCode = SCOPE_CODE[ctx.scope];
    const makeClsNode = (cls: GenClass): TreeDatum => {
      const kids = (ix.childrenByCls.get(cls.id) ?? []).map(makeClsNode);
      const seqCount = (ix.seqsByCls.get(cls.id) ?? []).filter((s) => activeSeqSet.has(s.id)).length;
      const ownWeight = Math.max(1, Math.min(6, Math.ceil(Math.sqrt(cls.closureSize + 1))));
      const subBits = [
        cls.consistency === 'witnessed' ? 'witnessed' : cls.consistency === 'refuted-inconsistent' ? 'inconsistent' : 'unknown',
        `${cls.closureSize} props`,
      ];
      return {
        id: `gen:r:${cls.id}`,
        label: shortRegionTitle(cls.label),
        sublabel: subBits.join(' · '),
        kind: kids.length ? 'group' : 'leaf',
        status: kids.length ? undefined : regionDisplayStatus(cls),
        cls: 8,
        weight: kids.length ? undefined : ownWeight,
        count: seqCount + kids.reduce((s, k) => s + (k.count ?? 0), 0),
        scope: scopeCode,
        ref: { type: 'gen-region', id: `gen:r:${cls.id}` },
        children: kids.length ? kids : undefined,
      };
    };
    const roots = (ix.rootClsByCtx.get(ctx.id) ?? []).map(makeClsNode);
    const totalSeqs = (ix.seqsByCtx.get(ctx.id) ?? []).filter((s) => activeSeqSet.has(s.id)).length;
    const scopeTag = ctx.instanceName ? `${SCOPE_LABEL[ctx.scope]}: ${ctx.instanceName}` : SCOPE_LABEL[ctx.scope];
    const ctxChildren: TreeDatum[] = roots.length
      ? roots
      : [
          {
            id: `gen:a-empty:${ctx.id}`,
            label: `${ctx.title} (base context)`,
            sublabel: `${ctx.structs.length} structures`,
            kind: 'leaf',
            cls: 8,
            weight: 1,
            count: 0,
            scope: scopeCode,
            ref: { type: 'gen-context', id: `gen:a:${ctx.id}` },
          },
        ];
    return {
      id: `gen:a:${ctx.id}`,
      label: ctx.title,
      sublabel: `${scopeTag} · ${ctx.structs.length} structs`,
      kind: 'group',
      count: totalSeqs,
      scope: scopeCode,
      ref: { type: 'gen-context', id: `gen:a:${ctx.id}` },
      children: ctxChildren,
    };
  });

  /* ── 2 · Theorem Space band (Contexts → Conclusion heads / observables → Sequents) ── */
  const seqsByCtxHead = new Map<string, Map<string, GenSequent[]>>();
  for (const s of activeSequents) {
    let byHead = seqsByCtxHead.get(s.ctx);
    if (!byHead) {
      byHead = new Map();
      seqsByCtxHead.set(s.ctx, byHead);
    }
    const list = byHead.get(s.head) ?? [];
    list.push(s);
    byHead.set(s.head, list);
  }

  const theoremCtxNodes: TreeDatum[] = [];
  for (const ctx of DATA.contexts) {
    const byHead = seqsByCtxHead.get(ctx.id);
    if (!byHead || byHead.size === 0) continue;
    const scopeCode = SCOPE_CODE[ctx.scope];
    const headNodes: TreeDatum[] = [...byHead.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([head, seqs]) => {
        const leaves: TreeDatum[] = seqs
          .sort((a, b) => a.id.localeCompare(b.id))
          .map((s) => ({
            id: `gen:s:${s.id}`,
            label: shortSeqTitle(s),
            sublabel: `${s.role}${s.minimal ? ' · minimal' : ''}${s.layer === 'audit' ? ' · audit' : ''}`,
            kind: 'leaf',
            status: seqDisplayStatus(s),
            cls: s.status === 'disproved' ? 7 : s.layer === 'audit' ? 4 : 1,
            weight: s.role === 'true-ceiling' || s.role === 'false-floor' ? 1.2 : 0.85,
            count: 1,
            scope: scopeCode,
            ref: { type: 'gen-sequent', id: `gen:s:${s.id}` },
          }));
        return {
          id: `gen:h:${ctx.id}:${head}`,
          label: formatHeadLabel(head),
          sublabel: head,
          kind: 'group',
          count: leaves.length,
          scope: scopeCode,
          children: leaves,
        };
      });
    const scopeTag = ctx.instanceName ? `${SCOPE_LABEL[ctx.scope]}: ${ctx.instanceName}` : SCOPE_LABEL[ctx.scope];
    theoremCtxNodes.push({
      id: `gen:t:${ctx.id}`,
      label: ctx.title,
      sublabel: scopeTag,
      kind: 'group',
      count: headNodes.reduce((s, h) => s + (h.count ?? 0), 0),
      scope: scopeCode,
      ref: { type: 'gen-context', id: `gen:a:${ctx.id}` },
      children: headNodes,
    });
  }

  /* ── 3 · Bridge & Sharp Brackets band ── */
  const sealedLeaves: TreeDatum[] = [];
  const openGapLeaves: TreeDatum[] = [];
  const oneSidedByCtx = new Map<string, { upper: { b: GenBracket; id: string }[]; lower: { b: GenBracket; id: string }[] }>();

  DATA.brackets.forEach((b, i) => {
    const id = bracketNodeId(b, i);
    const ctx = ix.ctxById.get(b.ctx);
    const scopeCode = ctx ? SCOPE_CODE[ctx.scope] : 1;
    if (b.status === 'sealed' || b.status === 'open-gap') {
      const leaf: TreeDatum = {
        id,
        label: formatHeadLabel(b.observable),
        sublabel: `${ctx?.title ?? b.ctx} · ${b.lowerCount}L/${b.upperCount}U`,
        kind: 'leaf',
        status: b.status === 'sealed' ? 'verified' : 'in-progress',
        cls: 1,
        weight: b.status === 'sealed' ? 2.5 : 1.5,
        count: b.lowerCount + b.upperCount,
        scope: scopeCode,
        ref: { type: 'gen-bracket', id },
      };
      if (b.status === 'sealed') sealedLeaves.push(leaf);
      else openGapLeaves.push(leaf);
    } else {
      const entry = oneSidedByCtx.get(b.ctx) ?? { upper: [], lower: [] };
      if (b.status === 'lower-only') entry.lower.push({ b, id });
      else entry.upper.push({ b, id });
      oneSidedByCtx.set(b.ctx, entry);
    }
  });

  const oneSidedLeaves: TreeDatum[] = [...oneSidedByCtx.entries()]
    .sort(([, a], [, b]) => b.upper.length + b.lower.length - (a.upper.length + a.lower.length))
    .map(([ctxId, g]) => {
      const ctx = ix.ctxById.get(ctxId);
      const id = `gen:b:onesided:${ctxId}`;
      const total = g.upper.length + g.lower.length;
      const sample = [...g.lower.slice(0, 60), ...g.upper.slice(0, 140)];
      buckets.set(id, {
        kind: 'coverage-bucket',
        title: `${ctx?.title ?? ctxId} · One-sided rate brackets`,
        subtitle: `${g.upper.length} upper-only · ${g.lower.length} lower-only`,
        statusWord: 'One-sided brackets',
        status: 'proved',
        fields: [
          { label: 'Context', value: ctx?.title ?? ctxId },
          { label: 'Upper-only', value: String(g.upper.length) },
          { label: 'Lower-only', value: String(g.lower.length) },
          { label: 'Total', value: String(total) },
        ],
        related: sample.map(({ b }) => ({
          id: `gen:r:${b.cls}`,
          label: `${formatHeadLabel(b.observable)} (${b.status})`,
          sub: shortRegionTitle(ix.clsById.get(b.cls)?.label ?? b.cls),
          status: b.certified ? 'verified' : 'proved',
          refType: 'gen-region',
        })),
        regions: [`gen:a:${ctxId}`, `gen:t:${ctxId}`],
      });
      return {
        id,
        label: ctx?.title ?? ctxId,
        sublabel: `${g.upper.length}U · ${g.lower.length}L`,
        kind: 'leaf',
        status: 'proved',
        cls: 2,
        weight: Math.max(1, Math.min(8, Math.sqrt(total))),
        count: total,
        scope: ctx ? SCOPE_CODE[ctx.scope] : 1,
        ref: { type: 'gen-bridge', id },
      };
    });

  const cardLeaves: TreeDatum[] = DATA.bridgeCards.map((c) => ({
    id: `gen:bcard:${c.id}`,
    label: c.id.replace(/^bridge-/, '').replace(/-/g, ' '),
    sublabel: `${c.status} · ${c.access}`,
    kind: 'leaf',
    status: c.certified ? 'verified' : 'in-progress',
    cls: 1,
    weight: 2,
    count: c.leanDecls.length,
    ref: { type: 'gen-bridge', id: `gen:bcard:${c.id}` },
  }));

  const transferLeaves: TreeDatum[] = DATA.bridgeTransfers.map((t) => ({
    id: `gen:btr:${t.id}`,
    label: t.id.replace(/^transfer-/, '').replace(/-/g, ' '),
    sublabel: `${t.scope || 'transfer'} · ${t.metric}`,
    kind: 'leaf',
    status: t.certified ? 'verified' : 'in-progress',
    cls: 1,
    weight: 2,
    count: 1,
    ref: { type: 'gen-bridge', id: `gen:btr:${t.id}` },
  }));

  const specLeaves: TreeDatum[] = DATA.specClaims.map((s) => ({
    id: `gen:bspec:${s.id}`,
    label: s.id.replace(/-/g, ' '),
    sublabel: `${s.assuranceLevel} · ${s.observable}`,
    kind: 'leaf',
    status: s.certified ? 'verified' : 'in-progress',
    cls: 1,
    weight: 2,
    count: s.leanDecls.length,
    ref: { type: 'gen-bridge', id: `gen:bspec:${s.id}` },
  }));

  /* Bridge testability coverage across all 5,003 bridge regions, grouped by status × context. */
  const covCounts = new Map<string, Map<string, GenClass[]>>();
  for (const cls of DATA.classes) {
    for (const br of cls.bridge) {
      let byCtx = covCounts.get(br.status);
      if (!byCtx) {
        byCtx = new Map();
        covCounts.set(br.status, byCtx);
      }
      const list = byCtx.get(cls.ctx) ?? [];
      list.push(cls);
      byCtx.set(cls.ctx, list);
    }
  }
  const bridgeStatusOrder: [string, DisplayStatus][] = [
    ['white-box-checkable', 'verified'],
    ['black-box-testable', 'proved'],
    ['provably-untestable', 'refuted'],
    ['bridge-open', 'conjectured'],
  ];
  const coverageChildren: TreeDatum[] = bridgeStatusOrder
    .filter(([st]) => covCounts.has(st))
    .map(([st, dispStatus]) => {
      const byCtx = covCounts.get(st)!;
      const leaves: TreeDatum[] = [...byCtx.entries()]
        .sort(([, a], [, b]) => b.length - a.length)
        .map(([ctxId, clss]) => {
          const ctx = ix.ctxById.get(ctxId);
          const id = `gen:bcov:${st}:${ctxId}`;
          const uniq = [...new Map(clss.map((c) => [c.id, c])).values()];
          buckets.set(id, {
            kind: 'coverage-bucket',
            title: `${BRIDGE_STATUS_LABEL[st] ?? st} · ${ctx?.title ?? ctxId}`,
            subtitle: `${clss.length} bridge region entries across ${uniq.length} assumption classes`,
            statusWord: BRIDGE_STATUS_LABEL[st] ?? st,
            status: dispStatus,
            fields: [
              { label: 'Bridge status', value: BRIDGE_STATUS_LABEL[st] ?? st },
              { label: 'Context', value: ctx?.title ?? ctxId },
              { label: 'Region entries', value: String(clss.length) },
              { label: 'Unique classes', value: String(uniq.length) },
            ],
            related: uniq.slice(0, LIST_CAP).map((c) => ({
              id: `gen:r:${c.id}`,
              label: shortRegionTitle(c.label),
              sub: `${c.closureSize} props · ${c.consistency}`,
              status: regionDisplayStatus(c),
              refType: 'gen-region',
            })),
            regions: [`gen:a:${ctxId}`],
          });
          return {
            id,
            label: ctx?.title ?? ctxId,
            sublabel: `${clss.length} entries`,
            kind: 'leaf',
            status: dispStatus,
            cls: 8,
            weight: Math.max(1, Math.min(8, Math.sqrt(clss.length))),
            count: clss.length,
            scope: ctx ? SCOPE_CODE[ctx.scope] : 1,
            ref: { type: 'gen-bridge', id },
          };
        });
      return {
        id: `gen:bcov:${st}`,
        label: BRIDGE_STATUS_LABEL[st] ?? st,
        sublabel: `${leaves.reduce((s, l) => s + (l.count ?? 0), 0)} regions`,
        kind: 'group',
        count: leaves.reduce((s, l) => s + (l.count ?? 0), 0),
        children: leaves,
      };
    });

  const bridgeCardsGroup: TreeDatum[] = [
    ...(sealedLeaves.length
      ? [
          {
            id: 'gen:b:brackets-sealed',
            label: 'Sealed Brackets [L_R = U_R]',
            sublabel: `${sealedLeaves.length} matching upper & lower bounds`,
            kind: 'group' as const,
            count: sealedLeaves.length,
            children: sealedLeaves,
          },
        ]
      : []),
    ...(openGapLeaves.length
      ? [
          {
            id: 'gen:b:brackets-gap',
            label: 'Open-Gap Brackets [L_R < U_R]',
            sublabel: `${openGapLeaves.length} two-sided gaps`,
            kind: 'group' as const,
            count: openGapLeaves.length,
            children: openGapLeaves,
          },
        ]
      : []),
    ...(oneSidedLeaves.length
      ? [
          {
            id: 'gen:b:brackets-onesided',
            label: 'One-Sided Brackets',
            sublabel: `${DATA.summary.sharpBrackets - sealedLeaves.length - openGapLeaves.length} upper/lower-only`,
            kind: 'group' as const,
            count: DATA.summary.sharpBrackets - sealedLeaves.length - openGapLeaves.length,
            children: oneSidedLeaves,
          },
        ]
      : []),
    ...(cardLeaves.length
      ? [
          {
            id: 'gen:b:cards',
            label: 'Bridge Cards',
            sublabel: `${cardLeaves.length} certified testers & distances`,
            kind: 'group' as const,
            count: cardLeaves.length,
            children: cardLeaves,
          },
        ]
      : []),
    ...(transferLeaves.length
      ? [
          {
            id: 'gen:b:transfers',
            label: 'Certified Transfers',
            sublabel: `${transferLeaves.length} stability & near-transfer laws`,
            kind: 'group' as const,
            count: transferLeaves.length,
            children: transferLeaves,
          },
        ]
      : []),
    ...(specLeaves.length
      ? [
          {
            id: 'gen:b:specs',
            label: 'Spec Claims',
            sublabel: `${specLeaves.length} verified certificate specs`,
            kind: 'group' as const,
            count: specLeaves.length,
            children: specLeaves,
          },
        ]
      : []),
    ...(coverageChildren.length
      ? [
          {
            id: 'gen:b:coverage',
            label: 'Bridge Testability',
            sublabel: `${DATA.summary.bridgeRegions.toLocaleString()} region assessments`,
            kind: 'group' as const,
            count: DATA.summary.bridgeRegions,
            children: coverageChildren,
          },
        ]
      : []),
  ];

  const tree: TreeDatum = {
    id: 'root',
    label: 'OpenTheory Generative Atlas',
    kind: 'root',
    children: [
      {
        id: 'assumptions',
        label: 'Assumption Space',
        sublabel: `${DATA.summary.contexts} contexts · ${DATA.summary.closureClasses.toLocaleString()} Moore-closure regions (canonical Hasse nesting)`,
        kind: 'group',
        count: DATA.summary.closureClasses,
        children: assumpCtxNodes,
      },
      {
        id: 'theorems',
        label: 'Theorem Space',
        sublabel: audit
          ? `${DATA.summary.sequents.toLocaleString()} sequents (${DATA.summary.substantiveSequents.toLocaleString()} substantive + ${DATA.summary.auditSequents} audit) · ${DATA.summary.frontierCount.toLocaleString()} frontiers`
          : `${DATA.summary.substantiveSequents.toLocaleString()} substantive sequents · ${DATA.summary.frontierCount.toLocaleString()} frontiers · ${DATA.summary.inheritedCompressed.toLocaleString()} inherited compressed`,
        kind: 'group',
        count: activeSequents.length,
        children: theoremCtxNodes,
      },
      {
        id: 'bridge',
        label: 'Bridge & Sharp Brackets',
        sublabel: `${DATA.summary.sharpBrackets.toLocaleString()} [L_R, U_R] brackets (${DATA.summary.sealedBrackets} sealed) · ${DATA.summary.bridgeRegions.toLocaleString()} bridge assessments`,
        kind: 'group',
        count: DATA.summary.sharpBrackets + DATA.bridgeCards.length + DATA.bridgeTransfers.length + DATA.specClaims.length,
        children: bridgeCardsGroup,
      },
    ],
  };

  return { tree, buckets };
}

/* ─────────────────────────── Skeleton builder ─────────────────────────── */

const viewCache = new Map<boolean, BuiltView>();

function buildView(audit: boolean): BuiltView {
  const hit = viewCache.get(audit);
  if (hit) return hit;

  const { tree, buckets } = buildTree(audit);
  const rects = layout(tree, GEN_SHARES);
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

  /* Global proof-DAG dependency edges for "All dependencies". */
  const deps: number[] = [];
  for (const s of DATA.sequents) {
    const to = index.get(`gen:s:${s.id}`);
    if (to === undefined) continue;
    for (const d of s.deps ?? []) {
      const from = index.get(`gen:s:${d}`);
      if (from !== undefined) deps.push(from, to, 0);
    }
  }

  const skeleton: Skeleton = {
    commit: DATA.commit,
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
    cov: null,
    covAxes: null,
    scope: order.map((d) => d.scope ?? 0),
    genSummary: DATA.summary,
  };

  const built: BuiltView = { skeleton, order, index, buckets, audit };
  viewCache.set(audit, built);
  return built;
}

/* ─────────────────────────── Node details ─────────────────────────── */

function seqLinkRow(s: GenSequent): GenLinkRow {
  return {
    id: `gen:s:${s.id}`,
    label: shortSeqTitle(s),
    sub: `${s.role} · ${formatHeadLabel(s.observable)}`,
    status: seqDisplayStatus(s),
    refType: 'gen-sequent',
  };
}

function regionLinkRow(c: GenClass): GenLinkRow {
  return {
    id: `gen:r:${c.id}`,
    label: shortRegionTitle(c.label),
    sub: `${c.closureSize} props · ${c.consistency}`,
    status: regionDisplayStatus(c),
    refType: 'gen-region',
  };
}

function nodeDetail(d: TreeDatum, built: BuiltView): NodeDetail {
  const ix = indexes();
  const ref = d.ref;
  if (!ref || ref.id !== d.id) return { type: 'group', id: d.id, edges: [], regions: [], related: [] };

  if (ref.type === 'gen-context' && d.id.startsWith('gen:a:')) {
    const ctxId = d.id.slice('gen:a:'.length);
    const ctx = ix.ctxById.get(ctxId);
    if (!ctx) return { type: 'group', id: d.id, edges: [], regions: [], related: [] };
    const seqs = ix.seqsByCtx.get(ctxId) ?? [];
    const subSeqs = seqs.filter((s) => s.layer === 'substantive');
    const audSeqs = seqs.filter((s) => s.layer === 'audit');
    const visibleSeqs = built.audit ? seqs : subSeqs;
    const clss = DATA.classes.filter((c) => c.ctx === ctxId);
    const brs = ix.bracketsByCtx.get(ctxId) ?? [];
    const parents: GenLinkRow[] = ctx.parentIds
      .map((pid) => ix.ctxById.get(pid))
      .filter((p): p is GenContext => Boolean(p))
      .map((p) => ({
        id: `gen:a:${p.id}`,
        label: p.title,
        sub: SCOPE_LABEL[p.scope],
        refType: 'gen-context',
      }));
    const edges: OverlayEdge[] = parents.map((p) => ({ from: p.id, to: d.id, kind: 'specializes' }));
    const regions = [`gen:a:${ctxId}`];
    if (built.index.has(`gen:t:${ctxId}`)) regions.push(`gen:t:${ctxId}`);
    const detail: GenContextDetail = {
      type: 'gen-context',
      id: d.id,
      contextId: ctxId,
      title: ctx.title,
      scope: ctx.scope,
      instanceName: ctx.instanceName,
      description: ctx.description,
      structs: ctx.structs,
      rawStructCount: ctx.rawStructCount,
      parents,
      classCount: clss.length,
      substantiveCount: subSeqs.length,
      auditCount: audSeqs.length,
      bracketCount: brs.length,
      topRegions: clss
        .slice()
        .sort((a, b) => b.sequentIds.length - a.sequentIds.length || b.closureSize - a.closureSize)
        .slice(0, 40)
        .map(regionLinkRow),
      topSequents: visibleSeqs.slice(0, 40).map(seqLinkRow),
      edges,
      regions,
      related: [],
    };
    return detail;
  }

  if (ref.type === 'gen-region' && d.id.startsWith('gen:r:')) {
    const clsId = d.id.slice('gen:r:'.length);
    const cls = ix.clsById.get(clsId);
    if (!cls) return { type: 'group', id: d.id, edges: [], regions: [], related: [] };
    const ctx = ix.ctxById.get(cls.ctx);
    const allSeqs = (ix.seqsByCls.get(clsId) ?? []).filter((s) => built.audit || s.layer === 'substantive');
    const shownSeqs = allSeqs.slice(0, LIST_CAP);
    const childRegions = (ix.childrenByCls.get(clsId) ?? []).map(regionLinkRow);
    const parentCls = cls.parent ? ix.clsById.get(cls.parent) : undefined;
    const brs = ix.bracketsByCls.get(clsId) ?? [];
    const edges: OverlayEdge[] = shownSeqs
      .slice(0, 48)
      .filter((s) => built.index.has(`gen:s:${s.id}`))
      .map((s) => ({ from: d.id, to: `gen:s:${s.id}`, kind: 'assumes' }));
    for (const { id: bid } of brs.slice(0, 12)) {
      if (built.index.has(bid)) edges.push({ from: d.id, to: bid, kind: 'assumes' });
    }
    const detail: GenRegionDetail = {
      type: 'gen-region',
      id: d.id,
      classId: clsId,
      contextId: cls.ctx,
      contextTitle: ctx?.title ?? cls.ctx,
      contextNodeId: `gen:a:${cls.ctx}`,
      scope: ctx?.scope ?? 'core_general_dl',
      instanceName: ctx?.instanceName ?? null,
      label: cls.label,
      closureSize: cls.closureSize,
      consistency: cls.consistency,
      consistencyLean: cls.consistencyLean,
      consistencyUrl: leanGitHubUrl(cls.consistencyFile, cls.consistencyLine),
      parentRegion: parentCls ? regionLinkRow(parentCls) : null,
      childRegions,
      bridge: cls.bridge,
      brackets: brs.slice(0, 40).map(({ b, id }) => ({
        id: built.index.has(id) ? id : '',
        observable: formatHeadLabel(b.observable),
        status: b.status,
        sealedRate: b.sealedRate,
        lower: b.lower,
        upper: b.upper,
        lowerCount: b.lowerCount,
        upperCount: b.upperCount,
      })),
      sequents: shownSeqs.map(seqLinkRow),
      sequentsTotal: allSeqs.length,
      edges,
      regions: [d.id],
      related: shownSeqs.map((s) => `gen:s:${s.id}`),
    };
    return detail;
  }

  if (ref.type === 'gen-sequent' && d.id.startsWith('gen:s:')) {
    const seqId = d.id.slice('gen:s:'.length);
    const s = ix.seqById.get(seqId);
    if (!s) return { type: 'group', id: d.id, edges: [], regions: [], related: [] };
    const ctx = ix.ctxById.get(s.ctx);
    const cls = ix.clsById.get(s.cls);
    const [premRaw, conclRaw] = s.label.split(' ⊢ ');
    const premises = premRaw && premRaw !== '∅' ? premRaw.split(', ').filter(Boolean) : [];
    const conclusion = conclRaw ?? s.label;
    const depSeqs = (s.deps ?? []).map((id) => ix.seqById.get(id)).filter((x): x is GenSequent => Boolean(x));
    const userSeqs = (ix.usersBySeq.get(s.id) ?? []).map((id) => ix.seqById.get(id)).filter((x): x is GenSequent => Boolean(x));
    const transferRows: GenLinkRow[] = (s.transfers ?? [])
      .map((tid) => ix.transferById.get(tid))
      .filter((t): t is GenBridgeTransfer => Boolean(t))
      .map((t) => ({
        id: `gen:btr:${t.id}`,
        label: t.id,
        sub: t.metric,
        status: t.certified ? 'verified' : 'in-progress',
        refType: 'gen-bridge',
      }));
    const brHit = ix.bracketByKey.get(`${s.ctx}|${s.cls}|${s.observable}`);
    const regionNodeId = `gen:r:${s.cls}`;
    const edges: OverlayEdge[] = [];
    if (built.index.has(regionNodeId)) edges.push({ from: regionNodeId, to: d.id, kind: 'assumes' });
    for (const dep of depSeqs) if (built.index.has(`gen:s:${dep.id}`)) edges.push({ from: `gen:s:${dep.id}`, to: d.id, kind: 'depends' });
    for (const u of userSeqs) if (built.index.has(`gen:s:${u.id}`)) edges.push({ from: d.id, to: `gen:s:${u.id}`, kind: 'depends' });
    for (const tr of transferRows) if (built.index.has(tr.id)) edges.push({ from: d.id, to: tr.id, kind: 'generalizes' });
    if (brHit && built.index.has(brHit.id)) edges.push({ from: d.id, to: brHit.id, kind: 'generalizes' });

    const detail: GenSequentDetail = {
      type: 'gen-sequent',
      id: d.id,
      sequentId: s.id,
      contextId: s.ctx,
      contextTitle: ctx?.title ?? s.ctx,
      contextNodeId: `gen:a:${s.ctx}`,
      regionId: regionNodeId,
      regionLabel: cls?.label ?? s.cls,
      scope: ctx?.scope ?? 'core_general_dl',
      instanceName: ctx?.instanceName ?? null,
      label: s.label,
      premises,
      conclusion,
      observable: formatHeadLabel(s.observable),
      head: s.head,
      rawStatus: s.status,
      status: seqDisplayStatus(s),
      statusWord: seqStatusWord(s),
      tier: s.tier,
      layer: s.layer,
      role: s.role,
      certified: s.certified,
      minimal: s.minimal,
      nonvacKernel: s.nonvacKernel,
      proofKind: s.proofKind,
      leanDecl: s.leanDecl,
      leanUrl: leanGitHubUrl(s.leanFile, s.leanLine),
      steps: s.steps?.map((decl) => ({ decl })),
      axioms: s.axioms,
      bracket: brHit
        ? {
            id: built.index.has(brHit.id) ? brHit.id : '',
            status: brHit.b.status,
            sealedRate: brHit.b.sealedRate,
            lower: brHit.b.lower,
            upper: brHit.b.upper,
            lowerCount: brHit.b.lowerCount,
            upperCount: brHit.b.upperCount,
          }
        : null,
      deps: depSeqs.map(seqLinkRow),
      users: userSeqs.map(seqLinkRow),
      transfers: transferRows,
      edges,
      regions: built.index.has(regionNodeId) ? [regionNodeId] : [],
      related: [...depSeqs.map((x) => `gen:s:${x.id}`), ...userSeqs.map((x) => `gen:s:${x.id}`)],
    };
    return detail;
  }

  if (ref.type === 'gen-bracket') {
    const b = ix.bracketById.get(d.id);
    if (!b) return { type: 'group', id: d.id, edges: [], regions: [], related: [] };
    const ctx = ix.ctxById.get(b.ctx);
    const cls = ix.clsById.get(b.cls);
    const regionNodeId = `gen:r:${b.cls}`;
    const uSeq = b.upperSeqId ? ix.seqById.get(b.upperSeqId) : undefined;
    const lSeq = b.lowerSeqId ? ix.seqById.get(b.lowerSeqId) : undefined;
    const edges: OverlayEdge[] = [];
    if (built.index.has(regionNodeId)) edges.push({ from: regionNodeId, to: d.id, kind: 'assumes' });
    if (uSeq && built.index.has(`gen:s:${uSeq.id}`)) edges.push({ from: `gen:s:${uSeq.id}`, to: d.id, kind: 'depends' });
    if (lSeq && built.index.has(`gen:s:${lSeq.id}`)) edges.push({ from: `gen:s:${lSeq.id}`, to: d.id, kind: 'depends' });
    const detail: GenBracketDetail = {
      type: 'gen-bracket',
      id: d.id,
      contextId: b.ctx,
      contextTitle: ctx?.title ?? b.ctx,
      contextNodeId: `gen:a:${b.ctx}`,
      regionId: regionNodeId,
      regionLabel: cls?.label ?? b.cls,
      scope: ctx?.scope ?? 'core_general_dl',
      observable: formatHeadLabel(b.observable),
      bracketStatus: BRACKET_STATUS_LABEL[b.status] ?? b.status,
      sealedRate: b.sealedRate,
      lower: b.lower,
      upper: b.upper,
      lowerCount: b.lowerCount,
      upperCount: b.upperCount,
      certified: b.certified,
      upperSeq: uSeq ? seqLinkRow(uSeq) : null,
      lowerSeq: lSeq ? seqLinkRow(lSeq) : null,
      edges,
      regions: built.index.has(regionNodeId) ? [regionNodeId] : [],
      related: [uSeq ? `gen:s:${uSeq.id}` : '', lSeq ? `gen:s:${lSeq.id}` : ''].filter(Boolean),
    };
    return detail;
  }

  if (ref.type === 'gen-bridge') {
    const bucket = built.buckets.get(d.id);
    if (bucket) {
      const detail: GenBridgeDetail = {
        type: 'gen-bridge',
        id: d.id,
        kind: 'coverage-bucket',
        title: bucket.title,
        subtitle: bucket.subtitle,
        statusWord: bucket.statusWord,
        status: bucket.status,
        certified: bucket.status === 'verified',
        fields: bucket.fields,
        relatedNodes: bucket.related,
        edges: [],
        regions: bucket.regions.filter((r) => built.index.has(r)),
        related: [],
      };
      return detail;
    }
    if (d.id.startsWith('gen:bcard:')) {
      const c = ix.cardById.get(d.id.slice('gen:bcard:'.length));
      if (c) {
        const detail: GenBridgeDetail = {
          type: 'gen-bridge',
          id: d.id,
          kind: 'bridge-card',
          title: c.id,
          subtitle: c.notes,
          statusWord: c.certified ? 'Lean-certified Bridge Card' : 'Bridge Card',
          status: c.certified ? 'verified' : 'in-progress',
          certified: c.certified,
          leanDecl: c.leanDecls[0],
          leanUrl: leanGitHubUrl(c.leanFile, c.leanLine),
          fields: [
            { label: 'Status', value: BRIDGE_STATUS_LABEL[c.status] ?? c.status },
            ...(c.access ? [{ label: 'Access', value: c.access }] : []),
            ...(c.metric ? [{ label: 'Metric', value: c.metric }] : []),
            ...(c.constSummary ? [{ label: 'Constant', value: c.constSummary }] : []),
            ...(c.leanDecls.length ? [{ label: 'Lean decls', value: c.leanDecls.join(', ') }] : []),
          ],
          relatedNodes: [],
          edges: [],
          regions: [],
          related: [],
        };
        return detail;
      }
    }
    if (d.id.startsWith('gen:btr:')) {
      const t = ix.transferById.get(d.id.slice('gen:btr:'.length));
      if (t) {
        const seq = t.sequentId ? ix.seqById.get(t.sequentId) : undefined;
        const edges: OverlayEdge[] = [];
        if (seq && built.index.has(`gen:s:${seq.id}`)) edges.push({ from: `gen:s:${seq.id}`, to: d.id, kind: 'depends' });
        const detail: GenBridgeDetail = {
          type: 'gen-bridge',
          id: d.id,
          kind: 'bridge-transfer',
          title: t.id,
          subtitle: t.targetClass,
          statusWord: t.certified ? 'Lean-certified Transfer' : 'Bridge Transfer',
          status: t.certified ? 'verified' : 'in-progress',
          certified: t.certified,
          leanDecl: t.leanDecl ?? undefined,
          leanUrl: leanGitHubUrl(t.leanFile, t.leanLine),
          fields: [
            ...(t.scope ? [{ label: 'Scope', value: t.scope }] : []),
            ...(t.metric ? [{ label: 'Metric', value: t.metric }] : []),
            ...(t.penalty ? [{ label: 'Penalty', value: t.penalty }] : []),
          ],
          relatedNodes: seq ? [seqLinkRow(seq)] : [],
          edges,
          regions: seq && built.index.has(`gen:r:${seq.cls}`) ? [`gen:r:${seq.cls}`] : [],
          related: seq ? [`gen:s:${seq.id}`] : [],
        };
        return detail;
      }
    }
    if (d.id.startsWith('gen:bspec:')) {
      const s = ix.specById.get(d.id.slice('gen:bspec:'.length));
      if (s) {
        const seqs = s.sequentIds.map((id) => ix.seqById.get(id)).filter((x): x is GenSequent => Boolean(x));
        const edges: OverlayEdge[] = seqs
          .filter((x) => built.index.has(`gen:s:${x.id}`))
          .map((x) => ({ from: `gen:s:${x.id}`, to: d.id, kind: 'depends' }));
        const detail: GenBridgeDetail = {
          type: 'gen-bridge',
          id: d.id,
          kind: 'spec-claim',
          title: s.id,
          subtitle: `${s.observable} (${s.domain})`,
          statusWord: s.certified ? 'Lean-certified Spec Claim' : 'Spec Claim',
          status: s.certified ? 'verified' : 'in-progress',
          certified: s.certified,
          leanDecl: s.leanDecls[0],
          leanUrl: leanGitHubUrl(s.leanFile, s.leanLine),
          fields: [
            { label: 'Assurance', value: s.assuranceLevel },
            { label: 'Region Lean', value: s.regionLean },
            { label: 'Observable', value: s.observable },
            ...(s.leanDecls.length ? [{ label: 'Lean decls', value: s.leanDecls.join(', ') }] : []),
          ],
          relatedNodes: seqs.map(seqLinkRow),
          edges,
          regions: [],
          related: seqs.map((x) => `gen:s:${x.id}`),
        };
        return detail;
      }
    }
  }

  return { type: 'group', id: d.id, edges: [], regions: [], related: [] };
}

/* ─────────────────────────── Public API ─────────────────────────── */

export function generativeSkeleton(audit = false): Skeleton {
  return buildView(audit).skeleton;
}

export function generativeChunkCount(audit = false): number {
  return Math.ceil(buildView(audit).skeleton.n / CHUNK);
}

export function generativeChunk(k: number, audit = false): NodeDetail[] {
  const built = buildView(audit);
  return built.order.slice(k * CHUNK, (k + 1) * CHUNK).map((d) => nodeDetail(d, built));
}

export function generativeSearchIndex(audit = false): SearchRow[] {
  const built = buildView(audit);
  const ix = indexes();
  const rows: SearchRow[] = [];
  const seen = new Set<string>();
  for (const d of built.order) {
    if (!d.ref || d.ref.id !== d.id || seen.has(d.id)) continue;
    seen.add(d.id);
    const refCode = REF_CODES.indexOf(d.ref.type);
    const stCode = d.status ? STATUS_CODES.indexOf(d.status) : -1;
    let meta = d.sublabel ?? d.id;
    if (d.ref.type === 'gen-sequent') {
      const s = ix.seqById.get(d.id.slice('gen:s:'.length));
      if (s) meta = `${s.leanDecl ?? s.id} · ${ix.ctxById.get(s.ctx)?.title ?? s.ctx}`;
    } else if (d.ref.type === 'gen-region') {
      const c = ix.clsById.get(d.id.slice('gen:r:'.length));
      if (c) meta = `${ix.ctxById.get(c.ctx)?.title ?? c.ctx} · ${c.consistency}`;
    } else if (d.ref.type === 'gen-context') {
      const ctx = ix.ctxById.get(d.id.slice('gen:a:'.length));
      if (ctx) meta = `${ctx.id} · ${SCOPE_LABEL[ctx.scope]}`;
    }
    rows.push([d.label, d.id, refCode, stCode, meta]);
  }
  return rows;
}
