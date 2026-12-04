'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { select } from 'd3-selection';
import 'd3-transition';
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { strip } from '@/lib/maplayout';
import type { DisplayStatus } from '@/lib/registry';
import { KIND, STATUS_CODES, type MapModel } from './model';

/**
 * The map, drawn on one <canvas> from the skeleton's numbers (components/map/model.ts), in the
 * manner of the structure-ui map and Axiom's CFSG proof map: every part is drawn at every zoom.
 *
 * - Every leaf (a result, a lemma, a definition, an assumption, a generated primitive) is a tile
 *   coloured by its status, filled in one path per colour, so the top view is a mosaic of the
 *   whole library and zooming in reveals its text.
 * - Groups are frames whose ink grows with their size, and headers whose type scales with them.
 * - Zoom only decides text: a label is drawn once its box can hold it, whole or cut with an ellipsis.
 * - Cost follows the screen: subtrees off screen are skipped, and a group smaller than a few pixels
 *   is filled with the colour most of its leaves have instead of drawing them one by one.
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
const MAX_K = 2000;
const TOP = 64; // room for the floating legend
const SIDE = 76; // room for the camera buttons, mirrored on the left
/** A group smaller than this on screen (px) is filled with its leaves' main colour. */
const AGGREGATE = 2.5;

/* Area colours: muted earth tones, one per axis, theorem quantity, bridge kind and blueprint
   chapter, as in the structure-ui map. Kind sets the lightness; each leaf takes one of five shades
   for texture. Foundations (entries shared by several cards) are a neutral stone. */
const AXIS_HUE: Record<string, string> = {
  task: '#aab8c8',
  population: '#d9c6a8',
  sampling: '#d0b4a2',
  architecture: '#c3b7c6',
  algorithm: '#adc2ab',
  objective: '#cfbcbf',
  joint: '#c9c2b4',
};
const PILLAR_HUE: Record<string, string> = { T1: '#b9c9c8', T2: '#aab8c8', T3: '#adc2ab', T4: '#d9c6a8', T5: '#cfbcbf', T6: '#c3b7c6' };
/** Bridge kinds, in the order they compose. */
const BRIDGE_HUE: Record<string, string> = {
  'bridge.distance': '#b9c9c8',
  'bridge.local-to-global': '#aab8c8',
  'bridge.tester': '#adc2ab',
  'bridge.transfer': '#d9c6a8',
  'bridge.limit': '#cfbcbf',
  'bridge.certificate': '#c8c0ad',
};
const FOUNDATION_HUE = '#d2c9ba';
/** The "No card yet" group closing each part: neutral, so its chapters' pale hues read as waiting. */
const NOCARD_HUE = '#dcd9d2';
const CHAPTER_HUES = ['#aab8c8', '#d9c6a8', '#adc2ab', '#c3b7c6', '#d0b4a2', '#b9c9c8', '#d8cfb6', '#cfbcbf', '#d2c9ba'];
/** Lightness by leaf class (CLS in lib/trees.ts): negative darkens towards ink, positive lightens towards white. */
const CLS_TONE = [0, -0.16, 0, -0.08, 0.42, 0.5, -0.1, -0.16, 0.2];
const SHADES = [-0.07, -0.035, 0, 0.042, 0.084];
const CLS_RESULT = new Set([1, 2, 3, 7]);

export type ColorBy = 'area' | 'status';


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

function hexRgb(c: string): [number, number, number] {
  const h = c.replace('#', '');
  const v = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6);
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}
/** Lighten (t > 0, towards white) or darken (t < 0, towards ink) a colour. */
function tone(hex: string, t: number) {
  const to = t >= 0 ? 255 : 20;
  const a = Math.min(1, Math.abs(t));
  const [r, g, b] = hexRgb(hex).map((x) => Math.round(x + (to - x) * a));
  return `rgb(${r},${g},${b})`;
}
/** a over b, with a's share t, as hex. */
function mix(a: string, b: string, t: number) {
  const [r1, g1, b1] = hexRgb(a);
  const [r2, g2, b2] = hexRgb(b);
  return '#' + [r1 * t + r2 * (1 - t), g1 * t + g2 * (1 - t), b1 * t + b2 * (1 - t)].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
}
/** One of five shades per leaf, from a hash of its index, biased to the middle for a calm texture. */
function shadeOf(i: number) {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  const r = (h >>> 0) / 4294967296;
  return r < 0.08 ? 0 : r < 0.3 ? 1 : r < 0.7 ? 2 : r < 0.92 ? 3 : 4;
}

