'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { select } from 'd3-selection';
import 'd3-transition';
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { strip } from '@/lib/maplayout';
import type { DisplayStatus } from '@/lib/registry';
import { KIND, type MapModel } from './model';

/**
 * The map, drawn on one <canvas> from the skeleton's numbers (components/map/model.ts).
 *
 * Like a slippy map, cost follows the screen, not the library: each frame walks the tree in
 * preorder and skips every subtree that is folded at this zoom or off screen. Spaces and their
 * cards are always open; a deeper group opens once it has room on screen (opensAt), and until
 * then is one labelled tile. Text never scales with the camera, and a label is drawn whole or
 * not at all.
 */

export type OverlayKind = 'depends' | 'generalizes' | 'assumes' | 'specializes';

/** An edge drawn over the map, between two node indices. */
export interface DrawEdge {
  a: number;
  b: number;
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

const MIN_K = 0.25;
/** Deep enough to read the smallest groups of a very large library. */
const MAX_K = 600;
/** Screen y under the floating legend where group headers pin when zoomed in. */
const STICKY_TOP = 60;
const TOP = 64; // room for the floating legend
const SIDE = 76; // room for the camera buttons, mirrored on the left

function opensAt(m: MapModel, i: number, k: number): boolean {
  if (!m.hasChildren(i)) return false;
  const d = m.sk.depth[i];
  if (d <= 2) return true;
  const w = (m.x1(i) - m.x0(i)) * k;
  const h = (m.y1(i) - m.y0(i)) * k;
  return w >= 150 && h >= 84 && strip(d, m.y1(i) - m.y0(i)) * k >= 15 && (w * h) / m.childCount(i) >= 2600;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/* ───────────────────────────── Paint helpers ───────────────────────────── */

interface Theme {
  ink: string;
  ink2: string;
  ink3: string;
  ink4: string;
  paper: string;
  well: string;
  wellSoft: string;
  line: string;
  lineStrong: string;
  lineInk: string;
  status: Record<DisplayStatus, string>;
  sans: string;
  mono: string;
}

function readTheme(): Theme {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  const probe = document.createElement('span');
  probe.className = 'font-mono';
  document.body.appendChild(probe);
  const mono = getComputedStyle(probe).fontFamily;
  probe.remove();
  return {
    ink: v('--ot-ink'),
    ink2: v('--ot-ink-2'),
    ink3: v('--ot-ink-3'),
    ink4: v('--ot-ink-4'),
    paper: v('--ot-paper'),
    well: v('--ot-well'),
    wellSoft: v('--ot-well-soft'),
    line: v('--ot-line'),
    lineStrong: v('--ot-line-strong'),
    lineInk: v('--ot-line-ink'),
    status: {
      unexplored: v('--ot-st-unexplored'),
      conjectured: v('--ot-st-conjectured'),
      'in-progress': v('--ot-st-progress'),
      proved: v('--ot-st-proved'),
      verified: v('--ot-st-verified'),
      refuted: v('--ot-st-refuted'),
      definition: v('--ot-st-definition'),
    },
    sans: getComputedStyle(document.body).fontFamily,
    mono,
  };
}

/** Text measuring and wrapping, cached per font and string. */
class Typesetter {
  private widths = new Map<string, number>();
  constructor(
    private ctx: CanvasRenderingContext2D,
    private theme: Theme,
  ) {}
  font(px: number, weight = 400, mono = false) {
    return `${weight} ${px}px ${mono ? this.theme.mono : this.theme.sans}`;
  }
  width(s: string, px: number, weight = 400, mono = false): number {
    const f = this.font(px, weight, mono);
    const key = `${f}|${s}`;
    let w = this.widths.get(key);
    if (w === undefined) {
      this.ctx.font = f;
      w = Math.ceil(this.ctx.measureText(s).width) + 1;
      this.widths.set(key, w);
    }
    return w;
  }
  longestWord(s: string, px: number, weight = 400) {
    return Math.max(...s.split(/[ \t\n]+/).map((w) => this.width(w, px, weight)));
  }
  /** Cut to fit `max`, with an ellipsis. */
  fit(s: string, max: number, px: number, weight = 400, mono = false): string {
    if (this.width(s, px, weight, mono) <= max) return s;
    let lo = 0;
    let hi = s.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.width(s.slice(0, mid) + '…', px, weight, mono) <= max) lo = mid;
      else hi = mid - 1;
    }
    return lo ? s.slice(0, lo).trimEnd() + '…' : '';
  }
  /** Greedy word wrap into at most `lines` lines; the last one is cut with an ellipsis if needed. */
  wrap(s: string, max: number, lines: number, px: number, weight = 400): string[] {
    const words = s.split(/[ \t\n]+/);
    const out: string[] = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const next = cur ? `${cur} ${words[i]}` : words[i];
      if (this.width(next, px, weight) <= max || !cur) cur = next;
      else {
        out.push(cur);
        cur = words[i];
        if (out.length === lines) {
          out[lines - 1] = this.fit(`${out[lines - 1]} ${words.slice(i).join(' ')}`, max, px, weight);
          return out;
        }
      }
    }
    if (cur) out.push(cur);
    if (out.length > lines) return out.slice(0, lines - 1).concat(this.fit(out.slice(lines - 1).join(' '), max, px, weight));
    return out.map((l) => (this.width(l, px, weight) > max ? this.fit(l, max, px, weight) : l));
  }
}

