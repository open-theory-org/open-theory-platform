import { hierarchy, treemap, treemapDice, treemapSlice, treemapSquarify, type HierarchyRectangularNode } from 'd3-hierarchy';
import type { TreeDatum } from './trees';

/**
 * World layout of the map, computed once on the server (lib/mapdata.ts) and shipped as numbers.
 * The browser never lays out the tree: it only moves a camera over these rectangles.
 */

export const W = 1600;
export const H = 820;
/** Share of the world height each band gets, whatever its number of leaves. */
const SHARES: Record<string, number> = { assumptions: 0.44, theorems: 0.24, library: 0.32 };

/**
 * Header strip height of a group of height `h`, in world units: a fixed size near the top, but
 * never more than a fifth of the group. Deep groups are tiny in world units; a fixed strip would
 * eat their whole box and leave no area for what is inside, however far you zoom.
 */
export function strip(depth: number, h = Infinity) {
  const base = depth === 0 ? 0 : depth === 1 ? 36 : depth === 2 ? 28 : depth === 3 ? 20 : 16;
  return Math.min(base, h * 0.2);
}

type Cell = HierarchyRectangularNode<TreeDatum>;

const squarify = treemapSquarify.ratio(1.3);
function tile(node: Cell, x0: number, y0: number, x1: number, y1: number) {
  if (node.depth === 0) return treemapSlice(node, x0, y0, x1, y1); // bands stacked top to bottom
  if (node.data.id === 'theorems') return treemapDice(node, x0, y0, x1, y1); // T1–T6 as columns
  return squarify(node, x0, y0, x1, y1);
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Rectangle of every node of the tree, by id. */
export function layout(tree: TreeDatum): Map<string, Rect> {
  const root = hierarchy(tree)
    .sum((d) => (d.children?.length ? 0 : (d.weight ?? 1)))
    // Keep the authored order of bands, axes and families; sort deeper levels by size.
    .sort((a, b) => (a.depth <= 2 ? 0 : (b.value ?? 0) - (a.value ?? 0)));
  const total = root.value ?? 1;
  const used = root.children?.reduce((s, b) => s + (SHARES[b.data.id] ?? 0), 0) || 1;
  root.children?.forEach((band) => {
    const k = (((SHARES[band.data.id] ?? 0) / used) * total) / (band.value || 1);
    // d3 types `value` as read-only, but rescaling it after sum() is the supported way to reweight.
    band.each((n) => {
      (n as { value?: number }).value = (n.value ?? 0) * k;
    });
  });
  // Padding scales with the box, so every level keeps room for its children (see strip).
  const small = (n: Cell) => Math.min(n.x1 - n.x0, n.y1 - n.y0);
  const edge = (n: Cell) => (n.depth <= 1 ? 0 : Math.min(n.depth === 2 ? 6 : 4, small(n) * 0.03));
  treemap<TreeDatum>()
    .size([W, H])
    .tile(tile)
    .paddingTop((n) => strip(n.depth, n.y1 - n.y0))
    .paddingRight(edge)
    .paddingBottom(edge)
    .paddingLeft(edge)
    // Wide gutters between the bands and between the axis/family cards; tight inside them.
    .paddingInner((n) => (n.depth === 0 ? 30 : Math.min(n.depth === 1 ? 10 : 4, small(n) * 0.02)))
    .round(false)(root);
  const out = new Map<string, Rect>();
  (root as Cell).each((n) => out.set(n.data.id, { x0: n.x0, y0: n.y0, x1: n.x1, y1: n.y1 }));
  return out;
}