interface Paints {
  colors: string[];
  /** Colour index of every leaf, and of every group (its first leaf's, for groups drawn as one tile). */
  area: Int32Array;
  status: Int32Array;
  /** Results not verified in Lean: hatched in the area colouring. */
  hatched: Uint8Array;
}

const GEN_CORE_HUES = ['#aab8c8', '#adc2ab', '#b9c9c8', '#d9c6a8', '#c3b7c6', '#d8cfb6'];
const GEN_INSTANCE_HUES = ['#d0b4a2', '#cfbcbf', '#c8b6c4'];
const GEN_BRIDGE_HUE: Record<string, string> = {
  'gen:b:brackets-sealed': '#adc2ab',
  'gen:b:brackets-gap': '#d9c6a8',
  'gen:b:brackets-onesided': '#aab8c8',
  'gen:b:cards': '#b9c9c8',
  'gen:b:transfers': '#c3b7c6',
  'gen:b:specs': '#c8c0ad',
  'gen:b:coverage': '#d2c9ba',
};

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function genHueFor(id: string, scope: number): string {
  if (id in GEN_BRIDGE_HUE) return GEN_BRIDGE_HUE[id];
  const ctxKey = id.replace(/^gen:[at]:/, '');
  if (scope === 3) return FOUNDATION_HUE;
  if (scope === 2) return GEN_INSTANCE_HUES[hashStr(ctxKey) % GEN_INSTANCE_HUES.length];
  return GEN_CORE_HUES[hashStr(ctxKey) % GEN_CORE_HUES.length];
}

function computePaints(m: MapModel, t: Theme): Paints {
  const sk = m.sk;
  const colors: string[] = [];
  const index = new Map<string, number>();
  const intern = (c: string) => {
    let k = index.get(c);
    if (k === undefined) {
      k = colors.length;
      colors.push(c);
      index.set(c, k);
    }
    return k;
  };
  const area = new Int32Array(m.n).fill(-1);
  const status = new Int32Array(m.n).fill(-1);
  const hatched = new Uint8Array(m.n);
  /* Hue of each depth-2 card: its axis, its theorem family, or its chapter. */
  const hue = new Array<string>(m.n).fill('#cfccc3');
  let chapter = 0;
  for (let i = 0; i < m.n; i++) {
    if (sk.depth[i] === 2) {
      const band = m.band[i];
      const id = sk.id[i];
      if (id.startsWith('gen:')) {
        hue[i] = genHueFor(id, sk.scope?.[i] ?? 0);
      } else {
        hue[i] =
          band === 'assumptions'
            ? (AXIS_HUE[id] ?? '#cfccc3')
            : id.endsWith(':foundations')
              ? FOUNDATION_HUE
              : id.endsWith(':nocard')
                ? NOCARD_HUE
                : band === 'theorems'
                  ? (PILLAR_HUE[id] ?? '#cfccc3')
                  : band === 'bridge'
                    ? (BRIDGE_HUE[id] ?? '#cfccc3')
                    : '#cfccc3';
      }
    } else if (sk.depth[i] > 2)
      hue[i] = sk.id[i].endsWith(':foundations')
        ? FOUNDATION_HUE
        : sk.id[sk.parent[i]].endsWith(':nocard')
          ? // Blueprint chapters with no card yet: their chapter's hue, paled.
            mix(CHAPTER_HUES[chapter++ % CHAPTER_HUES.length], '#ffffff', 0.82)
          : hue[sk.parent[i]];
  }
  for (let i = m.n - 1; i > 0; i--) {
    if (m.hasChildren(i)) {
      area[i] = area[i + 1];
      status[i] = status[i + 1];
      continue;
    }
    const c = sk.cls[i];
    const sh = SHADES[shadeOf(i)];
    // An assumption holding results reads a touch darker than one holding none.
    const base = c === 8 ? (sk.count[i] > 0 ? -0.05 : 0.22) : (CLS_TONE[c] ?? 0);
    area[i] = intern(tone(hue[i], base + sh));
    const st = sk.status[i];
    if (st >= 0) {
      const name = STATUS_CODES[st];
      status[i] = intern(tone(mix(t.status[name], t.wellSoft, name === 'definition' || name === 'unexplored' ? 0.38 : 0.62), sh));
      if (CLS_RESULT.has(c) && name !== 'verified' && name !== 'refuted') hatched[i] = 1;
    } else status[i] = intern(tone(c === 5 ? '#dedcd6' : sk.count[i] > 0 ? '#f6f5f1' : '#d6d4cd', sh));
  }
  return { colors, area, status, hatched };
}

