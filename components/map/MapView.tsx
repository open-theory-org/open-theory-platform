'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { STATUS_META, StatusGlyph, cn } from '@/components/ui';
import { MapCanvas, EDGE_STYLE, type ColorBy, type DrawEdge, type OverlayKind } from './MapCanvas';
import { Inspector } from './Inspector';
import { FinderDialog, useFinder } from '@/components/finder/FinderDialog';
import { MapModel, REF_CODES, STATUS_CODES, loadDetail, loadMap, loadSearch, type MapMode } from './model';
import type { DisplayStatus } from '@/lib/registry';
import type { NodeDetail, SearchRow, Selection } from '@/lib/mapdata';

const LEGEND: DisplayStatus[] = ['unexplored', 'conjectured', 'in-progress', 'proved', 'verified', 'refuted', 'definition'];
const EDGE_LEGEND: OverlayKind[] = ['depends', 'generalizes', 'assumes'];

type ScopeFilter = 0 | 1 | 2 | 3;
const SCOPE_OPTIONS: { code: ScopeFilter; label: string }[] = [
  { code: 0, label: 'All' },
  { code: 1, label: 'Core DL' },
  { code: 2, label: 'Instances' },
  { code: 3, label: 'M1' },
];

/**
 * The map page. Supports both the live Lean-certified Generative Atlas (default, with Audit toggle
 * and Scope filtering) and the hand-authored Curated Cards atlas. Each view loads a compact static
 * skeleton once and fetches 256-node detail chunks on demand.
 */
export function MapView() {
  const params = useSearchParams();
  const initialMode: MapMode = useMemo(() => {
    const view = params.get('view');
    const sel = params.get('select');
    if (view === 'curated') return 'curated';
    if (view === 'audit') return 'generative-audit';
    if (sel && !sel.startsWith('gen:')) return 'curated';
    return 'generative';
  }, [params]);

  const [mode, setMode] = useState<MapMode>(initialMode);
  const [models, setModels] = useState<Partial<Record<MapMode, MapModel>>>({});
  const [pendingCuratedSelect, setPendingCuratedSelect] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    loadMap(mode).then((m) => {
      if (live) setModels((prev) => ({ ...prev, [mode]: m }));
    });
    return () => {
      live = false;
    };
  }, [mode]);

  const model = models[mode] ?? null;

  if (!model) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-3 ot-pad pt-4 pb-5">
        <div className="h-11 max-w-[620px] bg-well" />
        <div className="flex min-h-[520px] flex-1 items-center justify-center rounded-figure bg-well text-note text-ink-3">Loading the map…</div>
      </div>
    );
  }

  return (
    <MapReady
      key={mode}
      model={model}
      mode={mode}
      onModeChange={(next) => {
        setPendingCuratedSelect(null);
        setMode(next);
      }}
      pendingSelect={mode === 'curated' ? pendingCuratedSelect : null}
      onShowCurated={(id) => {
        setPendingCuratedSelect(id);
        setMode('curated');
      }}
    />
  );
}

function parseSelection(m: MapModel, v: string | null): Selection | null {
  if (!v) return null;
  const i = m.index(v);
  if (i === undefined) return null;
  const ref = m.ref(i);
  return ref && ref.id === v ? ref : null;
}

