import { hierarchy, treemap, treemapDice, treemapSlice, treemapSquarify, type HierarchyNode, type HierarchyRectangularNode } from 'd3-hierarchy';
import type { TreeDatum } from './trees';

/**
 * World layout of the map, computed once on the server (lib/mapdata.ts) and shipped as numbers.
 * The browser never lays out the tree: it only moves a camera over these rectangles.
 */

export const W = 1600;
export const H = 880;
/**
 * Share of the world height each band gets, whatever its number of leaves. The bands are the core
 * atlas's three parts: assumption space, theorem space and bridge. Each ends with its Foundations
 * and its blueprint entries with no card yet. A band missing from this table still gets a small
 * share, never zero height.
 */
const SHARES: Record<string, number> = { assumptions: 0.44, theorems: 0.32, bridge: 0.24 };
const OTHER_SHARE = 0.06;

/**
 * Header band of a group of size w × h, in world units: proportional to the box (as in the
 * structure-ui map), capped near the top. Every level keeps room for its children, so even the
 * smallest groups are drawn as their parts at every zoom. Shared by layout, drawing and hit tests.
 */
export function strip(depth: number, w = Infinity, h = Infinity) {
  if (depth === 0) return 0;
  // Bands (assumptions, theorems, library) are large: a fixed title band.
  if (depth === 1) return Math.min(34, h * 0.4);
  const prop = Math.min(w, h * 1.6) * 0.08;
  // Cards (axes, T1–T6, chapters) and the blocks inside them keep a band their name can be read
  // in at the fitted zoom, within a share of their height; deeper blocks are proportional.
  if (depth === 2) return Math.min(30, Math.max(22, prop), h * 0.28);
  if (depth === 3) return Math.min(24, Math.max(15, prop), h * 0.24);
  return Math.min(20, prop);
}
const inner = (w: number, h: number) => Math.min(w, h) * 0.006;
const outer = (w: number, h: number) => Math.min(w, h) * 0.004;

type Cell = HierarchyRectangularNode<TreeDatum>;

const squarify = treemapSquarify.ratio(1.3);
/** A theorem-space card whose children are its modalities ('T1.upper', 'T1.lower', 'T1.universal'). */
const modalCard = (node: HierarchyNode<TreeDatum>) =>
  node.parent?.data.id === 'theorems' && !!node.children?.length && node.children.every((c) => c.data.id.startsWith(node.data.id + '.'));

/** Each modality row gets at least this share of its quantity column, so a gap ("No theorem yet") stays readable. */
const MIN_ROW = 0.2;

/** Give every child at least `min` of the node's value, taking it proportionally from the larger children. */
function floorShares(node: HierarchyNode<TreeDatum>, min: number) {
  const kids = node.children ?? [];
  const total = node.value ?? 0;
  const floor = total * min;
  const small = kids.filter((c) => (c.value ?? 0) < floor);
  if (!small.length || small.length * floor >= total) return;
  const bigTotal = kids.reduce((s, c) => s + ((c.value ?? 0) >= floor ? (c.value ?? 0) : 0), 0);
  const rest = total - floor * small.length;
  kids.forEach((c) => {
    const v = c.value || 1e-9;
    const target = v < floor ? floor : (v * rest) / bigTotal;
    const f = target / v;
    // d3 types `value` as read-only, but rescaling it after sum() is the supported way to reweight.
    c.each((n) => {
      (n as { value?: number }).value = (n.value ?? 0) * f;
    });
  });
}

function tile(node: Cell, x0: number, y0: number, x1: number, y1: number) {
  if (node.depth === 0) return treemapSlice(node, x0, y0, x1, y1); // bands stacked top to bottom
  if (node.data.id === 'theorems' && node.children?.every((c) => /^T\d+$/.test(c.data.id))) return treemapDice(node, x0, y0, x1, y1); // curated quantities as columns
  if (modalCard(node)) return treemapSlice(node, x0, y0, x1, y1); // modalities as rows: a quantity × modality grid
  return squarify(node, x0, y0, x1, y1);
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Rectangle of every node of the tree, by id. */
export function layout(tree: TreeDatum, shares: Record<string, number> = SHARES): Map<string, Rect> {
  const root = hierarchy(tree)
    .sum((d) => (d.children?.length ? 0 : (d.weight ?? 1)))
    // Keep the authored order of curated bands, cards and modality rows; sort generative cards and deeper levels by size.
    .sort((a, b) => {
      if (a.depth <= 1) return 0;
      if (a.depth === 2 && !a.data.id.startsWith('gen:')) return 0;
      if (a.parent?.parent?.data.id === 'theorems' && !a.data.id.startsWith('gen:')) return 0;
      return (b.value ?? 0) - (a.value ?? 0);
    });
  const total = root.value ?? 1;
  const share = (id: string) => shares[id] ?? OTHER_SHARE;
  const used = root.children?.reduce((s, b) => s + share(b.data.id), 0) || 1;
  root.children?.forEach((band) => {
    const k = ((share(band.data.id) / used) * total) / (band.value || 1);
    // d3 types `value` as read-only, but rescaling it after sum() is the supported way to reweight.
    band.each((n) => {
      (n as { value?: number }).value = (n.value ?? 0) * k;
    });
  });
  root.each((n) => {
    if (modalCard(n)) floorShares(n, MIN_ROW);
  });
  // Padding scales with the box, so every level keeps room for its children (see strip).
  const dims = (n: Cell) => [n.x1 - n.x0, n.y1 - n.y0] as const;
  treemap<TreeDatum>()
    .size([W, H])
    .tile(tile)
    .paddingTop((n) => strip(n.depth, ...dims(n)))
    .paddingRight((n) => (n.depth <= 1 ? 0 : outer(...dims(n))))
    .paddingBottom((n) => (n.depth <= 1 ? 0 : outer(...dims(n))))
    .paddingLeft((n) => (n.depth <= 1 ? 0 : outer(...dims(n))))
    // Wide gutters between the bands; proportional inside them.
    .paddingInner((n) => (n.depth === 0 ? 24 : Math.max(n.depth === 1 ? 6 : 0, inner(...dims(n)))))
    .round(false)(root);
  const out = new Map<string, Rect>();
  (root as Cell).each((n) => out.set(n.data.id, { x0: n.x0, y0: n.y0, x1: n.x1, y1: n.y1 }));
  return out;
}