let hatchTile: HTMLCanvasElement | null = null;
/** Diagonal white stripes, as the structure-ui map hatches estimates. */
function hatchPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const dpr = window.devicePixelRatio || 1;
  if (!hatchTile) {
    const n = Math.round(7 * dpr);
    hatchTile = document.createElement('canvas');
    hatchTile.width = hatchTile.height = n;
    const c = hatchTile.getContext('2d')!;
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 1.4 * dpr;
    c.beginPath();
    for (const o of [-n, 0, n]) {
      c.moveTo(o, n);
      c.lineTo(o + n, 0);
    }
    c.stroke();
  }
  const p = ctx.createPattern(hatchTile, 'repeat');
  p?.setTransform(new DOMMatrix([1 / dpr, 0, 0, 1 / dpr, 0, 0]));
  return p;
}

/* ─────────────────────────────── Component ─────────────────────────────── */

interface Props {
  model: MapModel;
  /** Colour leaves by where they are (axis, family, chapter) or by Lean status. */
  colorBy: ColorBy;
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

export function MapCanvas({ model: m, colorBy, selected, litPrefix, edges, ring, echo, onSelect, flyTo, tooltip, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const zoomRef = useRef<ZoomBehavior<HTMLDivElement, unknown> | null>(null);
  const tRef = useRef<ZoomTransform>(zoomIdentity);
  const sizeRef = useRef({ w: 0, h: 0 });
  const frameReq = useRef(0);
  const themeRef = useRef<Theme | null>(null);
  const paintsRef = useRef<Paints | null>(null);
  const typeRef = useRef<Typesetter | null>(null);
  const [hover, setHover] = useState<{ i: number; x: number; y: number } | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  /* Everything the draw needs, readable from the rAF callback without re-subscribing. */
  const props = useRef({ colorBy, selected, litPrefix, edges, ring, echo });
  props.current = { colorBy, selected, litPrefix, edges, ring, echo };

  const W = m.sk.W;
  const H = m.sk.H;
  const ww = useCallback((i: number) => m.x1(i) - m.x0(i), [m]);
  const wh = useCallback((i: number) => m.y1(i) - m.y0(i), [m]);
  /** Header band of group i, in world units. */
  const hdr = useCallback((i: number) => strip(m.sk.depth[i], ww(i), wh(i)), [m, ww, wh]);

  const fitTransform = useCallback(
    (w: number, h: number) => {
      const k = Math.min((w - 2 * SIDE) / W, (h - TOP - 40) / H);
      return zoomIdentity.translate((w - W * k) / 2, TOP + (h - TOP - 24 - H * k) / 2).scale(k);
    },
    [W, H],
  );

  /** A group drawn as one tile at zoom k. */
  const aggregated = useCallback((i: number, k: number) => m.hasChildren(i) && m.sk.depth[i] > 2 && Math.min(ww(i), wh(i)) * k < AGGREGATE, [m, ww, wh]);

  /** The drawn tile standing for i at zoom k: the outermost group holding it that is drawn as one tile, or i. */
  const tileOf = useCallback(
    (i: number, k: number) => {
      const chain: number[] = [];
      for (let c = i; c > 0; c = m.sk.parent[c]) chain.push(c);
      for (let j = chain.length - 1; j >= 0; j--) if (aggregated(chain[j], k)) return chain[j];
      return i;
    },
    [m, aggregated],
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
    const { colorBy, selected, litPrefix, edges, ring, echo } = props.current;
    const sk = m.sk;
    const paints = paintsRef.current;
    if (!paints) return;
    const colors = paints.colors;
    const paint = colorBy === 'area' ? paints.area : paints.status;
    const sx = (x: number) => x * k + t.x;
    const sy = (y: number) => y * k + t.y;
    const lit = (i: number) => !litPrefix || litPrefix[m.end[i]] - litPrefix[i] > 0;

    /* 1 · Walk the visible tree: groups to frame, tiles to fill (per colour, lit or faded). */
    const groups: number[] = [];
    const tiles: number[] = [];
    const fills: number[][] = Array.from({ length: colors.length * 2 }, () => []);
    const hatch: number[] = [];
    const empties: number[] = [];
    for (let i = 1; i < m.n; ) {
      const x0 = sx(m.x0(i));
      const y0 = sy(m.y0(i));
      const x1 = sx(m.x1(i));
      const y1 = sy(m.y1(i));
      if (x1 < 0 || x0 > SW || y1 < 0 || y0 > SH) {
        i = m.end[i];
        continue;
      }
      if (m.hasChildren(i) && !aggregated(i, k)) {
        groups.push(i);
        i++;
        continue;
      }
      tiles.push(i);
      // An empty cell (a quantity × modality pair with no theorem yet) is a gap: an outline, not a tile.
      if (sk.kind[i] === KIND.empty) {
        empties.push(i);
        i = m.end[i];
        continue;
      }
      fills[paint[i] * 2 + (lit(i) ? 0 : 1)].push(i);
      if (colorBy === 'area' && paints.hatched[i]) hatch.push(i);
      i = m.end[i];
    }

    /* 2 · Cards (axes, T1–T6, chapters) are lightly filled, so their headers read as bands. */
    ctx.fillStyle = theme.wellSoft;
    for (const i of groups) {
      if (sk.depth[i] !== 2) continue;
      ctx.fillRect(sx(m.x0(i)), sy(m.y0(i)), ww(i) * k, wh(i) * k);
    }

    /* 3 · Tiles, one path per colour. A hairline gap separates tiles that have room for one. */
    for (let f = 0; f < fills.length; f++) {
      const list = fills[f];
      if (!list.length) continue;
      const b = f >> 1;
      ctx.fillStyle = colors[b];
      ctx.globalAlpha = f & 1 ? 0.3 : 1;
      ctx.beginPath();
      for (const i of list) {
        const x0 = sx(m.x0(i));
        const y0 = sy(m.y0(i));
        const w = ww(i) * k;
        const h = wh(i) * k;
        if (w > 3 && h > 3) ctx.rect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
        else ctx.rect(x0, y0, Math.max(w, 0.5), Math.max(h, 0.5));
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 3b · Results not verified in Lean yet are hatched, so status reads in the area colouring too. */
    if (hatch.length) {
      const pat = hatchPattern(ctx);
      if (pat) {
        ctx.fillStyle = pat;
        ctx.beginPath();
        for (const i of hatch) ctx.rect(sx(m.x0(i)), sy(m.y0(i)), ww(i) * k, wh(i) * k);
        ctx.fill();
      }
    }

    /* 3c · Gaps: dashed outlines, so missing theorems stay visible. */
    if (empties.length) {
      ctx.strokeStyle = theme.lineInk;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      for (const i of empties) {
        const w = ww(i) * k;
        const h = wh(i) * k;
        if (w < 3 || h < 3) continue;
        ctx.strokeRect(sx(m.x0(i)) + 1.5, sy(m.y0(i)) + 1.5, w - 3, h - 3);
      }
      ctx.setLineDash([]);
    }

    /*
     * Coverage marks: the core's quantity × modality cells for a primitive, a small grid (quantities
     * across, modalities down) in the top-right corner of its tile or header. Covered and touched
     * cells always show once the grid fits; a primitive with every cell open only when zoomed in,
     * since most open cells are not real questions.
     */
    const marks = new Map<number, { x: number; y: number; p: number }>();
    const cov = sk.cov;
    const QN = sk.covAxes?.quantities.length ?? 0;
    const MN = sk.covAxes?.modalities.length ?? 0;
    if (cov && QN && MN) {
      const place = (i: number, isGroup: boolean) => {
        const code = cov[i];
        if (!code) return;
        const w = ww(i) * k;
        const h = wh(i) * k;
        const p = isGroup ? Math.min(6, (hdr(i) * k - 4) / MN) : Math.min(6, Math.min(w, h) * 0.12);
        if (p < 2.5 || (p < 4 && !/[cit]/.test(code))) return;
        const gw = QN * p;
        if (w < gw + (isGroup ? 60 : 12) || h < MN * p + 6) return;
        const inset = isGroup ? Math.max(3, (hdr(i) * k - MN * p) / 2) : Math.max(3, p * 0.8);
        marks.set(i, { x: sx(m.x1(i)) - gw - inset, y: sy(m.y0(i)) + inset, p });
      };
      for (const i of groups) if (sk.depth[i] > 1) place(i, true);
      for (const i of tiles) place(i, false);
    }
    const markRoom = (i: number) => {
      const mk = marks.get(i);
      return mk ? QN * mk.p + 6 : 0;
    };

    /* 4 · Group frames and headers. Frames darken with size; header type scales with the band. */
    ctx.textBaseline = 'middle';
    for (const i of groups) {
      const d = sk.depth[i];
      const x0 = sx(m.x0(i));
      const y0 = sy(m.y0(i));
      const w = ww(i) * k;
      const h = wh(i) * k;
      const minDim = Math.min(w, h);
      const hs = hdr(i) * k;
      const on = lit(i);
      if (d === 1) {
        // A band: its title in its header band, no frame.
        const fs = Math.min(16, hs * 0.55);
        if (fs < 8) continue;
        const ty = y0 + hs / 2;
        ctx.font = ts.font(fs, 800);
        ctx.fillStyle = theme.ink;
        const title = ts.fit(sk.label[i], w, fs, 800);
        ctx.fillText(title, x0, ty);
        if (sk.sub[i]) {
          const tw = ts.width(title, fs, 800) + fs * 0.6;
          const ss = fs * 0.8;
          ctx.font = ts.font(ss);
          ctx.fillStyle = theme.ink3;
          ctx.fillText(ts.fit(sk.sub[i], w - tw, ss), x0 + tw, ty + 1);
        }
        continue;
      }
      if (minDim < 8) continue;
      if (minDim >= 20) {
        const a = Math.min(0.5, 0.08 + (minDim / 700) * 0.5);
        ctx.strokeStyle = `rgba(1,1,1,${a.toFixed(3)})`;
        ctx.lineWidth = minDim > 300 ? 1.25 : 1;
        ctx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
      }
      const card = d === 2;
      const fs = Math.min(card ? 13.5 : 12.5, hs * 0.7);
      if (fs < 7 || w < 34) continue;
      const pad = Math.max(4, fs * 0.45);
      const n = sk.count[i];
      const meta = w > 200 && n ? (card ? `${n} ${n === 1 ? 'result' : 'results'}` : String(n)) : '';
      const ms = fs * 0.84;
      const metaW = meta ? ts.width(meta, ms, 400, true) : 0;
      const room = markRoom(i);
      const avail = w - 2 * pad - room - (metaW ? metaW + 10 : 0);
      const weight = card ? 500 : 400;
      ctx.globalAlpha = on ? 1 : 0.45;
      ctx.font = ts.font(fs, weight);
      ctx.fillStyle = card ? theme.ink : theme.ink2;
      const label = ts.fit(sk.label[i], avail, fs, weight);
      ctx.fillText(label, x0 + pad, y0 + hs / 2 + 0.5);
      const lw = ts.width(label, fs, weight);
      if (card && sk.sub[i] && avail - lw > 120) {
        ctx.font = ts.font(fs * 0.9);
        ctx.fillStyle = theme.ink3;
        ctx.fillText(ts.fit(sk.sub[i], avail - lw - 8, fs * 0.9), x0 + pad + lw + 8, y0 + hs / 2 + 0.5);
      }
      if (meta) {
        ctx.font = ts.font(ms, 400, true);
        ctx.fillStyle = theme.ink3;
        ctx.textAlign = 'right';
        ctx.fillText(meta, x0 + w - pad - room, y0 + hs / 2 + 0.5);
        ctx.textAlign = 'left';
      }
      ctx.globalAlpha = 1;
    }

    /* 5 · Tile labels, once a tile can hold one. */
    for (const i of tiles) {
      const x = sx(m.x0(i));
      const y = sy(m.y0(i));
      const w = ww(i) * k;
      const h = wh(i) * k;
      const status = m.status(i);
      if (w < (status ? 50 : 64) || h < 30) continue;
      ctx.globalAlpha = lit(i) ? 1 : 0.35;
      // Text never leaves its tile: a word longer than the tile is cut at its edge.
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 2, y, w - 5 - markRoom(i), h);
      ctx.clip();
      // The canvas cannot typeset TeX: drop the $ delimiters (the panel renders the maths).
      const label = sk.label[i].replace(/\$/g, '');
      const rows = Math.floor((h - 10) / 15);
      if (status) {
        glyph(ctx, status, x + 11, y + 11, 10, theme);
        if (w >= 110 && sk.sub[i]) {
          ctx.font = ts.font(10.5, 400, true);
          ctx.fillStyle = theme.ink2;
          ctx.fillText(ts.fit(sk.sub[i], w - 30, 10.5, 400, true), x + 20, y + 11);
        }
        ctx.font = ts.font(12.5);
        ctx.fillStyle = theme.ink;
        ts.wrap(label, w - 14, Math.max(1, rows - 1), 12.5).forEach((line, r) => ctx.fillText(line, x + 7, y + 27 + r * 15));
      } else {
        const folded = m.hasChildren(i);
        const weight = folded ? 500 : 400;
        ctx.font = ts.font(12, weight);
        ctx.fillStyle = sk.kind[i] === KIND.empty ? theme.ink3 : theme.ink;
        const n = sk.count[i];
        const meta = folded ? `${m.childCount(i)} parts${n ? ` · ${n} results` : ''}` : n ? `${n} ${n === 1 ? 'result' : 'results'}` : '';
        const metaRow = meta && rows >= 2 ? 1 : 0;
        const lines = ts.wrap(label, w - 14, Math.max(1, rows - metaRow), 12, weight);
        lines.forEach((line, r) => ctx.fillText(line, x + 7, y + 12 + r * 15));
        if (metaRow) {
          ctx.font = ts.font(10.5, 400, true);
          ctx.fillStyle = theme.ink2;
          ctx.fillText(ts.fit(meta, w - 14, 10.5, 400, true), x + 7, y + 12 + lines.length * 15);
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    /* 5b · Coverage marks, on a light plate so they read on any tile colour. */
    for (const [i, { x, y, p }] of marks) {
      const code = cov![i];
      ctx.globalAlpha = lit(i) ? 1 : 0.35;
      ctx.fillStyle = theme.paper;
      ctx.globalAlpha *= 0.7;
      ctx.fillRect(x - 1, y - 1, QN * p + 2, MN * p + 2);
      ctx.globalAlpha = lit(i) ? 1 : 0.35;
      const s = p - (p >= 3.5 ? 1 : 0.5);
      for (let q = 0; q < QN; q++) {
        for (let r = 0; r < MN; r++) {
          const c = code[q * MN + r];
          const cx = x + q * p;
          const cy = y + r * p;
          if (c === 't' && p >= 4) {
            ctx.strokeStyle = theme.ink;
            ctx.lineWidth = 1;
            ctx.strokeRect(cx + 0.5, cy + 0.5, s - 1, s - 1);
            continue;
          }
          ctx.fillStyle = c === 'o' ? theme.lineStrong : theme.ink;
          const a = c === 'c' ? 1 : c === 'i' ? 0.55 : c === 't' ? 0.3 : 1;
          const base = ctx.globalAlpha;
          ctx.globalAlpha = base * a;
          ctx.fillRect(cx, cy, s, s);
          ctx.globalAlpha = base;
        }
      }
    }
    ctx.globalAlpha = 1;

    /* 6 · Outlines: the selection (or the tile holding it) and the theorem-space groups echoing it. */
    const outline = (i: number, color: string, width: number, dash: number[] = []) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.strokeRect(sx(m.x0(i)) + 0.5, sy(m.y0(i)) + 0.5, Math.max(1, ww(i) * k - 1), Math.max(1, wh(i) * k - 1));
      ctx.setLineDash([]);
    };
    if (echo !== null) for (const i of groups) if (sk.refId[i] === echo && sk.id[i] !== echo) outline(i, theme.lineInk, 1, [4, 3]);

    /* 7 · The graph: straight lines between anchors. Edges inside one tile vanish. */
    const anchor = (i: number): [number, number] => {
      const x0 = sx(m.x0(i));
      const y0 = sy(m.y0(i));
      const w = ww(i) * k;
      const h = wh(i) * k;
      if (m.hasChildren(i) && !aggregated(i, k)) return [x0 + Math.min(10, w / 2), y0 + Math.min(hdr(i) * k, h) / 2];
      if (sk.status[i] >= 0 && w >= 50 && h >= 30) return [x0 + 11, y0 + 11];
      return [x0 + w / 2, y0 + h / 2];
    };
    const css = (c: string) => (c.includes('line-ink') ? theme.lineInk : theme.ink);
    const ringTile = ring !== null ? tileOf(ring, k) : -1;
    const seen = new Set<string>();
    ctx.lineCap = 'round';
    for (const e of edges) {
      const a = tileOf(e.a, k);
      const b = tileOf(e.b, k);
      if (a === b) continue;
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
    if (selected !== null) {
      const s = tileOf(selected, k);
      outline(s, theme.ink, 1.6);
      if (s === selected && sk.status[s] >= 0) {
        const [rx, ry] = anchor(s);
        ctx.strokeStyle = theme.ink;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(rx, ry, ww(s) * k >= 50 ? 8.5 : Math.max(4, Math.min(8.5, ww(s) * k)), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }, [m, ww, wh, hdr, aggregated, tileOf]);

  const schedule = useCallback(() => {
    if (!frameReq.current) frameReq.current = requestAnimationFrame(draw);
  }, [draw]);

  /* Redraw when what is drawn changes. */
  useEffect(schedule, [colorBy, selected, litPrefix, edges, ring, echo, schedule]);

  /* ─────────────────────────── Camera and canvas ─────────────────────────── */

  useEffect(() => {
    const el = box.current;
    const cv = canvas.current;
    if (!el || !cv) return;
    themeRef.current = readTheme();
    paintsRef.current = computePaints(m, themeRef.current);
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
  }, [m, fitTransform, schedule]);

  const animateTo = useCallback((target: ZoomTransform) => {
    const el = box.current;
    if (el && zoomRef.current) select(el).transition().duration(650).call(zoomRef.current.transform, target);
  }, []);

  /** Move the camera to show a world box, never closer than `maxFactor` times the fitted scale. */
  const frame = useCallback(
    (b: { x0: number; y0: number; x1: number; y1: number }, pad: number, maxFactor = 9) => {
      const { w, h } = sizeRef.current;
      const fitK = fitTransform(w, h).k;
      const bw = Math.max(1e-6, b.x1 - b.x0) * pad;
      const bh = Math.max(1e-6, b.y1 - b.y0) * pad;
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
    // …unless the selection would be too small to read there: then frame it alone, readable.
    const { w, h } = sizeRef.current;
    const fitK = fitTransform(w, h).k;
    const kBox = Math.min(fitK * 9, MAX_K, w / ((bx.x1 - bx.x0) * 1.15), (h - TOP) / ((bx.y1 - bx.y0) * 1.15));
    const own = rectOf(flyTo.i);
    const tiny = (own.x1 - own.x0) * kBox < 90 || (own.y1 - own.y0) * kBox < 40;
    const pw = (own.x1 - own.x0) * 1.5;
    const ph = (own.y1 - own.y0) * 1.5;
    frame(tiny ? { x0: own.x0 - pw, y0: own.y0 - ph, x1: own.x1 + pw, y1: own.y1 + ph } : bx, 1.15, tiny ? Infinity : 9);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyTo?.n, size.w > 0]);

  const zoomBy = (f: number) => {
    const el = box.current;
    if (el && zoomRef.current) select(el).transition().duration(300).call(zoomRef.current.scaleBy, f);
  };

  /* ───────────────────────────── Hit testing ───────────────────────────── */

  /** The node under a screen point: a group when on its header band, else the deepest tile. */
  const hit = useCallback(
    (px: number, py: number): number => {
      const t = tRef.current;
      const wx = (px - t.x) / t.k;
      const wy = (py - t.y) / t.k;
      const inside = (i: number) => wx >= m.x0(i) && wx <= m.x1(i) && wy >= m.y0(i) && wy <= m.y1(i);
      let cur = 0;
      for (;;) {
        if (cur > 0 && m.sk.depth[cur] > 1 && wy <= m.y0(cur) + hdr(cur)) return cur;
        let next = -1;
        for (let c = cur + 1; c < m.end[cur]; c = m.end[c]) {
          if (inside(c)) {
            next = c;
            break;
          }
        }
        if (next < 0) return cur > 0 && m.sk.depth[cur] > 1 ? cur : -1;
        cur = next;
        if (!m.hasChildren(cur) || aggregated(cur, t.k)) return cur;
      }
    },
    [m, hdr, aggregated],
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
        if (i > 0) frame(rectOf(i), 1.1, Infinity);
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
