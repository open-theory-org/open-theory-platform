'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { STATUS_META, StatusGlyph, cn } from '@/components/ui';
import { MapCanvas, EDGE_STYLE, type OverlayEdge, type OverlayKind } from './MapCanvas';
import { Inspector, type Selection } from './Inspector';
import { FinderDialog, useFinder } from '@/components/finder/FinderDialog';
import { indexTree, mapTree, pathTo, type TreeDatum } from '@/lib/trees';
import { resultEdges } from '@/lib/dag';
import {
  PILLARS,
  allAssumptions,
  allResults,
  dependents,
  displayStatus,
  generalizedBy,
  getAssumption,
  getResult,
  isAncestorOrSelf,
  resultsForAssumption,
  resultsInPillar,
  type DisplayStatus,
} from '@/lib/registry';
import type { Pillar } from '@/lib/schema';

/* The registry is static: build the map once per page load. */
const TREE = mapTree();
const INDEX = indexTree(TREE);
const ALL_EDGES = resultEdges();
const LEGEND: DisplayStatus[] = ['unexplored', 'conjectured', 'in-progress', 'proved', 'verified', 'definition'];
const EDGE_LEGEND: OverlayKind[] = ['depends', 'generalizes', 'assumes'];

/** An assumption denotes a region: it includes every stronger assumption inside it. */
function region(ids: Iterable<string>): Set<string> {
  const roots = [...ids];
  return new Set(allAssumptions().filter((a) => roots.some((r) => isAncestorOrSelf(r, a.id))).map((a) => a.id));
}

function parseSelection(v: string | null): Selection | null {
  if (!v) return null;
  if (getResult(v)) return { type: 'result', id: v };
  if (getAssumption(v)) return { type: 'assumption', id: v };
  if (/^T[1-6]$/.test(v)) return { type: 'pillar', id: v };
  return null;
}

export function MapView() {
  const params = useSearchParams();
  const initial = parseSelection(params.get('select'));
  const [selection, setSelection] = useState<Selection | null>(initial);
  const [flyTo, setFlyTo] = useState<{ id: string; n: number } | null>(initial ? { id: initial.id, n: 1 } : null);
  const [showAll, setShowAll] = useState(false);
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

  /** Select; `fly` moves the camera to it (used by search, the index and the inspector, not by clicks on the map). */
  const select = (s: Selection | null, fly = false) => {
    setSelection(s);
    if (s && fly) setFlyTo((f) => ({ id: s.id, n: (f?.n ?? 0) + 1 }));
  };

  /* What the selection lights up, and the graph drawn on the map. */
  const { related, edges, ring } = useMemo(() => {
    const faint: OverlayEdge[] = showAll ? ALL_EDGES.map((e) => ({ from: e.from, to: e.to, kind: e.type === 'generalizes' ? 'generalizes' : 'depends', faint: true })) : [];
    if (!selection) return { related: null, edges: faint, ring: null };

    if (selection.type === 'result') {
      const r = getResult(selection.id)!;
      const own: OverlayEdge[] = [
        ...r.assumptions.map((a) => ({ from: a, to: r.id, kind: 'assumes' as const })),
        ...(r.dependsOn ?? []).map((d) => ({ from: d, to: r.id, kind: 'depends' as const })),
        ...dependents(r.id).map((u) => ({ from: r.id, to: u.id, kind: 'depends' as const })),
        ...(r.generalizes ?? []).map((g) => ({ from: g, to: r.id, kind: 'generalizes' as const })),
        ...generalizedBy(r.id).map((g) => ({ from: r.id, to: g.id, kind: 'generalizes' as const })),
      ];
      const ids = new Set([...own.flatMap((e) => [e.from, e.to]), ...region(r.assumptions)]);
      return { related: ids, edges: [...faint, ...own], ring: r.id };
    }

    if (selection.type === 'assumption') {
      const { covering, specializing } = resultsForAssumption(selection.id);
      const own: OverlayEdge[] = [
        ...covering.map((r) => ({ from: selection.id, to: r.id, kind: 'assumes' as const })),
        ...specializing.map((r) => ({ from: selection.id, to: r.id, kind: 'specializes' as const })),
      ];
      const ids = new Set([...region([selection.id]), ...covering.map((r) => r.id), ...specializing.map((r) => r.id)]);
      return { related: ids, edges: [...faint, ...own], ring: selection.id };
    }

    const rs = resultsInPillar(selection.id as Pillar);
    const inside = new Set(rs.map((r) => r.id));
    const own: OverlayEdge[] = ALL_EDGES.filter((e) => inside.has(e.from) || inside.has(e.to)).map((e) => ({
      from: e.from,
      to: e.to,
      kind: e.type === 'generalizes' ? 'generalizes' : 'depends',
    }));
    return { related: new Set([selection.id, ...inside, ...region(rs.flatMap((r) => r.assumptions))]), edges: [...faint, ...own], ring: null };
  }, [selection, showAll]);

  return (
    <div className={cn('grid h-full min-h-0 grid-cols-1', selection && 'xl:grid-cols-[minmax(0,1fr)_400px]')}>
      <section className="flex min-h-0 min-w-0 flex-col gap-3 ot-pad pt-4 pb-5">
        <Toolbar onPick={(s) => select(s, true)} onFind={(text) => finder.show({ text })} />
        <div className="relative min-h-[520px] flex-1 overflow-hidden rounded-figure bg-well">
          <MapCanvas
            tree={TREE}
            index={INDEX}
            selected={selection?.id ?? null}
            related={related}
            onSelect={(d) => d.ref && select(d.ref)}
            edges={edges}
            ring={ring}
            flyTo={flyTo}
            tooltip={tooltip}
          >
            {/* One floating legend: statuses, edge kinds, and the context toggle. */}
            <div className="absolute top-4 left-1/2 flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border border-line-strong bg-paper px-3.5 py-2 text-[12.5px] text-ink-2">
              {LEGEND.map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5 whitespace-nowrap" title={STATUS_META[s].description}>
                  <StatusGlyph status={s} size={11} />
                  {STATUS_META[s].label}
                </span>
              ))}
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
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title="Bright tiles hold at least one result; outlined ones have none yet. Groups unfold as you zoom in.">
                <span className="size-3 border border-line bg-paper" aria-hidden />
                Holds results
              </span>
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
          <Inspector selection={selection} onSelect={(s) => select(s, true)} onClose={() => setSelection(null)} onFind={(id) => finder.show({ add: id })} />
        </aside>
      ) : null}

      <FinderDialog
        finder={finder}
        onShowOnMap={(id) => {
          finder.close();
          select({ type: 'result', id }, true);
        }}
      />
    </div>
  );
}

