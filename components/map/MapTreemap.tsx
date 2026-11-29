'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { hierarchy, treemap, treemapDice, treemapSquarify, type HierarchyRectangularNode } from 'd3-hierarchy';
import { StatusGlyph, cn } from '@/components/ui';
import type { IndexEntry, TreeDatum } from '@/lib/trees';

type Cell = HierarchyRectangularNode<TreeDatum>;

const squarify = treemapSquarify.ratio(1.25);
/** The two spaces always sit side by side; everything inside them is squarified. */
const tile = (node: HierarchyRectangularNode<TreeDatum>, x0: number, y0: number, x1: number, y1: number) => (node.depth === 0 ? treemapDice : squarify)(node, x0, y0, x1, y1);

export type OverlayKind = 'depends' | 'generalizes' | 'assumes' | 'specializes';

/** An edge drawn over the map, between two tree ids (results or assumptions). */
export interface OverlayEdge {
  from: string;
  to: string;
  kind: OverlayKind;
  /** Faint edges are context (e.g. "all dependencies"); strong ones belong to the selection. */
  faint?: boolean;
}

export const EDGE_STYLE: Record<OverlayKind, { stroke: string; width: number; dash?: string; label: string }> = {
  depends: { stroke: 'var(--ot-ink)', width: 1.3, label: 'depends on' },
  generalizes: { stroke: 'var(--ot-ink)', width: 1.3, dash: '5 4', label: 'generalizes' },
  assumes: { stroke: 'var(--ot-line-ink)', width: 1, label: 'assumes' },
  specializes: { stroke: 'var(--ot-line-ink)', width: 1, dash: '2 3', label: 'stronger assumption' },
};

const STRIP = 24; // group label strip
const SPACE_STRIP = 30; // label strip of the two spaces

interface Props {
  /** The map as currently viewed: root → the two spaces, each showing the children of its own zoom focus. */
  data: TreeDatum;
  index: Map<string, IndexEntry>;
  onFocus: (id: string) => void;
  /** Fixed share of the canvas for each space, so zooming one never resizes the other. */
  shares: Record<string, number>;
  /** Content of a space's label strip (its breadcrumb). */
  spaceHeader: (id: string) => ReactNode;
  /** Ref id of the selection. */
  selected: string | null;
  /** Ids to keep at full ink; null = no highlighting. */
  related: Set<string> | null;
  onSelect: (d: TreeDatum) => void;
  /** Levels drawn inside the assumption space. The theorem space is always drawn to its leaves. */
  levels: number;
  edges: OverlayEdge[];
  /** Id that gets the target ring. */
  ring: string | null;
  tooltip: (d: TreeDatum) => ReactNode;
}

