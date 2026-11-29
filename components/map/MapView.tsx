'use client';

import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { STATUS_META, StatusGlyph, cn } from '@/components/ui';
import { MapTreemap, EDGE_STYLE, type OverlayEdge, type OverlayKind } from './MapTreemap';
import { Inspector, type Selection } from './Inspector';
import { indexTree, mapTree, pathTo, type TreeDatum } from '@/lib/trees';
import { resultEdges } from '@/lib/dag';
import {
  AXIS_IDS,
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
const SHARES = { assumptions: 0.5, theorems: 0.5 };
const LEVELS = 2; // drawn inside the assumption space; deeper groups collapse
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

/** The focus that shows `id` opened inside its space, unless the current focus already does. */
function focusShowing(id: string, current: string): string {
  const path = pathTo(INDEX, id).slice(1); // drop 'map'; path[0] is the space
  const i = path.length - 1;
  const f = path.indexOf(current);
  if (f >= 0 && i - f <= LEVELS) return current;
  // Zoom to the grandparent so the selection is drawn with its siblings around it.
  return path[Math.max(0, i - 2)];
}

export function MapView() {
  const params = useSearchParams();
  const initial = parseSelection(params.get('select'));
  const [selection, setSelection] = useState<Selection | null>(initial);
  const [focus, setFocus] = useState({
    assumptions: initial?.type === 'assumption' ? focusShowing(initial.id, 'assumptions') : 'assumptions',
    theorems: 'theorems',
  });
  const [showAll, setShowAll] = useState(false);

  const select = (s: Selection | null) => {
    setSelection(s);
    if (s?.type === 'assumption') setFocus((f) => ({ ...f, assumptions: focusShowing(s.id, f.assumptions) }));
    if (s?.type === 'result' && !pathTo(INDEX, s.id).includes(focus.theorems)) setFocus((f) => ({ ...f, theorems: 'theorems' }));
    if (s?.type === 'pillar' && !pathTo(INDEX, s.id).includes(focus.theorems)) setFocus((f) => ({ ...f, theorems: 'theorems' }));
  };
  const zoom = (id: string) => {
    const b = INDEX.get(id)?.branch;
    if (b) setFocus((f) => ({ ...f, [b]: INDEX.get(id)!.datum.children?.length ? id : (INDEX.get(id)!.parent ?? b) }));
  };

  /* Each space shows the children of its own focus, inside a fixed share of the canvas. */
  const view = useMemo<TreeDatum>(() => {
    const space = (b: 'assumptions' | 'theorems') => {
      const base = INDEX.get(b)!.datum;
      const f = INDEX.get(focus[b])!.datum;
      return { ...base, children: f.children?.length ? f.children : [f] };
    };
    return { ...TREE, children: [space('assumptions'), space('theorems')] };
  }, [focus]);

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

  const spaceHeader = (b: string) => {
    const space = b as 'assumptions' | 'theorems';
    const crumbs = pathTo(INDEX, focus[space]).slice(1);
    return (
      <nav aria-label={`${INDEX.get(b)!.datum.label} zoom`} className="flex min-w-0 items-center gap-1.5 text-[14px] tracking-[-0.02em]">
        {crumbs.map((id, i) => {
          const last = i === crumbs.length - 1;
          return (
            <span key={id} className="flex min-w-0 items-center gap-1.5">
              {i > 0 ? <span className="text-ink-4" aria-hidden>›</span> : null}
              <button
                type="button"
                onClick={() => setFocus((f) => ({ ...f, [space]: id }))}
                aria-current={last ? 'location' : undefined}
                className={cn('truncate', i === 0 ? 'font-heavy' : 'font-medium', last ? 'text-ink' : 'text-ink-3 hover:text-ink')}
              >
                {INDEX.get(id)!.datum.label}
              </button>
            </span>
          );
        })}
        {crumbs.length === 1 ? <span className="truncate text-ink-3">{INDEX.get(b)!.datum.sublabel}</span> : null}
      </nav>
    );
  };

  const zoomIn = () => {
    if (!selection) return;
    const path = pathTo(INDEX, selection.id).slice(1);
    const b = path[0] as 'assumptions' | 'theorems';
    const next = path[path.indexOf(focus[b]) + 1];
    if (next && INDEX.get(next)?.datum.children?.length) setFocus((f) => ({ ...f, [b]: next }));
  };
  const zoomOut = () =>
    setFocus((f) => {
      const up = (id: string, b: string) => (id === b ? id : (INDEX.get(id)!.parent ?? b));
      const b = selection ? (pathTo(INDEX, selection.id)[1] as 'assumptions' | 'theorems') : null;
      if (b) return { ...f, [b]: up(f[b], b) };
      return { assumptions: up(f.assumptions, 'assumptions'), theorems: up(f.theorems, 'theorems') };
    });

  return (
    <div className={cn('grid h-full min-h-0 grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)]', selection && 'xl:grid-cols-[250px_minmax(0,1fr)_400px]')}>
      <Sidebar selection={selection} onSelect={(s) => select(s)} onZoom={zoom} />

      <section className="flex min-h-0 min-w-0 flex-col gap-3 px-4 pt-4 pb-5 lg:px-5">
        <Toolbar
          onPick={(s) => select(s)}
          zoom={
            <div className="flex" role="group" aria-label="Zoom">
              <ZoomButton label="Zoom out" onClick={zoomOut}>
                <path d="M1 7h12" />
              </ZoomButton>
              <ZoomButton label="Zoom into the selection" onClick={zoomIn} disabled={!selection}>
                <path d="M7 1v12M1 7h12" />
              </ZoomButton>
              <ZoomButton label="Reset view" onClick={() => setFocus({ assumptions: 'assumptions', theorems: 'theorems' })}>
                <circle cx="7" cy="7" r="5.5" fill="none" />
                <circle cx="7" cy="7" r="1.8" className="fill-current" />
              </ZoomButton>
            </div>
          }
        />
        <div className="relative min-h-[520px] flex-1 overflow-hidden rounded-figure bg-well p-3">
          <MapTreemap
            data={view}
            index={INDEX}
            onFocus={zoom}
            shares={SHARES}
            spaceHeader={spaceHeader}
            selected={selection?.id ?? null}
            related={related}
            onSelect={(d) => d.ref && select(d.ref)}
            levels={LEVELS}
            edges={edges}
            ring={ring}
            tooltip={tooltip}
          />

        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] text-ink-2">
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {LEGEND.map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <StatusGlyph status={s} size={11} />
                {STATUS_META[s].label}
              </span>
            ))}
          </span>
          {EDGE_LEGEND.map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <svg width="24" height="8" aria-hidden>
                <line x1="3" y1="4" x2="21" y2="4" stroke={EDGE_STYLE[k].stroke} strokeWidth={EDGE_STYLE[k].width} strokeDasharray={EDGE_STYLE[k].dash} />
                <circle cx="3" cy="4" r="2.2" fill={EDGE_STYLE[k].stroke} />
              </svg>
              {EDGE_STYLE[k].label}
            </span>
          ))}
          <button
            type="button"
            aria-pressed={showAll}
            onClick={() => setShowAll((v) => !v)}
            className={cn('ml-auto transition-colors', showAll ? 'text-ink' : 'text-ink-3 hover:text-ink')}
          >
            {showAll ? '● ' : '○ '}All dependencies
          </button>
        </div>
      </section>

      {selection ? (
        <aside className="min-h-0 overflow-y-auto border-l border-line-strong bg-paper px-6 py-6 max-xl:fixed max-xl:inset-y-16 max-xl:right-0 max-xl:z-20 max-xl:w-[min(420px,100vw)]">
          <Inspector selection={selection} onSelect={(s) => select(s)} onClose={() => setSelection(null)} />
        </aside>
      ) : null}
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

function ZoomButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="-ml-px flex size-11 items-center justify-center border border-line-strong bg-paper text-ink transition-colors hover:border-ink disabled:text-ink-4 disabled:hover:border-line-strong"
    >
      <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="1.4" fill="none" aria-hidden>
        {children}
      </svg>
    </button>
  );
}

function Sidebar({ selection, onSelect, onZoom }: { selection: Selection | null; onSelect: (s: Selection) => void; onZoom: (id: string) => void }) {
  const results = allResults();
  const Row = ({ active, label, count, onClick }: { active: boolean; label: string; count: number; onClick: () => void }) => (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={cn(
          'relative flex w-full items-baseline justify-between gap-4 border-b border-line-strong py-3 text-left text-body transition-colors',
          active ? 'text-ink' : 'text-ink-2 hover:text-ink',
        )}
      >
        <span className="flex items-center gap-2">
          {active ? <span className="block size-1.5 rounded-full bg-ink" aria-hidden /> : null}
          {label}
        </span>
        <span className="text-note text-ink-3 tabular-nums">{count}</span>
      </button>
    </li>
  );

  return (
    <nav aria-label="Map index" className="hidden min-h-0 overflow-y-auto border-r border-line-strong px-6 py-5 lg:block">
      <h2 className="m-0 text-note font-medium text-ink-3">Theorem families</h2>
      <ul className="m-0 mt-1 list-none p-0">
        {PILLARS.map((p) => (
          <Row
            key={p.id}
            active={selection?.type === 'pillar' && selection.id === p.id}
            label={`${p.id} ${p.name}`}
            count={resultsInPillar(p.id as Pillar).length}
            onClick={() => onSelect({ type: 'pillar', id: p.id })}
          />
        ))}
      </ul>

      <h2 className="m-0 mt-8 text-note font-medium text-ink-3">Assumption space</h2>
      <ul className="m-0 mt-1 list-none p-0">
        {AXIS_IDS.map((axis) => (
          <Row
            key={axis}
            active={selection?.type === 'assumption' && selection.id === axis}
            label={getAssumption(axis)!.name.replace(' structure', '')}
            count={results.filter((r) => r.assumptions.some((a) => a.split('.')[0] === axis)).length}
            onClick={() => {
              onSelect({ type: 'assumption', id: axis });
              onZoom(axis);
            }}
          />
        ))}
      </ul>
      <p className="mt-6 mb-0 text-note text-ink-3">Counts are registered results that use each family or axis.</p>
    </nav>
  );
}