function MapReady({
  model: m,
  mode,
  onModeChange,
  pendingSelect,
  onShowCurated,
}: {
  model: MapModel;
  mode: MapMode;
  onModeChange: (next: MapMode) => void;
  pendingSelect: string | null;
  onShowCurated: (id: string) => void;
}) {
  const params = useSearchParams();
  const isGenerative = mode !== 'curated';
  const [initial] = useState(() => parseSelection(m, pendingSelect ?? params.get('select')));
  const [selection, setSelection] = useState<Selection | null>(initial);
  const [flyTo, setFlyTo] = useState<{ i: number; n: number } | null>(initial ? { i: m.index(initial.id)!, n: 1 } : null);
  const [showAll, setShowAll] = useState(false);
  const [colorBy, setColorBy] = useState<ColorBy>('area');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>(0);
  const [detail, setDetail] = useState<NodeDetail | null>(null);
  const finder = useFinder();
  const { show: showFinder } = finder;

  /* ⌘K / Ctrl+K opens the theorem finder from anywhere on the map. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        showFinder();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showFinder]);

  const selIdx = selection ? (m.index(selection.id) ?? null) : null;

  /* A fly requested before the selection's edges are known is repeated once they arrive,
     so the camera frames the selection together with everything it links to. */
  const pendingFly = useRef<string | null>(initial?.id ?? null);

  /* The selection's detail, from its chunk. */
  useEffect(() => {
    if (selIdx === null) return;
    let live = true;
    loadDetail(m, selIdx).then((d) => {
      if (!live) return;
      setDetail(d);
      if (pendingFly.current === d.id) {
        pendingFly.current = null;
        if (d.edges.length) setFlyTo((f) => ({ i: selIdx, n: (f?.n ?? 0) + 1 }));
      }
    });
    return () => {
      live = false;
    };
  }, [m, selIdx]);
  const current = detail && selection && detail.id === selection.id ? detail : null;

  /** Select; `fly` moves the camera to it (used by search, the index and the inspector, not by clicks on the map). */
  const select = (s: Selection | null, fly = false) => {
    setSelection(s);
    const i = s ? m.index(s.id) : undefined;
    if (i !== undefined && fly) {
      setFlyTo((f) => ({ i, n: (f?.n ?? 0) + 1 }));
      pendingFly.current = s!.id;
    }
  };

  /* "All dependencies": every result-to-result edge, faint. */
  const faint = useMemo<DrawEdge[]>(() => {
    if (!showAll) return [];
    const out: DrawEdge[] = [];
    const d = m.sk.deps;
    for (let j = 0; j < d.length; j += 3) out.push({ a: d[j], b: d[j + 1], kind: d[j + 2] ? 'generalizes' : 'depends', faint: true });
    return out;
  }, [m, showAll]);

  /* What the selection (or active scope filter) lights up, and the graph drawn on the map. */
  const { edges, litPrefix } = useMemo(() => {
    if (current && selIdx !== null) {
      const own: DrawEdge[] = [];
      current.edges.forEach((e) => {
        const a = m.index(e.from);
        const b = m.index(e.to);
        if (a !== undefined && b !== undefined) own.push({ a, b, kind: e.kind });
      });
      const mark = new Uint8Array(m.n);
      mark[selIdx] = 1;
      current.regions.forEach((id) => {
        const i = m.index(id);
        if (i !== undefined) mark.fill(1, i, m.end[i]);
      });
      current.related.forEach((id) => {
        const i = m.index(id);
        if (i !== undefined) mark[i] = 1;
      });
      own.forEach((e) => (mark[e.a] = mark[e.b] = 1));
      const prefix = new Int32Array(m.n + 1);
      for (let i = 0; i < m.n; i++) prefix[i + 1] = prefix[i] + mark[i];
      return { edges: [...faint, ...own], litPrefix: prefix };
    }
    if (isGenerative && scopeFilter > 0 && m.sk.scope) {
      const sc = m.sk.scope;
      const prefix = new Int32Array(m.n + 1);
      for (let i = 0; i < m.n; i++) prefix[i + 1] = prefix[i] + (sc[i] === scopeFilter ? 1 : 0);
      return { edges: faint, litPrefix: prefix };
    }
    return { edges: faint, litPrefix: null };
  }, [m, current, selIdx, faint, isGenerative, scopeFilter]);

  const auditCount = m.sk.genSummary?.auditSequents ?? 0;

  return (
    <div className={cn('grid h-full min-h-0 grid-cols-1', selection && 'xl:grid-cols-[minmax(0,1fr)_400px]')}>
      <section className="flex min-h-0 min-w-0 flex-col gap-3 ot-pad pt-4 pb-5">
        <Toolbar
          mode={mode}
          summary={m.sk.genSummary}
          onModeChange={onModeChange}
          onPick={(s) => select(s, true)}
          onFind={(text) => finder.show({ text })}
        />
        <div className="relative min-h-[520px] flex-1 overflow-hidden rounded-figure bg-well">
          <MapCanvas
            model={m}
            colorBy={colorBy}
            selected={selIdx}
            litPrefix={litPrefix}
            edges={edges}
            ring={selection?.type === 'pillar' ? null : selIdx}
            echo={selection?.id ?? null}
            onSelect={(i) => {
              const ref = m.ref(i);
              if (ref) select(ref);
            }}
            flyTo={flyTo}
            tooltip={(i) => <Tooltip m={m} i={i} />}
          >
            {/* Floating legend: colouring, generative scope/audit controls, edge kinds, and dependencies toggle. */}
            <div className="absolute top-4 left-1/2 flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border border-line-strong bg-paper px-3.5 py-2 text-[12.5px] text-ink-2">
              <span className="inline-flex items-center gap-1" role="group" aria-label="Colour tiles by">
                <span className="mr-1 text-ink-3">Colour</span>
                {(['area', 'status'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={colorBy === c}
                    onClick={() => setColorBy(c)}
                    className={cn('px-1.5 py-0.5 transition-colors', colorBy === c ? 'bg-ink text-paper' : 'text-ink-3 hover:text-ink')}
                  >
                    {c === 'area' ? 'Area' : 'Lean status'}
                  </button>
                ))}
              </span>
              {isGenerative ? (
                <>
                  <span className="h-3.5 w-px bg-line-strong" aria-hidden />
                  <span className="inline-flex items-center gap-1" role="group" aria-label="Filter by scope">
                    <span className="mr-1 text-ink-3">Scope</span>
                    {SCOPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        aria-pressed={scopeFilter === opt.code}
                        onClick={() => setScopeFilter(opt.code)}
                        className={cn('px-1.5 py-0.5 transition-colors', scopeFilter === opt.code ? 'bg-ink text-paper' : 'text-ink-3 hover:text-ink')}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </span>
                  <span className="h-3.5 w-px bg-line-strong" aria-hidden />
                  <button
                    type="button"
                    aria-pressed={mode === 'generative-audit'}
                    onClick={() => onModeChange(mode === 'generative-audit' ? 'generative' : 'generative-audit')}
                    title="Include tier1-logical helpers and vacuity checks in the treemap"
                    className={cn('whitespace-nowrap transition-colors', mode === 'generative-audit' ? 'text-ink' : 'text-ink-3 hover:text-ink')}
                  >
                    {mode === 'generative-audit' ? '● ' : '○ '}Audit{auditCount ? ` (+${auditCount})` : ''}
                  </button>
                </>
              ) : null}
              <span className="h-3.5 w-px bg-line-strong" aria-hidden />
              {colorBy === 'area' ? (
                <span
                  className="inline-flex items-center gap-1.5 whitespace-nowrap"
                  title={
                    isGenerative
                      ? 'Each context shares one muted hue across Assumption Space and Theorem Space. Hatched tiles are kernel-verified but awaiting a non-vacuity witness or open.'
                      : 'Each axis, theorem quantity, bridge kind and blueprint chapter has its own colour; darker tiles are theorems, paler ones definitions and generated primitives; foundations are stone.'
                  }
                >
                  <span
                    className="size-3 border border-line"
                    style={{ background: 'repeating-linear-gradient(135deg, #adc2ab 0 2px, rgba(255,255,255,0.8) 2px 4px)' }}
                    aria-hidden
                  />
                  {isGenerative ? 'Hatched: unwitnessed / open' : 'Hatched: not verified in Lean yet'}
                </span>
              ) : (
                LEGEND.map((s) => (
                  <span key={s} className="inline-flex items-center gap-1.5 whitespace-nowrap" title={STATUS_META[s].description}>
                    <StatusGlyph status={s} size={11} />
                    {STATUS_META[s].label}
                  </span>
                ))
              )}
              {m.sk.covAxes ? (
                <>
                  <span className="h-3.5 w-px bg-line-strong" aria-hidden />
                  <span
                    className="inline-flex items-center gap-1.5 whitespace-nowrap"
                    title={`Each primitive carries the core's coverage grid: ${m.sk.covAxes.quantities.map((q) => q.id).join(', ')} across, ${m.sk.covAxes.modalities.join(', ')} down. Filled: covered by a proved theorem with the region in its Lean statement. Grey: covered, region read informally. Outlined: touched. Faint: not covered, shown only when zoomed in.`}
                  >
                    <CoverageSwatch q={m.sk.covAxes.quantities.length} r={m.sk.covAxes.modalities.length} />
                    Coverage
                  </span>
                </>
              ) : null}
              <span className="h-3.5 w-px bg-line-strong" aria-hidden />
              {EDGE_LEGEND.map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <svg width="22" height="8" aria-hidden>
                    <line x1="3" y1="4" x2="20" y2="4" stroke={EDGE_STYLE[k].stroke} strokeWidth={EDGE_STYLE[k].width} strokeDasharray={EDGE_STYLE[k].dash} />
                    <circle cx="3" cy="4" r="2.2" fill={EDGE_STYLE[k].stroke} />
                  </svg>
                  {EDGE_STYLE[k].label}
                </span>
              ))}
              <span className="h-3.5 w-px bg-line-strong" aria-hidden />
              <button
                type="button"
                aria-pressed={showAll}
                onClick={() => setShowAll((v) => !v)}
                className={cn('whitespace-nowrap transition-colors', showAll ? 'text-ink' : 'text-ink-3 hover:text-ink')}
              >
                {showAll ? '● ' : '○ '}All dependencies
              </button>
            </div>
          </MapCanvas>
        </div>
      </section>

      {selection ? (
        <aside className="min-h-0 overflow-y-auto border-l border-line-strong bg-paper px-6 py-6 max-xl:fixed max-xl:top-21 max-xl:bottom-0 max-xl:right-0 max-xl:z-20 max-xl:w-[min(420px,100vw)]">
          <Inspector detail={current} onSelect={(s) => select(s, true)} onClose={() => setSelection(null)} onFind={(id) => finder.show({ add: id })} />
        </aside>
      ) : null}

      <FinderDialog
        finder={finder}
        onShowOnMap={(id) => {
          finder.close();
          if (isGenerative) onShowCurated(id);
          else select({ type: 'result', id }, true);
        }}
      />
    </div>
  );
}