/* ─────────────────────────────── Pieces ─────────────────────────────── */

function tooltip(d: TreeDatum) {
  const ref = d.ref;
  if (ref?.type === 'result') {
    const r = getResult(ref.id)!;
    return (
      <>
        <p className="m-0 flex items-center gap-1.5 text-note text-ink-2">
          <StatusGlyph status={displayStatus(r)} size={11} />
          {STATUS_META[displayStatus(r)].label}
        </p>
        <p className="m-0 mt-1 text-[14px] font-medium">{r.title}</p>
        <p className="m-0 mt-1 font-mono text-[11.5px] text-ink-2">
          {r.id} · depends on {r.dependsOn?.length ?? 0} · used by {dependents(r.id).length}
        </p>
      </>
    );
  }
  if (ref?.type === 'assumption') {
    const a = getAssumption(ref.id)!;
    const path = pathTo(INDEX, a.id)
      .slice(2)
      .map((id) => getAssumption(id)?.name)
      .filter(Boolean);
    const { covering, specializing } = resultsForAssumption(a.id);
    const inTheorems = INDEX.get(d.id)?.branch === 'theorems';
    return (
      <>
        <p className="m-0 text-[14px] font-medium">
          {inTheorems ? `${d.label} ` : null}
          {!inTheorems ? path.join(' › ') : null}
        </p>
        <p className="m-0 mt-1 font-mono text-[11.5px] text-ink-2">
          {covering.length} results apply · {specializing.length} inside{a.mathlib?.length ? ` · ${a.mathlib.join(', ')}` : ''}
        </p>
      </>
    );
  }
  if (ref?.type === 'pillar') {
    const p = PILLARS.find((x) => x.id === ref.id)!;
    return (
      <>
        <p className="m-0 text-[14px] font-medium">
          {p.id} {p.name}
        </p>
        <p className="m-0 mt-1 text-note text-ink-2">{p.question}</p>
      </>
    );
  }
  return <p className="m-0 text-[14px] font-medium">{d.label}</p>;
}

const SEARCHABLE = [
  ...allResults().map((r) => ({ sel: { type: 'result', id: r.id } as Selection, label: r.title, meta: r.id, status: displayStatus(r) as DisplayStatus | null })),
  ...allAssumptions().map((a) => ({ sel: { type: 'assumption', id: a.id } as Selection, label: a.name, meta: a.id, status: null })),
  ...PILLARS.map((p) => ({ sel: { type: 'pillar', id: p.id } as Selection, label: `${p.id} ${p.name}`, meta: 'Theorem family', status: null })),
];

function Toolbar({ onPick, onFind }: { onPick: (s: Selection) => void; onFind: (text: string) => void }) {
  const [q, setQ] = useState('');
  const [help, setHelp] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const query = q.trim();
  const hits = query ? SEARCHABLE.filter((x) => `${x.label} ${x.meta}`.toLowerCase().includes(query.toLowerCase())).slice(0, 7) : [];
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
    <div className="relative flex items-center gap-3">
      <div className="relative w-full max-w-[620px]">
        <div className="flex h-11 items-stretch border border-transparent bg-well focus-within:border-line-ink">
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && hits[0]) pick(hits[0].sel);
              else if (e.key === 'Enter' && query) find();
              if (e.key === 'Escape') setQ('');
            }}
            placeholder="Search results and assumptions"
            aria-label="Search results and assumptions"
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
            {hits.length ? (
              <ul className="m-0 list-none p-0">
                {hits.map((h) => (
                  <li key={`${h.sel.type}:${h.sel.id}`}>
                    <button type="button" onClick={() => pick(h.sel)} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-well-soft">
                      {h.status ? <StatusGlyph status={h.status} size={11} /> : <span className="block size-[11px] shrink-0 border border-line-ink" aria-hidden />}
                      <span className="min-w-0 flex-1 truncate">{h.label}</span>
                      <span className="truncate font-mono text-[11px] text-ink-3">{h.meta}</span>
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
        <div className="absolute top-13 right-0 z-30 w-[360px] border border-line-strong bg-paper p-5 text-note text-ink-2">
          <p className="m-0 text-body text-ink">How to read the map</p>
          <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
            <li>Top: the assumption space. Every learning problem is a point in it; nested blocks are stronger assumptions.</li>
            <li>Bottom: the theorem space, one column per family T1–T6. Each result sits under the task assumptions it needs.</li>
            <li>Select a result to draw what it assumes and depends on. Select an assumption to draw every result that applies to it.</li>
            <li>Scroll to zoom, drag to pan, double-click a block to frame it. Labels appear as blocks grow.</li>
          </ul>
        </div>
      ) : null}
    </div>
  );
}
