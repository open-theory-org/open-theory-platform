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
const SHARES: Record<string, number> = { assumptions: 0.6, theorems: 0.4 };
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
  return depth === 0 ? 0 : depth === 1 ? 30 : depth === 2 ? 24 : depth === 3 ? 16 : 12;
}

function layout(tree: TreeDatum, index: Map<string, IndexEntry>, H: number): Cell[] {
  const root = hierarchy(tree)
    .sum((d) => (d.children?.length ? 0 : 1))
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
  treemap<TreeDatum>()
    .size([W, H])
    .tile(tile)
    .paddingTop((n) => strip(n.depth))
    .paddingRight((n) => (n.depth === 0 ? 0 : 2))
    .paddingBottom((n) => (n.depth === 0 ? 0 : 2))
    .paddingLeft((n) => (n.depth === 0 ? 0 : 2))
    .paddingInner((n) => (n.depth === 0 ? 18 : 2))
    .round(false)(root);
  return (root as Cell).descendants().filter((n) => n.depth >= 1);
}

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
    const k = Math.min((w - 64) / W, (h - top - 40) / worldH);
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
        const worldH = Math.round(W * Math.min(1.1, Math.max(0.6, (h - 110) / (w - 64))));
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
      const k = Math.max(MIN_K, Math.min(fitK * 7, Math.min(size.w / bw, size.h / bh)));
      const cx = (b.x0 + b.x1) / 2;
      const cy = (b.y0 + b.y1) / 2;
      animateTo(zoomIdentity.translate(size.w / 2 - k * cx, size.h / 2 - k * cy).scale(k));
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

  const lit = (c: Cell) => {
    if (!related) return true;
    for (const id of index.get(c.data.id)?.descendants ?? []) if (related.has(id)) return true;
    return false;
  };
  const isSel = (c: Cell) => selected !== null && c.data.id === selected;
  /** Theorem-space groups that stand for the selected assumption region. */
  const isEcho = (c: Cell) => selected !== null && c.data.id !== selected && c.data.ref?.id === selected;

  /** Screen point where edges attach: a result's marker, a group's label, an assumption's centre. */
  const anchor = (c: Cell): [number, number] => {
    const x0 = sx(c.x0);
    const y0 = sy(c.y0);
    const w = (c.x1 - c.x0) * t.k;
    const h = (c.y1 - c.y0) * t.k;
    if (c.data.status) return w >= 24 && h >= 24 ? [x0 + 11, y0 + 11] : [x0 + w / 2, y0 + h / 2];
    if (c.children?.length) return [x0 + Math.min(10, w / 2), y0 + Math.min(strip(c.depth) * t.k, h) / 2];
    return [x0 + w / 2, y0 + h / 2];
  };

  const track = (id: string) => (e: React.MouseEvent) => {
    const box = ref.current!.getBoundingClientRect();
    setHover({ id, x: e.clientX - box.left, y: e.clientY - box.top });
  };

  const shown = size.w ? cells.filter(visible) : [];
  const hovered = hover ? index.get(hover.id)?.datum : undefined;
  const ringCell = ring ? byId.get(ring) : undefined;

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
          if (w < 0.6 || h < 0.6) return null;
          const leaf = !c.children?.length;
          const space = c.depth === 1;
          const fill = c.data.kind === 'empty' ? 'transparent' : c.depth % 2 === 1 ? 'var(--ot-paper)' : 'var(--ot-well-soft)';
          return (
            <rect
              key={c.data.id}
              x={sx(c.x0)}
              y={sy(c.y0)}
              width={w}
              height={h}
              fill={fill}
              stroke={isSel(c) ? 'var(--ot-ink)' : space || isEcho(c) ? 'var(--ot-line-ink)' : c.data.kind === 'empty' ? 'var(--ot-line-strong)' : 'none'}
              strokeWidth={isSel(c) ? 1.6 : 1}
              strokeDasharray={c.data.kind === 'empty' || isEcho(c) ? '3 3' : undefined}
              opacity={leaf && !lit(c) ? 0.35 : 1}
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
          const group = !!c.children?.length;

          if (group) {
            const space = c.depth === 1;
            const sh = strip(c.depth) * t.k;
            if (w < 56 || sh < 12) return null;
            return (
              <div
                key={c.data.id}
                className={cn(
                  'absolute flex items-center gap-2 overflow-hidden whitespace-nowrap',
                  on ? 'text-ink' : 'text-ink-4',
                )}
                style={{ left: x + 4, top: y + Math.max(1, (sh - (space ? 20 : 16)) / 2), maxWidth: w - 8, height: space ? 20 : 16 }}
              >
                <span className={cn('truncate', space ? 'text-[14px] font-heavy tracking-[-0.02em]' : 'text-[12px] font-medium')}>{c.data.label}</span>
                {c.data.sublabel && w > 280 ? <span className="truncate text-[12px] text-ink-3">{c.data.sublabel}</span> : null}
              </div>
            );
          }

          // Results: always a status marker; the text once there is room.
          if (c.data.status) {
            if (w >= 86 && h >= 44) {
              return (
                <div key={c.data.id} className={cn('absolute flex flex-col gap-1 overflow-hidden p-[6px]', !on && 'opacity-35')} style={{ left: x, top: y, width: w, height: h }}>
                  <span className="flex items-center gap-1.5 text-ink-3">
                    <StatusGlyph status={c.data.status} size={10} />
                    <span className="truncate font-mono text-[10.5px] leading-none">{c.data.sublabel}</span>
                  </span>
                  <span className="line-clamp-3 text-[12.5px] leading-[1.2] tracking-[-0.01em] text-ink">{c.data.label}</span>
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

          // Assumption leaves and empty cells: their name, once legible.
          if (w < 48 || h < 18) return null;
          return (
            <div
              key={c.data.id}
              className={cn('absolute flex flex-col gap-0.5 overflow-hidden px-[6px] py-[4px]', !on && 'opacity-35')}
              style={{ left: x, top: y, width: w, height: h }}
            >
              <span className={cn('truncate text-[12px] leading-tight', c.data.kind === 'empty' ? 'text-ink-3' : 'text-ink')}>{c.data.label}</span>
              {c.data.sublabel && h >= 40 && w >= 90 ? <span className="truncate font-mono text-[10.5px] text-ink-3">{c.data.sublabel}</span> : null}
            </div>
          );
        })}
      </div>

      {/* The graph */}
      <svg className="pointer-events-none absolute inset-0" width={size.w} height={size.h} aria-hidden>
        {edges.map((e) => {
          const a = byId.get(e.from);
          const b = byId.get(e.to);
          if (!a || !b) return null;
          const [x1, y1] = anchor(a);
          const [x2, y2] = anchor(b);
          const s = EDGE_STYLE[e.kind];
          return (
            <g key={`${e.kind}:${e.from}>${e.to}`} opacity={e.faint ? 0.28 : 0.85}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={s.stroke} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinecap="round" />
              {e.from !== ring ? <circle cx={x1} cy={y1} r={2.6} fill={s.stroke} /> : null}
              {e.to !== ring ? <circle cx={x2} cy={y2} r={2.6} fill={s.stroke} /> : null}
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