const SEARCHABLE = [
  ...allResults().map((r) => ({ sel: { type: 'result', id: r.id } as Selection, label: r.title, meta: r.id, status: displayStatus(r) as DisplayStatus | null })),
  ...allAssumptions().map((a) => ({ sel: { type: 'assumption', id: a.id } as Selection, label: a.name, meta: a.id, status: null })),
  ...PILLARS.map((p) => ({ sel: { type: 'pillar', id: p.id } as Selection, label: `${p.id} ${p.name}`, meta: 'Theorem family', status: null })),
];

function Toolbar({ onPick, zoom }: { onPick: (s: Selection) => void; zoom: React.ReactNode }) {
  const [q, setQ] = useState('');
  const [help, setHelp] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const hits = q.trim()
    ? SEARCHABLE.filter((x) => `${x.label} ${x.meta}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8)
    : [];
  const pick = (s: Selection) => {
    onPick(s);
    setQ('');
    input.current?.blur();
  };

  return (
    <div className="relative flex items-center gap-3">
      <div className="relative w-full max-w-[460px]">
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && hits[0]) pick(hits[0].sel);
            if (e.key === 'Escape') setQ('');
          }}
          placeholder="Search assumptions and results"
          aria-label="Search assumptions and results"
          className="h-11 w-full border border-transparent bg-well px-4 text-body text-ink placeholder:text-ink-3 focus:border-line-ink focus:outline-none"
        />
        {hits.length ? (
          <ul className="absolute top-12 left-0 z-30 m-0 w-full list-none border border-line-strong bg-paper p-0">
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
      </div>
      <div className="ml-auto">{zoom}</div>
      <button
        type="button"
        onClick={() => setHelp((v) => !v)}
        aria-expanded={help}
        aria-label="How to read the map"
        className="flex size-11 shrink-0 items-center justify-center border border-line-strong bg-paper text-body hover:border-ink"
      >
        ?
      </button>
      {help ? (
        <div className="absolute top-13 right-0 z-30 w-[360px] border border-line-strong bg-paper p-5 text-note text-ink-2">
          <p className="m-0 text-body text-ink">How to read the map</p>
          <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
            <li>Left: the assumption space. Every learning problem is a point in it; nested blocks are stronger assumptions.</li>
            <li>Right: the theorem space, T1–T6. Each result sits under the task assumptions it needs.</li>
            <li>Select a result to draw what it assumes and depends on. Select an assumption to draw every result that applies to it.</li>
            <li>Click a block’s label to zoom into it; use the breadcrumb or − to zoom out.</li>
          </ul>
        </div>
      ) : null}
    </div>
  );
}