export function MapTreemap({ data, index, onFocus, shares, spaceHeader, selected, related, onSelect, levels, edges, ring, tooltip }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isSpace = (id: string) => id in shares;

  const cells = useMemo(() => {
    if (!size.w || !size.h) return [] as Cell[];
    const root = hierarchy(data)
      .sum((d) => (d.children?.length ? 0 : 1))
      // Keep the authored order of spaces, axes and families; sort deeper levels by size.
      .sort((a, b) => ((index.get(a.data.id)?.depth ?? 0) <= 2 ? 0 : (b.value ?? 0) - (a.value ?? 0)));
    // Give each space its fixed share of the canvas, whatever its zoom.
    const total = root.value ?? 1;
    root.children?.forEach((space) => {
      const k = ((shares[space.data.id] ?? 0.5) * total) / (space.value || 1);
      // d3 types `value` as read-only, but rescaling it after sum() is the supported way to reweight.
      space.each((n) => {
        (n as { value?: number }).value = (n.value ?? 0) * k;
      });
    });
    treemap<TreeDatum>()
      .size([size.w, size.h])
      .tile(tile)
      .paddingOuter(3)
      .paddingTop((n) => (n.depth === 0 ? 3 : isSpace(n.data.id) ? SPACE_STRIP : STRIP))
      .paddingInner(3)
      .round(true)(root);

    const open = (n: Cell) => !!n.children?.length && (n.depth <= levels || index.get(n.data.id)?.branch === 'theorems');
    return (root as Cell).descendants().filter((n) => n.depth >= 1 && n.ancestors().slice(1).every((a) => a.depth === 0 || open(a)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, index, size, levels, shares]);

  const isOpen = (n: Cell) => !!n.children?.length && cells.some((c) => c.parent === n);
  const lit = (n: Cell) => {
    if (!related) return true;
    for (const id of index.get(n.data.id)?.descendants ?? []) if (related.has(id)) return true;
    return false;
  };

  // The visible cell that stands for an id: itself, or its deepest visible ancestor.
  const anchors = useMemo(() => {
    const ids = new Set([...edges.flatMap((e) => [e.from, e.to]), ...(ring ? [ring] : [])]);
    const byDepth = [...cells].sort((a, b) => b.depth - a.depth);
    const m = new Map<string, Cell>();
    ids.forEach((id) => {
      const c = byDepth.find((x) => index.get(x.data.id)?.descendants.has(id));
      if (c) m.set(id, c);
    });
    return m;
  }, [cells, edges, ring, index]);

  const point = (c: Cell): [number, number] => {
    const w = c.x1 - c.x0;
    const h = c.y1 - c.y0;
    // Results anchor on their status glyph (top left); assumptions, which have none, on the top-right corner.
    if (isOpen(c)) return c.data.status ? [c.x0 + 10, c.y0 + 12] : [c.x1 - 12, c.y0 + 12];
    if (w >= 30 && h >= 28) return c.data.status ? [c.x0 + 13, c.y0 + 13] : [c.x1 - 12, c.y0 + 12];
    return [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2];
  };

  const track = (id: string) => (e: React.MouseEvent) => {
    const box = ref.current!.getBoundingClientRect();
    setHover({ id, x: e.clientX - box.left, y: e.clientY - box.top });
  };

  const ringCell = ring ? anchors.get(ring) : undefined;
  const hovered = hover ? index.get(hover.id)?.datum : undefined;

  return (
    <div ref={ref} className="relative h-full w-full select-none" onMouseLeave={() => setHover(null)}>
      {cells.map((n) => {
        const w = n.x1 - n.x0;
        const h = n.y1 - n.y0;
        const opened = isOpen(n);
        const collapsed = !opened && !!n.data.children?.length;
        const on = lit(n);
        const sel = selected !== null && (n.data.ref?.id ?? n.data.id) === selected;
        const space = isSpace(n.data.id);
        const tone = space ? 'bg-paper' : n.depth % 2 === 1 ? 'bg-paper' : 'bg-well-soft';
        const style = { left: n.x0, top: n.y0, width: w, height: h };
        const anim = 'transition-[left,top,width,height,opacity] duration-500 ease-ot';

        if (opened) {
          return (
            <div
              key={n.data.id}
              style={style}
              onClick={() => onSelect(n.data)}
              onMouseMove={track(n.data.id)}
              className={cn(
                'absolute cursor-pointer',
                anim,
                tone,
                space && 'outline outline-line-ink -outline-offset-1',
                sel && 'outline-[1.5px] outline-ink -outline-offset-1',
              )}
            >
              {space ? (
                <div className="flex h-[30px] items-center gap-2 overflow-hidden px-2.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                  {spaceHeader(n.data.id)}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(n.data);
                    onFocus(n.data.id);
                  }}
                  className={cn(
                    'flex h-6 w-full items-center gap-2 overflow-hidden px-2 text-left text-[12px] font-medium whitespace-nowrap hover:underline',
                    on ? 'text-ink' : 'text-ink-4',
                  )}
                >
                  <span className="truncate">{n.data.label}</span>
                  {n.data.sublabel && w > 240 ? <span className="truncate font-book text-ink-3">{n.data.sublabel}</span> : null}
                </button>
              )}
            </div>
          );
        }

        const showText = w >= 44 && h >= 22;
        return (
          <button
            key={n.data.id}
            type="button"
            style={style}
            onMouseMove={track(n.data.id)}
            onClick={() => {
              onSelect(n.data);
              if (collapsed) onFocus(n.data.id);
            }}
            aria-label={n.data.label}
            className={cn(
              'absolute flex flex-col items-start gap-1 overflow-hidden p-2 text-left',
              anim,
              n.data.kind === 'empty' ? 'border border-dashed border-line-strong' : tone,
              on ? 'opacity-100' : 'opacity-30',
              sel ? 'outline-[1.5px] outline-ink -outline-offset-1' : 'hover:outline hover:outline-line-ink hover:-outline-offset-1',
            )}
          >
            {showText ? (
              <>
                {n.data.status ? (
                  <span className="flex w-full items-center gap-1.5 text-ink-3">
                    <StatusGlyph status={n.data.status} size={10} />
                    <span className="truncate font-mono text-[10.5px] leading-none">{n.data.sublabel}</span>
                  </span>
                ) : null}
                <span className={cn('line-clamp-3 text-[12.5px] leading-[1.2] tracking-[-0.01em]', n.data.kind === 'empty' ? 'text-ink-3' : 'text-ink')}>
                  {n.data.label}
                </span>
                {!n.data.status && n.data.sublabel && h >= 52 && w >= 90 ? (
                  <span className="truncate font-mono text-[10.5px] leading-none text-ink-3">{n.data.sublabel}</span>
                ) : null}
                {collapsed && h > 54 ? <span className="mt-auto text-[11px] text-ink-3">{countLeaves(n.data)} inside →</span> : null}
              </>
            ) : null}
          </button>
        );
      })}

      <svg className="pointer-events-none absolute inset-0 overflow-visible" width={size.w} height={size.h} aria-hidden>
        {edges.map((e) => {
          const a = anchors.get(e.from);
          const b = anchors.get(e.to);
          if (!a || !b || a === b) return null;
          const [x1, y1] = point(a);
          const [x2, y2] = point(b);
          const s = EDGE_STYLE[e.kind];
          const o = e.faint ? 0.28 : 0.85;
          return (
            <g key={`${e.kind}:${e.from}>${e.to}`} style={{ opacity: o }} className="transition-opacity duration-300">
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={s.stroke} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinecap="round" />
              {e.from !== ring ? <circle cx={x1} cy={y1} r={2.6} fill={s.stroke} /> : null}
              {e.to !== ring ? <circle cx={x2} cy={y2} r={2.6} fill={s.stroke} /> : null}
            </g>
          );
        })}
        {ringCell ? (
          <g>
            <circle cx={point(ringCell)[0]} cy={point(ringCell)[1]} r={9} fill="var(--ot-paper)" fillOpacity={0.7} stroke="var(--ot-ink)" strokeWidth={1.5} />
            <circle cx={point(ringCell)[0]} cy={point(ringCell)[1]} r={3.5} fill="var(--ot-ink)" />
          </g>
        ) : null}
      </svg>

      {hover && hovered ? (
        <div
          className="pointer-events-none absolute z-10 max-w-[340px] border border-line-strong bg-paper px-3 py-2.5"
          style={{
            left: Math.min(hover.x + 16, size.w - 340),
            top: hover.y + 18 > size.h - 90 ? hover.y - 90 : hover.y + 18,
          }}
        >
          {tooltip(hovered)}
        </div>
      ) : null}
    </div>
  );
}

function countLeaves(d: TreeDatum): number {
  return d.children?.length ? d.children.reduce((s, c) => s + countLeaves(c), 0) : 1;
}