/* ─────────────────────────────── Pieces ─────────────────────────────── */

/** A sample coverage grid for the legend, in the canvas's marks: covered, informal, touched, not covered. */
function CoverageSwatch({ q, r }: { q: number; r: number }) {
  const p = 4;
  const sample = 'citoocoootoo';
  return (
    <svg width={q * p + 2} height={r * p + 2} aria-hidden className="shrink-0">
      {Array.from({ length: q * r }, (_, j) => {
        const c = sample[j % sample.length];
        const x = 1 + Math.floor(j / r) * p;
        const y = 1 + (j % r) * p;
        return c === 't' ? (
          <rect key={j} x={x + 0.5} y={y + 0.5} width={p - 2} height={p - 2} fill="none" stroke="var(--ot-ink)" strokeWidth={1} />
        ) : (
          <rect key={j} x={x} y={y} width={p - 1} height={p - 1} fill={c === 'o' ? 'var(--ot-line-strong)' : 'var(--ot-ink)'} opacity={c === 'i' ? 0.55 : 1} />
        );
      })}
    </svg>
  );
}

function Tooltip({ m, i }: { m: MapModel; i: number }) {
  const sk = m.sk;
  const status = m.status(i);
  const trail = m.trail(i);
  const n = sk.count[i];
  const isGen = m.mode !== 'curated';
  if (status) {
    return (
      <>
        <p className="m-0 flex items-center gap-1.5 text-note text-ink-2">
          <StatusGlyph status={status} size={11} />
          {STATUS_META[status].label}
        </p>
        <p className="m-0 mt-1 text-[14px] font-medium">{sk.label[i]}</p>
        <p className="m-0 mt-1 font-mono text-[11.5px] break-all text-ink-2">{sk.sub[i] || sk.id[i]}</p>
        {trail.length > 1 ? <p className="m-0 mt-1 text-note text-ink-3">{trail.slice(0, -1).join(' › ')}</p> : null}
      </>
    );
  }
  const kids = m.childCount(i);
  const unit = isGen ? (n === 1 ? 'item' : 'items') : n === 1 ? 'result' : 'results';
  return (
    <>
      <p className="m-0 text-[14px] font-medium">{trail.join(' › ') || sk.label[i]}</p>
      {sk.sub[i] && sk.depth[i] <= 2 ? <p className="m-0 mt-1 text-note text-ink-2">{sk.sub[i]}</p> : null}
      <p className="m-0 mt-1 font-mono text-[11.5px] text-ink-2">
        {[kids ? `${kids} ${kids === 1 ? 'part' : 'parts'}` : '', `${n} ${unit}`, sk.depth[i] > 2 && sk.sub[i] ? sk.sub[i] : ''].filter(Boolean).join(' · ')}
      </p>
    </>
  );
}

