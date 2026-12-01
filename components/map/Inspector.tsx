'use client';

import type { ReactNode } from 'react';
import { Button, ButtonLink, Chip, StatusGlyph, StatusMark } from '@/components/ui';
import { RichText, Tex } from '@/components/math/Tex';
import { AgentBox } from '@/components/theorem/AgentBox';
import type { Row } from '@/lib/agent';
import type { AssumptionDetail, CoverageDetail, NodeDetail, PillarDetail, ResultDetail, Selection } from '@/lib/mapdata';
import type { CellState } from '@/lib/schema';

export type { Selection };

type Select = (s: Selection) => void;

/**
 * The map's side panel. It renders a node's detail as computed on the server (lib/mapdata.ts):
 * the browser holds no registry, only what was fetched for this selection.
 */
export function Inspector({
  detail,
  onSelect,
  onClose,
  onFind,
}: {
  /** null while the detail is loading. */
  detail: NodeDetail | null;
  onSelect: Select;
  onClose: () => void;
  /** Open the theorem finder with this assumption in the setting. */
  onFind?: (assumptionId: string) => void;
}) {
  return (
    <div className="flex flex-col">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          {!detail ? <p className="m-0 text-note text-ink-3">Loading…</p> : null}
          {detail?.type === 'result' ? <ResultPanel d={detail} onSelect={onSelect} /> : null}
          {detail?.type === 'assumption' ? <AssumptionPanel d={detail} onSelect={onSelect} onFind={onFind} /> : null}
          {detail?.type === 'pillar' ? <PillarPanel d={detail} onSelect={onSelect} /> : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="flex size-9 shrink-0 items-center justify-center border border-line-strong text-ink-2 transition-colors hover:border-ink hover:text-ink"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
            <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        </button>
      </div>
    </div>
  );
}

/* ───────────────────────────── Building blocks ───────────────────────────── */

function Head({ kind, title, mono, path }: { kind: ReactNode; title: string; mono?: string; path?: { label: string; onClick: () => void }[] }) {
  return (
    <div className="flex flex-col gap-1.5 pb-5">
      <div className="text-note">{kind}</div>
      <h2 className="m-0 text-title font-heavy">{title}</h2>
      {mono ? <p className="m-0 font-mono text-[12.5px] break-all text-ink-2">{mono}</p> : null}
      {path?.length ? (
        <p className="m-0 flex flex-wrap items-center gap-x-1.5 text-note text-ink-3">
          Part of
          {path.map((p, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 ? <span aria-hidden>›</span> : null}
              <button type="button" onClick={p.onClick} className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink">
                {p.label}
              </button>
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}

function Fold({ title, count, open, children }: { title: string; count?: number; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group border-t border-line-strong">
      <summary className="flex cursor-pointer list-none items-center gap-2 py-3.5 text-body font-medium [&::-webkit-details-marker]:hidden">
        <span className="text-[10px] text-ink-3 transition-transform duration-200 group-open:rotate-90" aria-hidden>
          ▶
        </span>
        {title}
        {count !== undefined ? <span className="text-ink-3 tabular-nums">{count}</span> : null}
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

function Rows({ rs, total, onSelect, empty }: { rs: Row[]; total?: number; onSelect: Select; empty?: string }) {
  if (!rs.length) return <p className="m-0 text-note text-ink-3">{empty ?? 'None.'}</p>;
  return (
    <div className="flex flex-col gap-0.5">
      {rs.map((r) => (
        <button key={r.id} type="button" onClick={() => onSelect({ type: 'result', id: r.id })} className="flex w-full items-start gap-2 py-1 text-left text-note hover:opacity-60">
          <StatusGlyph status={r.status} size={11} className="mt-[3px]" />
          <span className="min-w-0">
            <span className="block font-mono text-[11px] text-ink-3">{r.id}</span>
            <span className="block text-ink">{r.title}</span>
          </span>
        </button>
      ))}
      {total !== undefined && total > rs.length ? <p className="m-0 pt-1 text-note text-ink-3">and {total - rs.length} more</p> : null}
    </div>
  );
}

/** A coverage cell as the map draws it: filled when covered, outlined when touched, faint when not covered. */
export function CellMark({ state, className = '' }: { state: CellState; className?: string }) {
  const look = {
    covered: 'bg-ink',
    'covered-informal': 'bg-ink/55',
    touched: 'border border-ink',
    open: 'bg-line-strong',
  }[state];
  return <span aria-hidden className={`inline-block size-2.5 shrink-0 ${look} ${className}`} />;
}

export const CELL_WORD: Record<CellState, string> = {
  covered: 'Covered by a proved theorem with the region in its Lean statement',
  'covered-informal': 'Covered by a proved theorem whose region is read informally',
  touched: 'Touched: a theorem reaches part of it, or only an unproved card covers it',
  open: 'Not covered',
};

const BRIDGE_WORD = { testable: 'Testable', untestable: 'Not testable', split: 'Split', open: 'Not known yet' } as const;

function CoverageFold({ c, onSelect }: { c: CoverageDetail; onSelect: Select }) {
  const M = c.modalities.length;
  const reached = c.cells.map((cell, i) => ({ ...cell, q: c.quantities[Math.floor(i / M)], mo: c.modalities[i % M] })).filter((x) => x.state !== 'open');
  return (
    <Fold title="Coverage" count={reached.length} open={reached.length > 0}>
      <p className="m-0 mb-3 text-note text-ink-3">The core&apos;s cells for this primitive: each quantity under each modality.</p>
      {c.cells.length ? (
        <table className="mb-3 border-collapse text-note">
          <thead>
            <tr>
              <th />
              {c.quantities.map((q) => (
                <th key={q.id} title={q.name} className="px-2 pb-1 text-left font-normal text-ink-3">
                  {q.id}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {c.modalities.map((mo, r) => (
              <tr key={mo}>
                <td className="pr-3 text-ink-3">{mo}</td>
                {c.quantities.map((q, qi) => {
                  const cell = c.cells[qi * M + r];
                  return (
                    <td key={q.id} className="px-2 py-1" title={`${q.id} ${q.name} · ${mo}: ${CELL_WORD[cell.state]}`}>
                      <CellMark state={cell.state} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {reached.map((x) => (
        <div key={`${x.q.id}.${x.mo}`} className="mb-3">
          <p className="m-0 mb-1 flex items-center gap-2 text-note">
            <CellMark state={x.state} />
            <span>
              {x.q.id} {x.q.name} · {x.mo}
            </span>
          </p>
          <p className="m-0 mb-1 text-note text-ink-3">{CELL_WORD[x.state]}.</p>
          {x.covering.length ? <Rows rs={x.covering} onSelect={onSelect} /> : null}
          {x.touching.length ? (
            <>
              <p className="m-0 mt-1 mb-1 text-note text-ink-3">Touching</p>
              <Rows rs={x.touching} onSelect={onSelect} />
            </>
          ) : null}
        </div>
      ))}
      {c.bridge.map((b) => (
        <div key={b.access} className="mb-3">
          <p className="m-0 mb-1 text-note">
            Bridge from {b.access === 'samples' ? 'labelled samples' : 'chosen queries'}: <span className="text-ink-2">{BRIDGE_WORD[b.status]}</span>
          </p>
          {b.testable.length ? <Rows rs={b.testable} onSelect={onSelect} /> : null}
          {b.untestable.length ? (
            <>
              <p className="m-0 mt-1 mb-1 text-note text-ink-3">Shown untestable by</p>
              <Rows rs={b.untestable} onSelect={onSelect} />
            </>
          ) : null}
        </div>
      ))}
    </Fold>
  );
}

/* ─────────────────────────────── Panels ─────────────────────────────── */

function ResultPanel({ d, onSelect }: { d: ResultDetail; onSelect: Select }) {
  return (
    <>
      <Head
        kind={<StatusMark status={d.status} label={`${d.statusWord} · ${d.kind}`} />}
        title={d.title}
        mono={d.mono}
        path={d.path.map((p) => ({ label: p.label, onClick: () => onSelect(p.sel) }))}
      />
      {d.summary ? (
        <p className="m-0 pb-4 text-body">
          <RichText>{d.summary}</RichText>
        </p>
      ) : null}
      {d.statement ? (
        <div className="mb-4 overflow-x-auto bg-well px-3 py-2 text-[13px]">
          <Tex display>{d.statement}</Tex>
        </div>
      ) : null}
      <dl className="m-0 grid grid-cols-[96px_minmax(0,1fr)] gap-y-1.5 pb-5 text-note">
        <dt className="text-ink-3">Id</dt>
        <dd className="m-0 font-mono text-[12px] break-all">{d.id}</dd>
        <dt className="text-ink-3">Lean</dt>
        <dd className="m-0">{d.formal}</dd>
        {d.stage ? (
          <>
            <dt className="text-ink-3">Stage</dt>
            <dd className="m-0">{d.stage}</dd>
          </>
        ) : null}
      </dl>
      {d.bridge?.length ? (
        <dl className="m-0 mb-5 grid grid-cols-[96px_minmax(0,1fr)] gap-y-1.5 bg-well px-3 py-2.5 text-note">
          {d.bridge.map((row, i) => (
            <div key={i} className="contents">
              <dt className="text-ink-3">{row.label}</dt>
              <dd className="m-0">
                <RichText>{row.value}</RichText>
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div className="flex flex-wrap gap-2.5 pb-5">
        <ButtonLink href={`/theorems/${encodeURIComponent(d.id)}`} arrow>
          Theorem card
        </ButtonLink>
        {d.leanUrl ? (
          <ButtonLink href={d.leanUrl} external variant="outline">
            Lean ↗
          </ButtonLink>
        ) : (
          <Button variant="outline" disabled title={d.leanMissing}>
            Lean ↗
          </Button>
        )}
      </div>
      <AgentBox info={d.agent} onOpen={(rid) => onSelect({ type: 'result', id: rid })} className="mb-5 p-4" />

      <Fold title="Assumptions" count={d.assumptions.length} open>
        <div className="flex flex-col gap-1">
          {d.assumptions.map((a) => (
            <button key={a.id} type="button" onClick={() => onSelect({ type: 'assumption', id: a.id })} className="flex items-baseline gap-3 text-left text-note hover:opacity-60">
              <span className="w-[5.5rem] shrink-0 text-ink-3 capitalize">{a.axis}</span>
              <span>{a.name}</span>
            </button>
          ))}
          {!d.assumptions.length ? <p className="m-0 text-note text-ink-3">{d.noAssumptions}</p> : null}
        </div>
      </Fold>
      <Fold title="Depends on" count={d.deps.length}>
        <Rows rs={d.deps} onSelect={onSelect} empty="To be identified during proof development." />
      </Fold>
      <Fold title="Used by" count={d.users.length}>
        <Rows rs={d.users} onSelect={onSelect} />
      </Fold>
      {d.gens.length || d.genBy.length ? (
        <Fold title="Generalization" count={d.gens.length + d.genBy.length}>
          {d.gens.length ? <p className="m-0 mb-1 text-note text-ink-3">Extends</p> : null}
          {d.gens.length ? <Rows rs={d.gens} onSelect={onSelect} /> : null}
          {d.genBy.length ? <p className="m-0 mt-2 mb-1 text-note text-ink-3">Extended by</p> : null}
          {d.genBy.length ? <Rows rs={d.genBy} onSelect={onSelect} /> : null}
        </Fold>
      ) : null}
      {d.literature.length ? (
        <Fold title="Literature" count={d.literature.length}>
          <div className="flex flex-col gap-2">
            {d.literature.map((c, i) => (
              <p key={i} className="m-0 text-note text-ink-2">
                {c.authors} ({c.year}). <span className="text-ink">{c.title}</span>
                {c.venue ? `. ${c.venue}` : ''}. <span className="text-ink-3">{c.role === 'proof' ? 'Proof.' : c.role === 'background' ? 'Background.' : 'Evidence only.'}</span>
              </p>
            ))}
          </div>
        </Fold>
      ) : null}
    </>
  );
}

function AssumptionPanel({ d, onSelect, onFind }: { d: AssumptionDetail; onSelect: Select; onFind?: (id: string) => void }) {
  return (
    <>
      <Head
        kind={
          <span className="text-ink-2 capitalize">
            {d.instance ? 'Instance' : 'Assumption'} · {d.axis}
          </span>
        }
        title={d.name}
        mono={d.id}
        path={d.path.map((p) => ({ label: p.name, onClick: () => onSelect({ type: 'assumption', id: p.id }) }))}
      />
      {d.summary ? (
        <p className="m-0 pb-4 text-body">
          <RichText>{d.summary}</RichText>
        </p>
      ) : null}
      {d.mathlib?.length || d.stage ? (
        <div className="flex flex-wrap gap-1.5 pb-5">
          {d.mathlib?.map((m) => (
            <Chip key={m} mono>
              {m}
            </Chip>
          ))}
          {d.stage ? <Chip tone="ink">Stage {d.stage}</Chip> : null}
        </div>
      ) : null}
      {onFind ? (
        <div className="pb-5">
          <Button variant="outline" size="sm" arrow onClick={() => onFind(d.id)}>
            Find theorems for this setting
          </Button>
        </div>
      ) : null}
      {d.coverage ? <CoverageFold c={d.coverage} onSelect={onSelect} /> : null}
      <Fold title="Applies here" count={d.coveringTotal} open>
        <p className="m-0 mb-2 text-note text-ink-3">Results that assume this, or something weaker on the same axis.</p>
        <Rows rs={d.covering} total={d.coveringTotal} onSelect={onSelect} empty="Nothing registered covers this region yet." />
      </Fold>
      <Fold title="Inside this region" count={d.specializingTotal} open={d.coveringTotal === 0}>
        <p className="m-0 mb-2 text-note text-ink-3">Results that assume something stronger.</p>
        <Rows rs={d.specializing} total={d.specializingTotal} onSelect={onSelect} />
      </Fold>
      {d.children.length ? (
        <Fold title="Refinements" count={d.children.length}>
          <div className="flex flex-wrap gap-1.5">
            {d.children.map((c) => (
              <button key={c.id} type="button" onClick={() => onSelect({ type: 'assumption', id: c.id })} className="hover:opacity-60">
                <Chip tone="outline">{c.name}</Chip>
              </button>
            ))}
          </div>
        </Fold>
      ) : null}
    </>
  );
}

function PillarPanel({ d, onSelect }: { d: PillarDetail; onSelect: Select }) {
  return (
    <>
      <Head kind={<span className="text-ink-2">Theorem family</span>} title={`${d.id} ${d.name}`} />
      <p className="m-0 pb-4 text-body">{d.question}</p>
      <div className="mb-5 overflow-x-auto bg-well px-3 py-2 text-[13px]">
        <Tex display>{d.target}</Tex>
      </div>
      <Fold title="Results" count={d.results.length} open>
        <Rows rs={d.results} onSelect={onSelect} empty="No results registered yet." />
      </Fold>
      <div className="border-t border-line-strong pt-4">
        <ButtonLink href="/problems?view=matrix" variant="quiet" arrow>
          {d.id} across all stages
        </ButtonLink>
      </div>
    </>
  );
}
