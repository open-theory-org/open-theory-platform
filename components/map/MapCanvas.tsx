'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { hierarchy, treemap, treemapDice, treemapSlice, treemapSquarify, type HierarchyRectangularNode } from 'd3-hierarchy';
import { select } from 'd3-selection';
import 'd3-transition';
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { StatusGlyph, cn } from '@/components/ui';
import type { IndexEntry, TreeDatum } from '@/lib/trees';

type Cell = HierarchyRectangularNode<TreeDatum>;

export type OverlayKind = 'depends' | 'generalizes' | 'assumes' | 'specializes';

/** An edge drawn over the map, between two tree ids (results or assumptions). */
export interface OverlayEdge {
  from: string;
  to: string;
  kind: OverlayKind;
  /** Faint edges are context ("all dependencies"); the rest belong to the selection. */
  faint?: boolean;
}

export const EDGE_STYLE: Record<OverlayKind, { stroke: string; width: number; dash?: string; label: string }> = {
  depends: { stroke: 'var(--ot-ink)', width: 1.3, label: 'depends on' },
  generalizes: { stroke: 'var(--ot-ink)', width: 1.3, dash: '5 4', label: 'generalizes' },
  assumes: { stroke: 'var(--ot-line-ink)', width: 1, label: 'assumes' },
  specializes: { stroke: 'var(--ot-line-ink)', width: 1, dash: '2 3', label: 'stronger assumption' },
};

/* ───────────────────────────── World layout ─────────────────────────────
   The map is laid out once, in world units. The camera (d3-zoom) moves over it;
   labels and markers are drawn at a constant screen size and appear when their
   cell is large enough on screen. */

const W = 1600;
const SHARES: Record<string, number> = { assumptions: 0.44, theorems: 0.24, library: 0.32 };
const MIN_K = 0.25;
const MAX_K = 24;

const squarify = treemapSquarify.ratio(1.3);
function tile(node: Cell, x0: number, y0: number, x1: number, y1: number) {
  if (node.depth === 0) return treemapSlice(node, x0, y0, x1, y1); // assumption space above theorem space
  if (node.data.id === 'theorems') return treemapDice(node, x0, y0, x1, y1); // T1–T6 as columns
  return squarify(node, x0, y0, x1, y1);
}

/** Header strip height of a group, in world units. */
function strip(depth: number) {
  return depth === 0 ? 0 : depth === 1 ? 36 : depth === 2 ? 28 : depth === 3 ? 20 : 16;
}

function layout(tree: TreeDatum, index: Map<string, IndexEntry>, H: number): Cell[] {
  const root = hierarchy(tree)
    .sum((d) => (d.children?.length ? 0 : (d.weight ?? 1)))
    // Keep the authored order of spaces, axes and families; sort deeper levels by size.
    .sort((a, b) => ((index.get(a.data.id)?.depth ?? 0) <= 2 ? 0 : (b.value ?? 0) - (a.value ?? 0)));
  // Each space gets a fixed share of the world, whatever its number of leaves.
  const total = root.value ?? 1;
  root.children?.forEach((space) => {
    const k = ((SHARES[space.data.id] ?? 0.5) * total) / (space.value || 1);
    // d3 types `value` as read-only, but rescaling it after sum() is the supported way to reweight.
    space.each((n) => {
      (n as { value?: number }).value = (n.value ?? 0) * k;
    });
  });
  const edge = (n: Cell) => (n.depth <= 1 ? 0 : n.depth === 2 ? 6 : 4);
  treemap<TreeDatum>()
    .size([W, H])
    .tile(tile)
    .paddingTop((n) => strip(n.depth))
    .paddingRight(edge)
    .paddingBottom(edge)
    .paddingLeft(edge)
    // Wide gutters between the spaces and between the axis/family cards; tight inside them.
    .paddingInner((n) => (n.depth === 0 ? 30 : n.depth === 1 ? 10 : 4))
    .round(false)(root);
  return (root as Cell).descendants().filter((n) => n.depth >= 1);
}

/* ──────────────────────────── Level of detail ────────────────────────────
   Spaces and their axis/family cards are always open. A deeper group opens only
   when its header is legible and its children have room; until then it is drawn
   as one tile with its name and result count. Zooming in opens it. */