function Toolbar({
  mode,
  summary,
  onModeChange,
  onPick,
  onFind,
}: {
  mode: MapMode;
  summary?: MapModel['sk']['genSummary'];
  onModeChange: (next: MapMode) => void;
  onPick: (s: Selection) => void;
  onFind: (text: string) => void;
}) {
  const [q, setQ] = useState('');
  const [help, setHelp] = useState(false);
  const [rows, setRows] = useState<SearchRow[] | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const query = q.trim();
  const isGen = mode !== 'curated';

  /* The search index is fetched the first time the field is used. */
  const ensureIndex = () => {
    if (!rows) loadSearch(mode).then(setRows);
  };
  const hits = useMemo(() => {
    if (!query || !rows) return [];
    const terms = query.toLowerCase().split(/\s+/);
    const out: SearchRow[] = [];
    for (const r of rows) {
      const text = `${r[0]} ${r[4]}`.toLowerCase();
      if (terms.every((t) => text.includes(t))) {
        out.push(r);
        if (out.length === 8) break;
      }
    }
    return out;
  }, [query, rows]);
  const sel = (r: SearchRow): Selection => ({ type: REF_CODES[r[2]] as Selection['type'], id: r[1] });
  const pick = (s: Selection) => {
    onPick(s);
    setQ('');
    input.current?.blur();
  };
  const find = () => {
    onFind(query);
    setQ('');
    input.current?.blur();
  };

  return (
    <div className="relative flex flex-wrap items-center gap-3">
      <div className="relative w-full max-w-[540px] flex-1">
        <div className="flex h-11 items-stretch border border-transparent bg-well focus-within:border-line-ink">
          <input
            ref={input}
            value={q}
            onFocus={ensureIndex}
            onChange={(e) => {
              ensureIndex();
              setQ(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && hits[0]) pick(sel(hits[0]));
              else if (e.key === 'Enter' && query) find();
              if (e.key === 'Escape') setQ('');
            }}
            placeholder={isGen ? 'Search sequents, regions, Lean decls, brackets' : 'Search results, lemmas and assumptions'}
            aria-label={isGen ? 'Search generative atlas' : 'Search results, lemmas and assumptions'}
            /* The field's border shows focus; skip the global outline. */
            style={{ outline: 'none' }}
            className="min-w-0 flex-1 bg-transparent px-4 text-body text-ink placeholder:text-ink-3 focus:outline-none"
          />
          <button
            type="button"
            onClick={find}
            title="Describe your problem and find the theorems that hold there (⌘K)"
            className="m-1 inline-flex shrink-0 items-center gap-2 bg-ink px-3.5 text-note font-medium text-paper transition-opacity duration-200 ease-ot hover:opacity-88"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
              <path d="M1 3.5h7M11 3.5h2M1 10.5h2M6 10.5h7" stroke="currentColor" strokeWidth="1.4" />
              <circle cx="9.5" cy="3.5" r="1.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
              <circle cx="4.5" cy="10.5" r="1.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
            </svg>
            <span className="max-sm:hidden">Find a theorem</span>
            <kbd className="font-sans text-[11px] text-paper/55 max-md:hidden">⌘K</kbd>
          </button>
        </div>
        {query ? (
          <div className="absolute top-12 left-0 z-30 w-full border border-line-strong bg-paper">
            {!rows ? <p className="m-0 px-4 py-3 text-note text-ink-3">Loading the index…</p> : null}
            {hits.length ? (
              <ul className="m-0 list-none p-0">
                {hits.map((h) => (
                  <li key={`${h[2]}:${h[1]}`}>
                    <button type="button" onClick={() => pick(sel(h))} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-well-soft">
                      {h[3] >= 0 ? <StatusGlyph status={STATUS_CODES[h[3]]} size={11} /> : <span className="block size-[11px] shrink-0 border border-line-ink" aria-hidden />}
                      <span className="min-w-0 flex-1 truncate">{h[0]}</span>
                      <span className="max-w-[45%] truncate font-mono text-[11px] text-ink-3">{h[4]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <button
              type="button"
              onClick={find}
              className={cn('flex w-full items-center gap-2.5 px-4 py-3 text-left text-note text-ink-2 hover:bg-well-soft hover:text-ink', hits.length > 0 && 'border-t border-line-strong')}
            >
              <span aria-hidden>→</span>
              <span className="min-w-0 flex-1 truncate">
                Find theorems for “<span className="text-ink">{query}</span>”
              </span>
              <span className="text-[11px] text-ink-4">{hits.length ? '' : '↵'}</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Atlas view switch: Live Lean-certified Generative Atlas vs Hand-curated Cards */}
      <div className="inline-flex h-11 shrink-0 items-stretch border border-line-strong bg-paper p-1 text-note" role="group" aria-label="Atlas view">
        <button
          type="button"
          aria-pressed={isGen}
          onClick={() => onModeChange('generative')}
          className={cn('px-3 transition-colors', isGen ? 'bg-ink text-paper' : 'text-ink-3 hover:text-ink')}
        >
          Generative atlas
        </button>
        <button
          type="button"
          aria-pressed={!isGen}
          onClick={() => onModeChange('curated')}
          className={cn('px-3 transition-colors', !isGen ? 'bg-ink text-paper' : 'text-ink-3 hover:text-ink')}
        >
          Curated cards
        </button>
      </div>

      {isGen && summary ? (
        <span className="hidden font-mono text-[11.5px] text-ink-3 xl:inline-flex items-center gap-2">
          <span>{summary.closureClasses.toLocaleString()} regions</span>
          <span aria-hidden>·</span>
          <span>{(mode === 'generative-audit' ? summary.sequents : summary.substantiveSequents).toLocaleString()} sequents</span>
          <span aria-hidden>·</span>
          <span>{summary.sharpBrackets.toLocaleString()} brackets</span>
        </span>
      ) : null}

      <button
        type="button"
        onClick={() => setHelp((v) => !v)}
        aria-expanded={help}
        aria-label="How to read the map"
        className="ml-auto flex size-11 shrink-0 items-center justify-center border border-line-strong bg-paper text-body hover:border-ink"
      >
        ?
      </button>
      {help ? (
        <div className="absolute top-13 right-0 z-30 w-[380px] border border-line-strong bg-paper p-5 text-note text-ink-2">
          <p className="m-0 text-body text-ink">How to read the map</p>
          {isGen ? (
            <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
              <li>
                <strong className="font-medium text-ink">Generative Atlas:</strong> Projected directly from Lean&apos;s kernel-certified <span className="font-mono text-[11.5px]">atlas/graph.json</span>. Zero manually imposed taxonomy.
              </li>
              <li>
                <strong className="font-medium text-ink">Assumption Space (top):</strong> Contexts and Moore-closure assumption regions nested by canonical Hasse covers (inward = stronger).
              </li>
              <li>
                <strong className="font-medium text-ink">Theorem Space (middle):</strong> Single-occurrence sequents grouped by context and mechanical Lean target observable. Toggle <span className="text-ink">Audit</span> to reveal tier-1 logical helpers and vacuity checks.
              </li>
              <li>
                <strong className="font-medium text-ink">Bridge &amp; Sharp Brackets (bottom):</strong> Quantitative <span className="font-mono text-[11.5px]">[L_R, U_R]</span> rate brackets, certified Bridge cards, stability transfers, spec claims, and region testability coverage.
              </li>
              <li>Use <span className="text-ink">Scope</span> to isolate Core General DL, Task Instances, or frozen M1 logic. Scroll to zoom, drag to pan, double-click a block to frame it.</li>
            </ul>
          ) : (
            <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
              <li>Top: the assumption space. Every learning problem is a point in it; nested blocks are stronger assumptions.</li>
              <li>Then the theorem space: one column per quantity, one row per modality. A theorem holding blueprint entries opens into them: the lemmas and definitions it is built from. Dashed cells are gaps: no theorem yet.</li>
              <li>Then the bridge: how to decide from data that a real task lies in a region (distances, local-to-global, testers, transfer, limits).</li>
              <li>Each part ends with its Foundations, the entries several of its cards share, and No card yet: Lean entries of its chapters that no atlas card uses yet.</li>
              <li>Select a result to draw what it assumes and depends on. Select an assumption to draw every result that applies to it.</li>
              <li>Scroll to zoom, drag to pan, double-click a block to frame it. Groups unfold and labels appear as blocks grow.</li>
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
