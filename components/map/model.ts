import { BASE_PATH } from '@/lib/site';
import type { DisplayStatus } from '@/lib/registry';
import type { NodeDetail, SearchRow, Selection, Skeleton } from '@/lib/mapdata';

/**
 * The browser's side of the map: the skeleton (every node's rectangle, status and label, in
 * tree preorder) and caches for what is fetched on demand. Nothing here knows the registry.
 *
 * Preorder makes every subtree a contiguous index range [i, end[i]): "is b inside a" is two
 * comparisons, and lighting a region is marking a range.
 */

export type MapMode = 'generative' | 'generative-audit' | 'curated';

export const STATUS_CODES: DisplayStatus[] = ['unexplored', 'conjectured', 'in-progress', 'proved', 'verified', 'refuted', 'definition'];
export const REF_CODES = ['', 'assumption', 'result', 'pillar', 'gen-context', 'gen-region', 'gen-sequent', 'gen-bracket', 'gen-bridge'] as const;
export const KIND = { root: 0, group: 1, leaf: 2, empty: 3 } as const;

export class MapModel {
  readonly mode: MapMode;
  readonly sk: Skeleton;
  readonly n: number;
  /** Subtree end (exclusive) of each node. */
  readonly end: Int32Array;
  /** Band (depth-1 ancestor) of each node: its id, e.g. 'assumptions', 'theorems', 'bridge'. */
  readonly band: string[];
  private byId: Map<string, number>;

  constructor(sk: Skeleton, mode: MapMode = 'curated') {
    this.mode = mode;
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

function skeletonUrl(mode: MapMode): string {
  if (mode === 'generative') return `${BASE_PATH}/api/map/generative/skeleton`;
  if (mode === 'generative-audit') return `${BASE_PATH}/api/map/generative/audit-skeleton`;
  return `${BASE_PATH}/api/map/skeleton`;
}

function chunkUrl(mode: MapMode, k: number): string {
  if (mode === 'generative') return `${BASE_PATH}/api/map/generative/chunk/${k}`;
  if (mode === 'generative-audit') return `${BASE_PATH}/api/map/generative/audit-chunk/${k}`;
  return `${BASE_PATH}/api/map/chunk/${k}`;
}

function searchUrl(mode: MapMode): string {
  if (mode === 'generative') return `${BASE_PATH}/api/map/generative/search`;
  if (mode === 'generative-audit') return `${BASE_PATH}/api/map/generative/audit-search`;
  return `${BASE_PATH}/api/map/search`;
}

const skeletonPromises = new Map<MapMode, Promise<MapModel>>();
export function loadMap(mode: MapMode = 'curated'): Promise<MapModel> {
  let p = skeletonPromises.get(mode);
  if (!p) {
    p = fetch(skeletonUrl(mode))
      .then((r) => r.json() as Promise<Skeleton>)
      .then((sk) => new MapModel(sk, mode));
    skeletonPromises.set(mode, p);
  }
  return p;
}

const chunks = new Map<string, Promise<NodeDetail[]>>();
/** Detail of node i: its chunk is fetched once and kept. */
export function loadDetail(model: MapModel, i: number): Promise<NodeDetail> {
  const k = Math.floor(i / model.sk.chunk);
  const key = `${model.mode}:${k}`;
  let c = chunks.get(key);
  if (!c) {
    c = fetch(chunkUrl(model.mode, k)).then((r) => r.json() as Promise<NodeDetail[]>);
    chunks.set(key, c);
  }
  return c.then((rows) => rows[i - k * model.sk.chunk]);
}

const searchPromises = new Map<MapMode, Promise<SearchRow[]>>();
export function loadSearch(mode: MapMode = 'curated'): Promise<SearchRow[]> {
  let p = searchPromises.get(mode);
  if (!p) {
    p = fetch(searchUrl(mode)).then((r) => r.json() as Promise<SearchRow[]>);
    searchPromises.set(mode, p);
  }
  return p;
}