/** Screen y under the floating legend where group headers pin when zoomed in. */
const STICKY_TOP = 60;

function opensAt(c: Cell, k: number): boolean {
  if (!c.children?.length) return false;
  if (c.depth <= 2) return true;
  const w = (c.x1 - c.x0) * k;
  const h = (c.y1 - c.y0) * k;
  return w >= 150 && h >= 84 && strip(c.depth) * k >= 15 && (w * h) / c.children.length >= 2600;
}

/** Rendered width of a label in the page's own font, measured once per string and size.
 *  Falls back to an estimate before the browser can measure (server render). */
const CHAR = 0.56;
const widths = new Map<string, number>();
let ctx: CanvasRenderingContext2D | null | undefined;
function textWidth(s: string, px: number, weight = 400): number {
  const key = `${weight}:${px}:${s}`;
  const hit = widths.get(key);
  if (hit !== undefined) return hit;
  if (ctx === undefined && typeof document !== 'undefined') ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return s.length * px * CHAR;
  ctx.font = `${weight} ${px}px ${getComputedStyle(document.body).fontFamily}`;
  const w = Math.ceil(ctx.measureText(s).width) + 1;
  widths.set(key, w);
  return w;
}
// Split on plain whitespace, not \s: a no-break space ("+ Name") joins its words.
const longestWord = (s: string, px: number, weight?: number) => Math.max(...s.split(/[ \t\n]+/).map((w) => textWidth(w, px, weight)));
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/* ─────────────────────────────── Component ─────────────────────────────── */

interface Props {
  tree: TreeDatum;
  index: Map<string, IndexEntry>;
  selected: string | null;
  related: Set<string> | null;
  onSelect: (d: TreeDatum) => void;
  edges: OverlayEdge[];
  ring: string | null;
  /** Fly the camera to this id whenever `n` changes. */
  flyTo: { id: string; n: number } | null;
  tooltip: (d: TreeDatum) => ReactNode;
  /** Floating UI drawn over the canvas (legend). */
  children?: ReactNode;
}