function glyph(ctx: CanvasRenderingContext2D, status: DisplayStatus, cx: number, cy: number, size: number, theme: Theme) {
  const c = theme.status[status];
  const s = size / 12;
  ctx.save();
  ctx.strokeStyle = c;
  ctx.fillStyle = c;
  const circle = (r: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r * s, 0, Math.PI * 2);
  };
  switch (status) {
    case 'unexplored':
      ctx.lineWidth = 1.25 * s;
      ctx.setLineDash([1.9 * s, 1.6 * s]);
      circle(4.75);
      ctx.stroke();
      break;
    case 'conjectured':
      ctx.lineWidth = 1.5 * s;
      circle(4.6);
      ctx.stroke();
      break;
    case 'in-progress':
      ctx.lineWidth = 1.5 * s;
      circle(4.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 4.6 * s, -Math.PI / 2, Math.PI / 2);
      ctx.closePath();
      ctx.fill();
      break;
    case 'proved':
      circle(5);
      ctx.fill();
      break;
    case 'verified':
      ctx.lineWidth = 1 * s;
      circle(5.25);
      ctx.stroke();
      circle(3.25);
      ctx.fill();
      break;
    case 'refuted':
      ctx.lineWidth = 1.5 * s;
      circle(4.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 3.2 * s, cy + 3.2 * s);
      ctx.lineTo(cx + 3.2 * s, cy - 3.2 * s);
      ctx.stroke();
      break;
    case 'definition':
      ctx.fillRect(cx - 4 * s, cy - 4 * s, 8 * s, 8 * s);
      break;
  }
  ctx.restore();
}

/* ─────────────────────────────── Component ─────────────────────────────── */

interface Props {
  model: MapModel;
  selected: number | null;
  /** Prefix sums of the "related" marks (length n + 1), or null when nothing is selected. */
  litPrefix: Int32Array | null;
  edges: DrawEdge[];
  /** Node whose edge endpoints get no dot (the selection itself). */
  ring: number | null;
  /** Selection id: theorem-space groups standing for this assumption get a dashed outline. */
  echo: string | null;
  onSelect: (i: number) => void;
  /** Fly the camera to this node whenever `n` changes. */
  flyTo: { i: number; n: number } | null;
  tooltip: (i: number) => ReactNode;
  /** Floating UI drawn over the canvas (legend). */
  children?: ReactNode;
}

