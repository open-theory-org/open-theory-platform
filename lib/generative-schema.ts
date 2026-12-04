/**
 * Schema for the Lean-certified Generative Atlas dataset (`content/generative-atlas.json`),
 * projected by `scripts/sync-atlas.mjs` from `open-theory-org/open-theory/atlas/views/*.json`.
 *
 * The platform NEVER computes verification statuses, axioms, or frontier classifications —
 * every certified field below comes straight from Lean's `tools/generative/CertifyGraph.lean`.
 */

export type GenScope = 'core_general_dl' | 'task_instance' | 'm1_frozen_logic';

export interface GenBridgeEntry {
  access: string;
  status: string;
  metric?: string;
}

export interface GenContext {
  id: string;
  title: string;
  scope: GenScope;
  instanceName: string | null;
  description: string;
  parentIds: string[];
  structs: string[];
  rawStructCount: number;
}

export interface GenClass {
  id: string;
  ctx: string;
  parent: string | null;
  label: string;
  closureSize: number;
  consistency: 'witnessed' | 'refuted-inconsistent' | 'unknown';
  consistencyLean: string | null;
  consistencyFile?: string;
  consistencyLine?: number;
  sequentIds: string[];
  bridge: GenBridgeEntry[];
}

export interface GenSequent {
  id: string;
  ctx: string;
  cls: string;
  head: string;
  observable: string;
  label: string;
  status: string;
  tier: string;
  layer: 'substantive' | 'audit';
  role: string;
  certified: boolean;
  minimal: boolean;
  nonvacKernel: boolean;
  proofKind: string | null;
  leanDecl: string | null;
  leanFile?: string;
  leanLine?: number;
  steps?: string[];
  axioms: string[];
  transfers?: string[];
  deps?: string[];
}

export interface GenBracket {
  ctx: string;
  cls: string;
  observable: string;
  status: string;
  sealedRate: string | null;
  upper: string | null;
  lower: string | null;
  upperSeqId: string | null;
  lowerSeqId: string | null;
  upperCount: number;
  lowerCount: number;
  certified: boolean;
}

export interface GenBridgeCard {
  id: string;
  status: string;
  access: string;
  metric: string;
  notes: string;
  constSummary: string;
  leanDecls: string[];
  leanFile?: string;
  leanLine?: number;
  certified: boolean;
}

export interface GenBridgeTransfer {
  id: string;
  sequentId: string | null;
  metric: string;
  scope: string;
  targetClass: string;
  penalty: string;
  leanDecl: string | null;
  leanFile?: string;
  leanLine?: number;
  certified: boolean;
}

export interface GenSpecClaim {
  id: string;
  observable: string;
  domain: string;
  assuranceLevel: string;
  regionLean: string;
  sequentIds: string[];
  leanDecls: string[];
  leanFile?: string;
  leanLine?: number;
  certified: boolean;
}

export interface GenScopeCounts {
  contexts: number;
  sequents: number;
  substantive: number;
  audit: number;
}

export interface GenerativeSummary {
  contexts: number;
  closureClasses: number;
  sequents: number;
  substantiveSequents: number;
  auditSequents: number;
  trueCeiling: number;
  falseFloor: number;
  openFrontier: number;
  inheritedTrue: number;
  nonvacuityKernelCertified: number;
  provedSubsetMinimal: number;
  frontierCount: number;
  frontierGridCells: number;
  inheritedCompressed: number;
  sharpBrackets: number;
  sealedBrackets: number;
  openGapBrackets: number;
  bridgeRegions: number;
  bridgeCounts: {
    whiteBoxCheckable: number;
    blackBoxTestable: number;
    provablyUntestable: number;
    bridgeOpen: number;
    certifiedTransfers: number;
    certifiedBridgeCards: number;
    certifiedSpecClaims: number;
  };
  missingMinimalityQueue: number;
  missingWitnessQueue: number;
  scopeBreakdown: Record<string, GenScopeCounts>;
}

export interface GenerativeAtlasFile {
  schema: 'opentheory.generative/v1';
  source: string;
  commit: string;
  committedAt: string;
  summary: GenerativeSummary;
  contexts: GenContext[];
  classes: GenClass[];
  sequents: GenSequent[];
  brackets: GenBracket[];
  bridgeCards: GenBridgeCard[];
  bridgeTransfers: GenBridgeTransfer[];
  specClaims: GenSpecClaim[];
}