export function MapCanvas({ tree, index, selected, related, onSelect, edges, ring, flyTo, tooltip, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<ZoomBehavior<HTMLDivElement, unknown> | null>(null);
  const fitted = useRef(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [t, setT] = useState<ZoomTransform>(zoomIdentity);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);

  // The world takes the canvas's proportions at first measure, so the fitted map fills it.
  const [H, setH] = useState(1200);
  const cells = useMemo(() => layout(tree, index, H), [tree, index, H]);
  const byId = useMemo(() => new Map(cells.map((c) => [c.data.id, c])), [cells]);

  /* Camera */
  const fitTransform = useCallback((w: number, h: number, worldH: number) => {
    const top = 64; // room for the floating legend
    const side = 76; // room for the camera buttons, mirrored on the left
    const k = Math.min((w - 2 * side) / W, (h - top - 40) / worldH);
    return zoomIdentity.translate((w - W * k) / 2, top + (h - top - 24 - worldH * k) / 2).scale(k);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const z = d3zoom<HTMLDivElement, unknown>()
      .scaleExtent([MIN_K, MAX_K])
      .on('zoom', (e) => setT(e.transform));
    zoomRef.current = z;
    select(el).call(z).on('dblclick.zoom', null);
    const ro = new ResizeObserver(([e]) => {
      const w = Math.floor(e.contentRect.width);
      const h = Math.floor(e.contentRect.height);
      if (!fitted.current && w && h) {
        fitted.current = true;
        const worldH = Math.round(W * Math.min(1.1, Math.max(0.45, (h - 110) / (w - 152))));
        setH(worldH);
        select(el).call(z.transform, fitTransform(w, h, worldH));
      }
      setSize({ w, h });
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      select(el).on('.zoom', null);
    };
  }, [fitTransform]);

  const animateTo = useCallback((target: ZoomTransform) => {
    const el = ref.current;
    if (el && zoomRef.current) select(el).transition().duration(650).call(zoomRef.current.transform, target);
  }, []);

  /** Move the camera to show a world box, never closer than a few times the fitted scale. */
  const frame = useCallback(
    (b: { x0: number; y0: number; x1: number; y1: number }, pad: number) => {
      const fitK = fitTransform(size.w, size.h, H).k;
      const bw = Math.max(1, b.x1 - b.x0) * pad;
      const bh = Math.max(1, b.y1 - b.y0) * pad;
      const top = 64; // keep the framed box below the floating legend
      const k = Math.max(MIN_K, Math.min(fitK * 7, Math.min(size.w / bw, (size.h - top) / bh)));
      const cx = (b.x0 + b.x1) / 2;
      const cy = (b.y0 + b.y1) / 2;
      animateTo(zoomIdentity.translate(size.w / 2 - k * cx, top + (size.h - top) / 2 - k * cy).scale(k));
    },
    [size, H, animateTo, fitTransform],
  );

  useEffect(() => {
    if (!flyTo || !size.w) return;
    const c = byId.get(flyTo.id);
    if (!c) return;
    // Frame the selection together with everything its edges reach.
    const ends = edges.filter((e) => !e.faint && (e.from === flyTo.id || e.to === flyTo.id)).flatMap((e) => [e.from, e.to]);
    const box = [c, ...ends.map((id) => byId.get(id)).filter((x): x is Cell => !!x)].reduce(
      (b, n) => ({ x0: Math.min(b.x0, n.x0), y0: Math.min(b.y0, n.y0), x1: Math.max(b.x1, n.x1), y1: Math.max(b.y1, n.y1) }),
      { x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 },
    );
    frame(box, 1.15);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyTo?.n, size.w > 0]);

  const zoomBy = (f: number) => {
    const el = ref.current;
    if (el && zoomRef.current) select(el).transition().duration(300).call(zoomRef.current.scaleBy, f);
  };

  /* Projection to screen */
  const sx = (x: number) => x * t.k + t.x;
  const sy = (y: number) => y * t.k + t.y;
  const visible = (c: Cell) => sx(c.x1) > -20 && sx(c.x0) < size.w + 20 && sy(c.y1) > -20 && sy(c.y0) < size.h + 20;

  /* What is drawn at this zoom: a cell is drawn when its parent is drawn and open. */
  const { drawn, open } = useMemo(() => {
    const drawn = new Set<string>();
    const open = new Set<string>();
    for (const c of cells) {
      // descendants() lists parents before children.
      const p = c.parent!;
      if (p.depth === 0 || open.has(p.data.id)) {
        drawn.add(c.data.id);
        if (opensAt(c, t.k)) open.add(c.data.id);
      }
    }
    return { drawn, open };
  }, [cells, t.k]);

  /** The drawn cell standing for `id`: itself, or the closed group it is folded into. */
  const tileOf = (id: string): Cell | undefined => {
    let cur: string | null = id;
    while (cur && !drawn.has(cur)) cur = index.get(cur)?.parent ?? null;
    return cur ? byId.get(cur) : undefined;
  };
  const isClosed = (c: Cell) => !!c.children?.length && !open.has(c.data.id);
  const contains = (c: Cell, id: string) => index.get(c.data.id)?.descendants.has(id) ?? false;

  const lit = (c: Cell) => {
    if (!related) return true;
    for (const id of index.get(c.data.id)?.descendants ?? []) if (related.has(id)) return true;
    return false;
  };
  const isSel = (c: Cell) => selected !== null && (c.data.id === selected || (isClosed(c) && contains(c, selected)));
  /** Theorem-space groups that stand for the selected assumption region. */
  const isEcho = (c: Cell) => selected !== null && c.data.id !== selected && c.data.ref?.id === selected;

  /** Screen point where edges attach: a result's marker, an open group's label, a tile's centre. */
  const anchor = (c: Cell): [number, number] => {
    const x0 = sx(c.x0);
    const y0 = sy(c.y0);
    const w = (c.x1 - c.x0) * t.k;
    const h = (c.y1 - c.y0) * t.k;
    if (c.data.status) return w >= 24 && h >= 24 ? [x0 + 12, y0 + 13] : [x0 + w / 2, y0 + h / 2];
    if (open.has(c.data.id)) return [x0 + Math.min(10, w / 2), y0 + Math.min(strip(c.depth) * t.k, h) / 2];
    return [x0 + w / 2, y0 + h / 2];
  };

  /* Edges between folded endpoints attach to their tiles; edges inside one tile vanish. */
  const drawnEdges = useMemo(() => {
    const seen = new Set<string>();
    const out: { a: Cell; b: Cell; e: OverlayEdge }[] = [];
    for (const e of edges) {
      const a = tileOf(e.from);
      const b = tileOf(e.to);
      if (!a || !b || a === b) continue;
      const key = `${e.kind}:${a.data.id}>${b.data.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ a, b, e });
    }
    return out;
    // tileOf depends only on `drawn`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edges, drawn]);

  const track = (id: string) => (e: React.MouseEvent) => {
    const box = ref.current!.getBoundingClientRect();
    setHover({ id, x: e.clientX - box.left, y: e.clientY - box.top });
  };

  const shown = size.w ? cells.filter((c) => drawn.has(c.data.id) && visible(c)) : [];
  const hovered = hover ? index.get(hover.id)?.datum : undefined;
  const ringCell = ring ? tileOf(ring) : undefined;

  /** Fill and outline. Cards and containers alternate tones; tiles holding results are the brightest. */
  const paint = (c: Cell) => {
    if (c.depth === 1) return { fill: 'transparent', stroke: 'none' };
    if (open.has(c.data.id)) {
      return c.depth === 2
        ? { fill: 'var(--ot-well-soft)', stroke: 'var(--ot-line-strong)' }
        : { fill: c.depth % 2 ? 'var(--ot-well)' : 'var(--ot-well-soft)', stroke: 'none' };
    }
    if (c.data.kind === 'empty') return { fill: 'transparent', stroke: 'var(--ot-line-strong)', dash: '3 3' };
    const full = !!c.data.status || (c.data.count ?? 0) > 0;
    return { fill: full ? 'var(--ot-paper)' : 'transparent', stroke: full ? 'var(--ot-line)' : 'var(--ot-line-strong)' };
  };

  return (
    <div
      ref={ref}
      className="relative h-full w-full cursor-grab touch-none overflow-hidden select-none active:cursor-grabbing"
      onMouseLeave={() => setHover(null)}
    >
      {/* Cells */}
      <svg className="absolute inset-0" width={size.w} height={size.h} role="img" aria-label="Map of the assumption space and the theorem space">
        {shown.map((c) => {
          const w = (c.x1 - c.x0) * t.k;
          const h = (c.y1 - c.y0) * t.k;
          if (w < 0.6 || h < 0.6 || c.depth === 1) return null;
          const tileCell = !open.has(c.data.id);
          const p = paint(c);
          const sel = isSel(c);
          const echo = isEcho(c);
          return (
            <rect
              key={c.data.id}
              x={sx(c.x0) + 0.5}
              y={sy(c.y0) + 0.5}
              width={Math.max(0, w - 1)}
              height={Math.max(0, h - 1)}
              fill={p.fill}
              stroke={sel ? 'var(--ot-ink)' : echo ? 'var(--ot-line-ink)' : p.stroke}
              strokeWidth={sel ? 1.6 : 1}
              strokeDasharray={echo ? '4 3' : p.dash}
              opacity={tileCell && !lit(c) ? 0.35 : 1}
              className="cursor-pointer"
              onMouseMove={track(c.data.id)}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(c.data);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                frame(c, 1.1);
              }}
            />
          );
        })}
      </svg>

      {/* Labels and markers, constant screen size */}
      <div className="pointer-events-none absolute inset-0">
        {shown.map((c) => {
          const x = sx(c.x0);
          const y = sy(c.y0);
          const w = (c.x1 - c.x0) * t.k;
          const h = (c.y1 - c.y0) * t.k;
          const on = lit(c);
          const n = c.data.count ?? 0;

          // A space: its title above its cards, no box.
          if (c.depth === 1) {
            const sh = strip(1) * t.k;
            if (sh < 14) return null;
            return (
              <div key={c.data.id} className="absolute flex items-baseline gap-2.5 overflow-hidden whitespace-nowrap" style={{ left: x, top: y + Math.max(0, sh - 26), maxWidth: w, height: 24 }}>
                <span className="text-[16px] font-heavy tracking-[-0.02em] text-ink">{c.data.label}</span>
                {c.data.sublabel ? <span className="text-[13px] text-ink-3">{c.data.sublabel}</span> : null}
              </div>
            );
          }

          // An open group: a header strip with its name, and its result count when there is room.
          if (open.has(c.data.id)) {
            const sh = strip(c.depth) * t.k;
            const card = c.depth === 2;
            const px = card ? 13 : 12;
            const fw = card ? 500 : 400;
            const need = Math.min(textWidth(c.data.label, px, fw), textWidth(c.data.label.slice(0, 9), px, fw));
            let countText = n ? (card ? plural(n, 'result') : String(n)) : '';
            // The name comes first: drop the count before truncating the name.
            if (countText && w - 26 - textWidth(countText, 11) < textWidth(c.data.label, px, fw)) countText = n && card ? String(n) : '';
            if (countText && w - 26 - textWidth(countText, 11) < need) countText = '';
            const room = w - 16 - (countText ? textWidth(countText, 11) + 10 : 0);
            if (sh < 14 || room < need) return null;
            const showSub = card && c.data.sublabel && room > textWidth(c.data.label, px, fw) + 140;
            // Zoomed in, a header stays pinned under the legend while its group is on screen,
            // nested headers one row lower, so you always know where you are.
            const home = y + (sh - 18) / 2;
            const pin = STICKY_TOP + (c.depth - 2) * 22;
            const top = Math.min(Math.max(home, pin), y + h - 26);
            const stuck = top > home + 1;
            // Pinned headers also slide into view horizontally.
            const left = Math.max(x + 8, 8);
            const right = Math.min(x + w - 8, size.w - 8);
            if (right - left < need) return null;
            return (
              <div
                key={c.data.id}
                className={cn(
                  'absolute flex items-center gap-2 whitespace-nowrap',
                  on ? 'text-ink' : 'text-ink-4',
                  stuck && 'border border-line bg-well-soft/95 px-1.5',
                )}
                style={{ left, top, width: right - left, height: stuck ? 20 : 18 }}
              >
                <span className={cn('truncate', showSub && 'shrink-0', card ? 'text-[13px] font-medium' : 'text-[12px] text-ink-2', !on && 'text-ink-4')}>{c.data.label}</span>
                {showSub ? <span className="min-w-0 truncate text-[12px] text-ink-3">{c.data.sublabel}</span> : null}
                {countText ? <span className="ml-auto shrink-0 font-mono text-[11px] text-ink-3">{countText}</span> : null}
              </div>
            );
          }

          // A result: a card once there is room for its title, otherwise its status marker.
          if (c.data.status) {
            const rows = Math.floor((h - 10) / 15);
            if (w >= 84 && rows >= 1) {
              const titleRows = rows >= 2 ? rows - 1 : 1;
              return (
                <div key={c.data.id} className={cn('absolute flex flex-col gap-[3px] overflow-hidden px-[7px] py-[5px]', !on && 'opacity-35')} style={{ left: x, top: y, width: w, height: h }}>
                  <span className="flex min-w-0 items-center gap-1.5 text-ink-3">
                    <StatusGlyph status={c.data.status} size={10} />
                    {rows >= 2 && w >= 110 ? <span className="truncate font-mono text-[10.5px] leading-none">{c.data.sublabel}</span> : null}
                    {rows < 2 ? <span className="truncate text-[12px] leading-none text-ink">{c.data.label}</span> : null}
                  </span>
                  {rows >= 2 ? (
                    <span className="text-[12.5px] leading-[15px] tracking-[-0.01em] [overflow-wrap:break-word] text-ink" style={{ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: titleRows, overflow: 'hidden' }}>
                      {c.data.label}
                    </span>
                  ) : null}
                </div>
              );
            }
            const [mx, my] = anchor(c);
            return (
              <span key={c.data.id} className={cn('absolute', !on && 'opacity-35')} style={{ left: mx - 5, top: my - 5 }}>
                <StatusGlyph status={c.data.status} size={10} />
              </span>
            );
          }

          // A tile (an assumption, or a group folded at this zoom): its whole name or nothing.
          const room = w - 14;
          const rows = Math.floor((h - 8) / 15);
          const label = c.data.label;
          const folded = isClosed(c);
          const weight = folded ? 500 : 400;
          const wraps = room >= longestWord(label, 12, weight);
          if (rows < 1 || !(wraps || room >= textWidth(label.slice(0, 8), 12, weight))) return null;
          const meta = folded
            ? [plural(c.children!.length, 'kind'), n ? plural(n, 'result') : ''].filter(Boolean).join(' · ')
            : n
              ? plural(n, 'result')
              : '';
          const needRows = wraps ? Math.ceil(textWidth(label, 12, weight) / room) : 1;
          const metaRow = meta && rows > needRows && room >= textWidth(meta, 11) ? 1 : 0;
          const sub = !folded && c.data.sublabel && rows > needRows + metaRow ? c.data.sublabel : null;
          const quiet = c.data.kind === 'empty' || (!c.data.status && n === 0);
          return (
            <div key={c.data.id} className={cn('absolute flex flex-col gap-0.5 overflow-hidden px-[7px] py-[4px]', !on && 'opacity-35')} style={{ left: x, top: y, width: w, height: h }}>
              <span
                className={cn('text-[12px] leading-[15px] [overflow-wrap:break-word]', quiet ? 'text-ink-3' : 'text-ink', folded && 'font-medium')}
                style={wraps ? { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: Math.max(1, rows - metaRow), overflow: 'hidden' } : { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                {label}
              </span>
              {metaRow ? <span className="truncate font-mono text-[10.5px] leading-[13px] text-ink-3">{meta}</span> : null}
              {sub ? <span className="truncate font-mono text-[10.5px] leading-[13px] text-ink-3">{sub}</span> : null}
            </div>
          );
        })}
      </div>

      {/* The graph */}
      <svg className="pointer-events-none absolute inset-0" width={size.w} height={size.h} aria-hidden>
        {drawnEdges.map(({ a, b, e }) => {
          const [x1, y1] = anchor(a);
          const [x2, y2] = anchor(b);
          const s = EDGE_STYLE[e.kind];
          return (
            <g key={`${e.kind}:${a.data.id}>${b.data.id}`} opacity={e.faint ? 0.28 : 0.85}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={s.stroke} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinecap="round" />
              {a !== ringCell ? <circle cx={x1} cy={y1} r={2.6} fill={s.stroke} /> : null}
              {b !== ringCell ? <circle cx={x2} cy={y2} r={2.6} fill={s.stroke} /> : null}
            </g>
          );
        })}
        {ringCell ? (
          <g>
            <circle cx={anchor(ringCell)[0]} cy={anchor(ringCell)[1]} r={10} fill="var(--ot-paper)" fillOpacity={0.75} stroke="var(--ot-ink)" strokeWidth={1.5} />
            <circle cx={anchor(ringCell)[0]} cy={anchor(ringCell)[1]} r={3.6} fill="var(--ot-ink)" />
          </g>
        ) : null}
      </svg>

      {children}

      {/* Camera controls */}
      <div className="absolute right-5 bottom-5 flex flex-col" role="group" aria-label="Zoom">
        <CamButton label="Zoom in" onClick={() => zoomBy(1.6)}>
          <path d="M7 1v12M1 7h12" />
        </CamButton>
        <CamButton label="Zoom out" onClick={() => zoomBy(1 / 1.6)}>
          <path d="M1 7h12" />
        </CamButton>
        <CamButton label="Fit the whole map" onClick={() => animateTo(fitTransform(size.w, size.h, H))}>
          <circle cx="7" cy="7" r="5.5" fill="none" />
          <circle cx="7" cy="7" r="1.8" className="fill-current" />
        </CamButton>
      </div>

      {hover && hovered ? (
        <div
          className="pointer-events-none absolute z-10 max-w-[340px] border border-line-strong bg-paper px-3 py-2.5"
          style={{ left: Math.min(hover.x + 16, size.w - 340), top: hover.y + 18 > size.h - 90 ? hover.y - 90 : hover.y + 18 }}
        >
          {tooltip(hovered)}
        </div>
      ) : null}
    </div>
  );
}

function CamButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="-mt-px flex size-11 items-center justify-center border border-line-strong bg-paper text-ink transition-colors hover:border-ink"
    >
      <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="1.4" fill="none" aria-hidden>
        {children}
      </svg>
    </button>
  );
}