export function MapCanvas({ model: m, selected, litPrefix, edges, ring, echo, onSelect, flyTo, tooltip, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const zoomRef = useRef<ZoomBehavior<HTMLDivElement, unknown> | null>(null);
  const tRef = useRef<ZoomTransform>(zoomIdentity);
  const sizeRef = useRef({ w: 0, h: 0 });
  const frameReq = useRef(0);
  const themeRef = useRef<Theme | null>(null);
  const typeRef = useRef<Typesetter | null>(null);
  /** Nodes drawn at the current zoom (parent drawn and open), recomputed when the zoom level changes. */
  const lodRef = useRef<{ k: number; drawn: Uint8Array; open: Uint8Array } | null>(null);
  const [hover, setHover] = useState<{ i: number; x: number; y: number } | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  /* Everything the draw needs, readable from the rAF callback without re-subscribing. */
  const props = useRef({ selected, litPrefix, edges, ring, echo });
  props.current = { selected, litPrefix, edges, ring, echo };

  const W = m.sk.W;
  const H = m.sk.H;

  const fitTransform = useCallback(
    (w: number, h: number) => {
      const k = Math.min((w - 2 * SIDE) / W, (h - TOP - 40) / H);
      return zoomIdentity.translate((w - W * k) / 2, TOP + (h - TOP - 24 - H * k) / 2).scale(k);
    },
    [W, H],
  );

  /** Which nodes are drawn and open at zoom k. Folding depends on the zoom only, not the pan. */
  const lod = useCallback(
    (k: number) => {
      const cur = lodRef.current;
      if (cur && cur.k === k) return cur;
      const drawn = cur && cur.drawn.length === m.n ? cur.drawn.fill(0) : new Uint8Array(m.n);
      const open = cur && cur.open.length === m.n ? cur.open.fill(0) : new Uint8Array(m.n);
      open[0] = 1;
      for (let i = 1; i < m.n; ) {
        drawn[i] = 1;
        if (opensAt(m, i, k)) {
          open[i] = 1;
          i++;
        } else i = m.end[i];
      }
      const next = { k, drawn, open };
      lodRef.current = next;
      return next;
    },
    [m],
  );

  /** The drawn node standing for i: itself, or the folded group it is in. */
  const tileOf = useCallback(
    (i: number, drawn: Uint8Array) => {
      let c = i;
      while (c > 0 && !drawn[c]) c = m.sk.parent[c];
      return c > 0 ? c : -1;
    },
    [m],
  );

  /* ───────────────────────────── Draw ───────────────────────────── */

  const draw = useCallback(() => {
    frameReq.current = 0;
    const cv = canvas.current;
    const theme = themeRef.current;
    const ts = typeRef.current;
    if (!cv || !theme || !ts) return;
    const ctx = cv.getContext('2d')!;
    const { w: SW, h: SH } = sizeRef.current;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, SW, SH);
    const t = tRef.current;
    const k = t.k;
    const { selected, litPrefix, edges, ring, echo } = props.current;
    const { drawn, open } = lod(k);
    const sk = m.sk;
    const sx = (x: number) => x * k + t.x;
    const sy = (y: number) => y * k + t.y;
    const lit = (i: number) => !litPrefix || litPrefix[m.end[i]] - litPrefix[i] > 0;
    const isSel = (i: number) => selected !== null && (i === selected || (!open[i] && m.hasChildren(i) && m.contains(i, selected)));
    const isEcho = (i: number) => echo !== null && sk.id[i] !== echo && sk.refId[i] === echo;

    /* Visible drawn nodes, in preorder (parents before children). */
    const shown: number[] = [];
    for (let i = 1; i < m.n; ) {
      if (!drawn[i] || sx(m.x1(i)) < -20 || sx(m.x0(i)) > SW + 20 || sy(m.y1(i)) < -20 || sy(m.y0(i)) > SH + 20) {
        i = m.end[i];
        continue;
      }
      shown.push(i);
      i = open[i] ? i + 1 : m.end[i];
    }

    /* Fills and outlines. */
    for (const i of shown) {
      const d = sk.depth[i];
      if (d === 1) continue;
      const x = sx(m.x0(i));
      const y = sy(m.y0(i));
      const w = (m.x1(i) - m.x0(i)) * k;
      const h = (m.y1(i) - m.y0(i)) * k;
      if (w < 0.6 || h < 0.6) continue;
      let fill: string | null = null;
      let stroke: string | null = null;
      let dash: number[] = [];
      if (open[i]) {
        if (d === 2) {
          fill = theme.wellSoft;
          stroke = theme.lineStrong;
        } else fill = d % 2 ? theme.well : theme.wellSoft;
      } else if (sk.kind[i] === KIND.empty) {
        stroke = theme.lineStrong;
        dash = [3, 3];
      } else {
        const full = sk.status[i] >= 0 || sk.count[i] > 0;
        fill = full ? theme.paper : null;
        stroke = full ? theme.line : theme.lineStrong;
      }
      const sel = isSel(i);
      const echoed = isEcho(i);
      ctx.globalAlpha = !open[i] && !lit(i) ? 0.35 : 1;
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fillRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
      }
      if (sel || echoed || stroke) {
        ctx.strokeStyle = sel ? theme.ink : echoed ? theme.lineInk : stroke!;
        ctx.lineWidth = sel ? 1.6 : 1;
        ctx.setLineDash(echoed ? [4, 3] : sel ? [] : dash);
        ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
        ctx.setLineDash([]);
      }
    }
    ctx.globalAlpha = 1;

    /* Labels. Pinned headers are drawn last, over everything. */
    ctx.textBaseline = 'middle';
    const pinned: (() => void)[] = [];
    for (const i of shown) {
      const d = sk.depth[i];
      const x = sx(m.x0(i));
      const y = sy(m.y0(i));
      const w = (m.x1(i) - m.x0(i)) * k;
      const h = (m.y1(i) - m.y0(i)) * k;
      const on = lit(i);
      const n = sk.count[i];
      const label = sk.label[i];

      // A band: its title above its cards, no box.
      if (d === 1) {
        const sh = strip(1, m.y1(i) - m.y0(i)) * k;
        if (sh < 14) continue;
        const ty = y + Math.max(0, sh - 26) + 12;
        ctx.font = ts.font(16, 800);
        ctx.fillStyle = theme.ink;
        const title = ts.fit(label, w, 16, 800);
        ctx.fillText(title, x, ty);
        const sub = sk.sub[i];
        if (sub) {
          const tw = ts.width(title, 16, 800) + 10;
          ctx.font = ts.font(13);
          ctx.fillStyle = theme.ink3;
          ctx.fillText(ts.fit(sub, w - tw, 13), x + tw, ty + 1);
        }
        continue;
      }

      // An open group: a header strip with its name, and its result count when there is room.
      if (open[i]) {
        const sh = strip(d, m.y1(i) - m.y0(i)) * k;
        const card = d === 2;
        const px = card ? 13 : 12;
        const fw = card ? 500 : 400;
        const need = Math.min(ts.width(label, px, fw), ts.width(label.slice(0, 9), px, fw));
        let countText = n ? (card ? plural(n, 'result') : String(n)) : '';
        if (countText && w - 26 - ts.width(countText, 11, 400, true) < ts.width(label, px, fw)) countText = n && card ? String(n) : '';
        if (countText && w - 26 - ts.width(countText, 11, 400, true) < need) countText = '';
        const room = w - 16 - (countText ? ts.width(countText, 11, 400, true) + 10 : 0);
        if (sh < 14 || room < need) continue;
        const home = y + (sh - 18) / 2;
        const pin = STICKY_TOP + (d - 2) * 22;
        const top = Math.min(Math.max(home, pin), y + h - 26);
        const stuck = top > home + 1;
        const left = Math.max(x + 8, 8);
        const right = Math.min(x + w - 8, SW - 8);
        if (right - left < need) continue;
        const paint = () => {
          const hh = stuck ? 20 : 18;
          let cx = left;
          if (stuck) {
            ctx.fillStyle = theme.wellSoft;
            ctx.globalAlpha = 0.95;
            ctx.fillRect(left, top, right - left, hh);
            ctx.globalAlpha = 1;
            ctx.strokeStyle = theme.line;
            ctx.lineWidth = 1;
            ctx.strokeRect(left + 0.5, top + 0.5, right - left - 1, hh - 1);
            cx += 6;
          }
          const avail = right - cx - (stuck ? 6 : 0) - (countText ? ts.width(countText, 11, 400, true) + 8 : 0);
          const name = ts.fit(label, avail, px, fw);
          ctx.font = ts.font(px, fw);
          ctx.fillStyle = !on ? theme.ink4 : card ? theme.ink : theme.ink2;
          ctx.fillText(name, cx, top + hh / 2);
          const sub = sk.sub[i];
          const nw = ts.width(name, px, fw);
          if (card && sub && avail - nw > 140) {
            ctx.font = ts.font(12);
            ctx.fillStyle = theme.ink3;
            ctx.fillText(ts.fit(sub, avail - nw - 8, 12), cx + nw + 8, top + hh / 2);
          }
          if (countText) {
            ctx.font = ts.font(11, 400, true);
            ctx.fillStyle = theme.ink3;
            ctx.textAlign = 'right';
            ctx.fillText(countText, right - (stuck ? 6 : 0), top + hh / 2);
            ctx.textAlign = 'left';
          }
        };
        if (stuck) pinned.push(paint);
        else paint();
        continue;
      }

      ctx.globalAlpha = on ? 1 : 0.35;
      const status = m.status(i);

      // A result: a card once there is room for its title, otherwise its status marker.
      if (status) {
        const rows = Math.floor((h - 10) / 15);
        if (w >= 84 && rows >= 1) {
          glyph(ctx, status, x + 12, y + 12, 10, theme);
          if (rows >= 2) {
            if (w >= 110 && sk.sub[i]) {
              ctx.font = ts.font(10.5, 400, true);
              ctx.fillStyle = theme.ink3;
              ctx.fillText(ts.fit(sk.sub[i], w - 30, 10.5, 400, true), x + 21, y + 12);
            }
            ctx.font = ts.font(12.5);
            ctx.fillStyle = theme.ink;
            ts.wrap(label, w - 14, rows - 1, 12.5).forEach((line, r) => ctx.fillText(line, x + 7, y + 28 + r * 15));
          } else {
            ctx.font = ts.font(12);
            ctx.fillStyle = theme.ink;
            ctx.fillText(ts.fit(label, w - 30, 12), x + 21, y + 12);
          }
        } else if (w >= 24 && h >= 24) glyph(ctx, status, x + 12, y + 13, 10, theme);
        else glyph(ctx, status, x + w / 2, y + h / 2, Math.max(4, Math.min(10, Math.min(w, h) - 2)), theme);
        ctx.globalAlpha = 1;
        continue;
      }

      // A tile (an assumption, or a group folded at this zoom): its whole name or nothing.
      const room = w - 14;
      const rows = Math.floor((h - 8) / 15);
      const folded = m.hasChildren(i);
      const weight = folded ? 500 : 400;
      const wraps = room >= ts.longestWord(label, 12, weight);
      if (rows < 1 || !(wraps || room >= ts.width(label.slice(0, 8), 12, weight))) {
        ctx.globalAlpha = 1;
        continue;
      }
      const meta = folded ? [plural(m.childCount(i), 'kind'), n ? plural(n, 'result') : ''].filter(Boolean).join(' · ') : n ? plural(n, 'result') : '';
      const needRows = wraps ? Math.ceil(ts.width(label, 12, weight) / room) : 1;
      const metaRow = meta && rows > needRows && room >= ts.width(meta, 10.5, 400, true) ? 1 : 0;
      const sub = !folded && sk.sub[i] && rows > needRows + metaRow ? sk.sub[i] : null;
      const quiet = sk.kind[i] === KIND.empty || (sk.status[i] < 0 && n === 0);
      ctx.font = ts.font(12, weight);
      ctx.fillStyle = quiet ? theme.ink3 : theme.ink;
      const lines = wraps ? ts.wrap(label, room, Math.max(1, rows - metaRow), 12, weight) : [ts.fit(label, room, 12, weight)];
      lines.forEach((line, r) => ctx.fillText(line, x + 7, y + 11.5 + r * 15));
      let ly = y + 11.5 + lines.length * 15 - 1;
      if (metaRow) {
        ctx.font = ts.font(10.5, 400, true);
        ctx.fillStyle = theme.ink3;
        ctx.fillText(ts.fit(meta, room, 10.5, 400, true), x + 7, ly);
        ly += 13;
      }
      if (sub) {
        ctx.font = ts.font(10.5, 400, true);
        ctx.fillStyle = theme.ink3;
        ctx.fillText(ts.fit(sub, room, 10.5, 400, true), x + 7, ly);
      }
      ctx.globalAlpha = 1;
    }

    /* The graph: straight lines between anchors. Edges whose ends fold into one tile vanish. */
    const anchor = (i: number): [number, number] => {
      const x0 = sx(m.x0(i));
      const y0 = sy(m.y0(i));
      const w = (m.x1(i) - m.x0(i)) * k;
      const h = (m.y1(i) - m.y0(i)) * k;
      if (sk.status[i] >= 0) return w >= 24 && h >= 24 ? [x0 + 12, y0 + 12.5] : [x0 + w / 2, y0 + h / 2];
      if (open[i]) return [x0 + Math.min(10, w / 2), y0 + Math.min(strip(sk.depth[i], m.y1(i) - m.y0(i)) * k, h) / 2];
      return [x0 + w / 2, y0 + h / 2];
    };
    const css = (c: string) => (c.startsWith('var(') ? (c.includes('line-ink') ? theme.lineInk : theme.ink) : c);
    const ringTile = ring !== null ? tileOf(ring, drawn) : -1;
    const seen = new Set<string>();
    ctx.lineCap = 'round';
    for (const e of edges) {
      const a = tileOf(e.a, drawn);
      const b = tileOf(e.b, drawn);
      if (a < 0 || b < 0 || a === b) continue;
      const key = `${e.kind}:${a}>${b}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const [x1, y1] = anchor(a);
      const [x2, y2] = anchor(b);
      const s = EDGE_STYLE[e.kind];
      ctx.globalAlpha = e.faint ? 0.28 : 0.85;
      ctx.strokeStyle = css(s.stroke);
      ctx.fillStyle = css(s.stroke);
      ctx.lineWidth = s.width;
      ctx.setLineDash(s.dash ? s.dash.split(' ').map(Number) : []);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const [p, px, py] of [
        [a, x1, y1],
        [b, x2, y2],
      ] as const) {
        if (p === ringTile) continue;
        ctx.beginPath();
        ctx.arc(px, py, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    // The selection's ring.
    if (ringTile > 0 && sk.status[ringTile] >= 0) {
      const [rx, ry] = anchor(ringTile);
      ctx.strokeStyle = theme.ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(rx, ry, 8.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    pinned.forEach((p) => p());
  }, [m, lod, tileOf]);

  const schedule = useCallback(() => {
    if (!frameReq.current) frameReq.current = requestAnimationFrame(draw);
  }, [draw]);

  /* Redraw when what is drawn changes. */
  useEffect(schedule, [selected, litPrefix, edges, ring, echo, schedule]);

  /* ─────────────────────────── Camera and canvas ─────────────────────────── */

  useEffect(() => {
    const el = box.current;
    const cv = canvas.current;
    if (!el || !cv) return;
    themeRef.current = readTheme();
    typeRef.current = new Typesetter(cv.getContext('2d')!, themeRef.current);
    // Webfonts measure differently from fallbacks: re-measure and redraw once they are ready.
    document.fonts?.ready.then(() => {
      typeRef.current = new Typesetter(cv.getContext('2d')!, themeRef.current!);
      schedule();
    });
    const z = d3zoom<HTMLDivElement, unknown>()
      .scaleExtent([MIN_K, MAX_K])
      .on('zoom', (e) => {
        tRef.current = e.transform;
        schedule();
      });
    zoomRef.current = z;
    select(el).call(z).on('dblclick.zoom', null);
    let fitted = false;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.floor(entry.contentRect.width);
      const h = Math.floor(entry.contentRect.height);
      const dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      sizeRef.current = { w, h };
      setSize({ w, h });
      if (!fitted && w && h) {
        fitted = true;
        select(el).call(z.transform, fitTransform(w, h));
      }
      schedule();
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      select(el).on('.zoom', null);
      if (frameReq.current) cancelAnimationFrame(frameReq.current);
      frameReq.current = 0;
    };
  }, [fitTransform, schedule]);

  const animateTo = useCallback((target: ZoomTransform) => {
    const el = box.current;
    if (el && zoomRef.current) select(el).transition().duration(650).call(zoomRef.current.transform, target);
  }, []);

  /** Move the camera to show a world box, never closer than a few times the fitted scale. */
  const frame = useCallback(
    (b: { x0: number; y0: number; x1: number; y1: number }, pad: number, maxFactor = 9) => {
      const { w, h } = sizeRef.current;
      const fitK = fitTransform(w, h).k;
      const bw = Math.max(1, b.x1 - b.x0) * pad;
      const bh = Math.max(1, b.y1 - b.y0) * pad;
      const k = Math.max(MIN_K, Math.min(fitK * maxFactor, MAX_K, Math.min(w / bw, (h - TOP) / bh)));
      const cx = (b.x0 + b.x1) / 2;
      const cy = (b.y0 + b.y1) / 2;
      animateTo(zoomIdentity.translate(w / 2 - k * cx, TOP + (h - TOP) / 2 - k * cy).scale(k));
    },
    [animateTo, fitTransform],
  );

  const rectOf = useCallback((i: number) => ({ x0: m.x0(i), y0: m.y0(i), x1: m.x1(i), y1: m.y1(i) }), [m]);

  useEffect(() => {
    if (!flyTo || !size.w) return;
    // Frame the selection together with everything its edges reach…
    const ends = edges.filter((e) => !e.faint && (e.a === flyTo.i || e.b === flyTo.i)).flatMap((e) => [e.a, e.b]);
    const bx = [flyTo.i, ...ends].map(rectOf).reduce((b, r) => ({ x0: Math.min(b.x0, r.x0), y0: Math.min(b.y0, r.y0), x1: Math.max(b.x1, r.x1), y1: Math.max(b.y1, r.y1) }));
    // …unless that leaves the selection folded: then frame it alone, close enough to unfold it.
    const { w, h } = sizeRef.current;
    const fitK = fitTransform(w, h).k;
    const kBox = Math.min(fitK * 9, MAX_K, w / ((bx.x1 - bx.x0) * 1.15), (h - TOP) / ((bx.y1 - bx.y0) * 1.15));
    let folded = false;
    for (let p = m.sk.parent[flyTo.i]; p > 0 && m.sk.depth[p] > 2; p = m.sk.parent[p]) if (!opensAt(m, p, kBox)) folded = true;
    const own = rectOf(flyTo.i);
    frame(folded ? { x0: own.x0 - 30, y0: own.y0 - 30, x1: own.x1 + 30, y1: own.y1 + 30 } : bx, 1.15, folded ? Infinity : 9);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyTo?.n, size.w > 0]);

  const zoomBy = (f: number) => {
    const el = box.current;
    if (el && zoomRef.current) select(el).transition().duration(300).call(zoomRef.current.scaleBy, f);
  };

  /* ───────────────────────────── Hit testing ───────────────────────────── */

  /** Deepest drawn node under a screen point. */
  const hit = useCallback(
    (px: number, py: number): number => {
      const t = tRef.current;
      const { drawn, open } = lod(t.k);
      const wx = (px - t.x) / t.k;
      const wy = (py - t.y) / t.k;
      const inside = (i: number) => wx >= m.x0(i) && wx <= m.x1(i) && wy >= m.y0(i) && wy <= m.y1(i);
      let cur = 0;
      for (;;) {
        let next = -1;
        for (let c = cur + 1; c < m.end[cur]; c = m.end[c]) {
          if (drawn[c] && inside(c)) {
            next = c;
            break;
          }
        }
        if (next < 0) return cur > 0 && m.sk.depth[cur] > 1 ? cur : -1;
        cur = next;
        if (!open[cur]) return cur;
      }
    },
    [m, lod],
  );

  const local = (e: React.MouseEvent) => {
    const r = box.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  return (
    <div
      ref={box}
      className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing"
      onMouseMove={(e) => {
        if (e.target !== canvas.current) return setHover(null);
        const [x, y] = local(e);
        const i = hit(x, y);
        setHover(i > 0 ? { i, x, y } : null);
      }}
      onMouseLeave={() => setHover(null)}
      onClick={(e) => {
        if (e.target !== canvas.current) return;
        const [x, y] = local(e);
        const i = hit(x, y);
        if (i > 0) onSelect(i);
      }}
      onDoubleClick={(e) => {
        if (e.target !== canvas.current) return;
        const [x, y] = local(e);
        const i = hit(x, y);
        if (i > 0) frame(rectOf(i), 1.1);
      }}
    >
      <canvas ref={canvas} className="absolute inset-0" role="img" aria-label="Map of the assumption space, the theorem space and the proof library" />
      {children}

      <div className="absolute right-5 bottom-5 flex flex-col" role="group" aria-label="Zoom">
        <CamButton label="Zoom in" onClick={() => zoomBy(1.6)}>
          <path d="M7 1v12M1 7h12" />
        </CamButton>
        <CamButton label="Zoom out" onClick={() => zoomBy(1 / 1.6)}>
          <path d="M1 7h12" />
        </CamButton>
        <CamButton label="Fit the whole map" onClick={() => animateTo(fitTransform(size.w, size.h))}>
          <circle cx="7" cy="7" r="5.5" fill="none" />
          <circle cx="7" cy="7" r="1.8" className="fill-current" />
        </CamButton>
      </div>

      {hover ? (
        <div
          className="pointer-events-none absolute z-10 max-w-[340px] border border-line-strong bg-paper px-3 py-2.5"
          style={{ left: Math.min(hover.x + 16, size.w - 340), top: hover.y + 18 > size.h - 90 ? hover.y - 90 : hover.y + 18 }}
        >
          {tooltip(hover.i)}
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
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      className="-mt-px flex size-11 items-center justify-center border border-line-strong bg-paper text-ink transition-colors hover:border-ink"
    >
      <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="1.4" fill="none" aria-hidden>
        {children}
      </svg>
    </button>
  );
}
