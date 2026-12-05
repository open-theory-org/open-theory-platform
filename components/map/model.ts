import { BASE_PATH } from '@/lib/site';
import type { DisplayStatus } from '@/lib/registry';
import type { NodeDetail, SearchRow, Selection, Skeleton } from '@/lib/mapdata';
import type { ExplorerPayload } from '@/lib/unified6axis';

/**
 * The browser's side of the map: the skeleton (every node's rectangle, status and label, in
 * tree preorder) and caches for what is fetched on demand. Nothing here knows the registry.
 *
 * Preorder makes every subtree a contiguous index range [i, end[i]): "is b inside a" is two
 * comparisons, and lighting a region is marking a range.
 */

export const STATUS_CODES: DisplayStatus[] = ['unexplored', 'conjectured', 'in-progress', 'proved', 'verified', 'refuted', 'definition'];
export const REF_CODES = ['', 'assumption', 'result', 'pillar', 'lean6', 'open-frontier'] as const;
export const KIND = { root: 0, group: 1, leaf: 2, empty: 3 } as const;

export class MapModel {
  readonly sk: Skeleton;
  readonly n: number;
  /** Subtree end (exclusive) of each node. */
  readonly end: Int32Array;
  /** Band (depth-1 ancestor) of each node: its id, e.g. 'assumptions', 'theorems', 'library'. */
  readonly band: string[];
  private byId: Map<string, number>;

  constructor(sk: Skeleton) {
    this.sk = sk;
    this.n = sk.n;
    this.byId = new Map(sk.id.map((id, i) => [id, i]));
    const end = new Int32Array(sk.n);
    for (let i = sk.n - 1; i >= 0; i--) {
      end[i] = Math.max(end[i], i + 1);
      const p = sk.parent[i];
      if (p >= 0) end[p] = Math.max(end[p], end[i]);
    }
    this.end = end;
    const band: string[] = new Array(sk.n).fill('');
    for (let i = 0; i < sk.n; i++) band[i] = sk.depth[i] === 1 ? sk.id[i] : sk.depth[i] > 1 ? band[sk.parent[i]] : '';
    this.band = band;
  }

  index(id: string): number | undefined {
    return this.byId.get(id);
  }
  x0 = (i: number) => this.sk.rect[4 * i];
  y0 = (i: number) => this.sk.rect[4 * i + 1];
  x1 = (i: number) => this.sk.rect[4 * i + 2];
  y1 = (i: number) => this.sk.rect[4 * i + 3];
  hasChildren = (i: number) => this.end[i] > i + 1;
  /** Children of i, in order. */
  children(i: number): number[] {
    const out: number[] = [];
    for (let c = i + 1; c < this.end[i]; c = this.end[c]) out.push(c);
    return out;
  }
  childCount(i: number): number {
    let k = 0;
    for (let c = i + 1; c < this.end[i]; c = this.end[c]) k++;
    return k;
  }
  contains(a: number, b: number) {
    return a <= b && b < this.end[a];
  }
  status(i: number): DisplayStatus | null {
    const s = this.sk.status[i];
    return s >= 0 ? STATUS_CODES[s] : null;
  }
  /** What a click on node i selects, if anything. */
  ref(i: number): Selection | null {
    const t = this.sk.refType[i];
    if (!t) return null;
    return { type: REF_CODES[t] as Selection['type'], id: this.sk.refId[i] || this.sk.id[i] };
  }
  /** Labels from the band down to i, e.g. "Task structure › Morphism › Additive morphism". */
  trail(i: number): string[] {
    const out: string[] = [];
    for (let c = i; c >= 0 && this.sk.depth[c] >= 2; c = this.sk.parent[c]) out.unshift(this.sk.label[c]);
    return out;
  }
}

/* ─────────────────────────────── Fetching ─────────────────────────────── */

let skeletonPromise: Promise<MapModel> | null = null;
export function loadMap(): Promise<MapModel> {
  skeletonPromise ??= fetch(`${BASE_PATH}/api/map/skeleton`)
    .then((r) => r.json() as Promise<Skeleton>)
    .then((sk) => new MapModel(sk));
  return skeletonPromise;
}

const chunks = new Map<number, Promise<NodeDetail[]>>();
/** Detail of node i: its chunk is fetched once and kept. */
export function loadDetail(model: MapModel, i: number): Promise<NodeDetail> {
  const k = Math.floor(i / model.sk.chunk);
  let c = chunks.get(k);
  if (!c) {
    c = fetch(`${BASE_PATH}/api/map/chunk/${k}`).then((r) => r.json() as Promise<NodeDetail[]>);
    chunks.set(k, c);
  }
  return c.then((rows) => rows[i - k * model.sk.chunk]);
}

let searchPromise: Promise<SearchRow[]> | null = null;
export function loadSearch(): Promise<SearchRow[]> {
  searchPromise ??= fetch(`${BASE_PATH}/api/map/search`).then((r) => r.json() as Promise<SearchRow[]>);
  return searchPromise;
}

let explorerPromise: Promise<ExplorerPayload> | null = null;
export function loadExplorer(): Promise<ExplorerPayload> {
  explorerPromise ??= fetch(`${BASE_PATH}/api/map/explorer`).then((r) => r.json() as Promise<ExplorerPayload>);
  return explorerPromise;
}
