'use client';

import type { ReactNode } from 'react';
import { Button, ButtonLink, Chip, StatusGlyph, StatusMark } from '@/components/ui';
import { RichText, Tex } from '@/components/math/Tex';
import { AgentBox } from '@/components/theorem/AgentBox';
import type { Row } from '@/lib/agent';
import type {
  AssumptionDetail,
  CoverageDetail,
  Lean6Detail,
  NodeDetail,
  OpenFrontierDetail,
  PillarDetail,
  ResultDetail,
  Selection,
} from '@/lib/mapdata';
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
  pinnedSet,
  onTogglePin,
}: {
  /** null while the detail is loading. */
  detail: NodeDetail | null;
  onSelect: Select;
  onClose: () => void;
  /** Open the theorem finder with this assumption in the setting. */
  onFind?: (assumptionId: string) => void;
  /** Currently pinned primitives in the live Combination Bar. */
  pinnedSet?: Set<string>;
  /** Toggle pinning an assumption primitive in the live Combination Bar. */
  onTogglePin?: (assumptionId: string) => void;
}) {
  return (
    <div className="flex flex-col">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          {!detail ? <p className="m-0 text-note text-ink-3">Loading…</p> : null}
          {detail?.type === 'result' ? <ResultPanel d={detail} onSelect={onSelect} onTogglePin={onTogglePin} /> : null}
          {detail?.type === 'assumption' ? (
            <AssumptionPanel
              d={detail}
              onSelect={onSelect}
              onFind={onFind}
              pinned={pinnedSet?.has(detail.id)}
              onTogglePin={onTogglePin}
            />
          ) : null}
          {detail?.type === 'pillar' ? <PillarPanel d={detail} onSelect={onSelect} /> : null}
          {detail?.type === 'lean6' ? <Lean6Panel d={detail} onSelect={onSelect} onTogglePin={onTogglePin} /> : null}
          {detail?.type === 'open-frontier' ? <OpenFrontierPanel d={detail} onSelect={onSelect} onTogglePin={onTogglePin} /> : null}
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

function ResultPanel({ d, onSelect, onTogglePin }: { d: ResultDetail; onSelect: Select; onTogglePin?: (id: string) => void }) {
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
      {d.cert ? (
        <div className="flex flex-wrap gap-1.5 pb-4">
          {d.cert.certified_by_lean ? <Chip tone="ink">Kernel-certified</Chip> : null}
          {d.cert.nonvacuity_kernel_certified ? <Chip tone="ink">Tier-A non-vacuous</Chip> : null}
          {d.cert.proved_subset_minimal ? <Chip tone="ink">Proved subset-minimal</Chip> : null}
          {d.cert.bracket ? <Chip>Bracket: {d.cert.bracket.status}</Chip> : null}
          {d.cert.axioms.length ? <Chip mono>Axioms: {d.cert.axioms.join(', ')}</Chip> : null}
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
            <div key={a.id} className="flex items-baseline justify-between gap-2 text-note">
              <button type="button" onClick={() => onSelect({ type: 'assumption', id: a.id })} className="flex min-w-0 flex-1 items-baseline gap-3 text-left hover:opacity-60">
                <span className="w-[5.5rem] shrink-0 text-ink-3 capitalize">{a.axis}</span>
                <span className="truncate">{a.name}</span>
              </button>
              {onTogglePin ? (
                <button type="button" onClick={() => onTogglePin(a.id)} className="shrink-0 font-mono text-[11px] text-ink-3 hover:text-ink" title="Pin into Combination Bar">
                  +pin
                </button>
              ) : null}
            </div>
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

function AssumptionPanel({
  d,
  onSelect,
  onFind,
  pinned,
  onTogglePin,
}: {
  d: AssumptionDetail;
  onSelect: Select;
  onFind?: (id: string) => void;
  pinned?: boolean;
  onTogglePin?: (id: string) => void;
}) {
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
      {d.mathlib?.length || d.typeclasses?.length || d.stage ? (
        <div className="flex flex-wrap gap-1.5 pb-5">
          {d.typeclasses?.map((tc) => (
            <Chip key={tc} mono>
              [{tc}]
            </Chip>
          ))}
          {d.mathlib?.map((m) => (
            <Chip key={m} mono>
              {m}
            </Chip>
          ))}
          {d.stage ? <Chip tone="ink">Stage {d.stage}</Chip> : null}
        </div>
      ) : null}
      {onTogglePin || onFind ? (
        <div className="flex flex-wrap gap-2 pb-5">
          {onTogglePin ? (
            <Button variant={pinned ? 'primary' : 'outline'} size="sm" onClick={() => onTogglePin(d.id)}>
              {pinned ? 'Pinned in combination ✓' : '+ Pin to combination'}
            </Button>
          ) : null}
          {onFind ? (
            <Button variant="outline" size="sm" arrow onClick={() => onFind(d.id)}>
              Find theorems
            </Button>
          ) : null}
        </div>
      ) : null}
      {d.coverage ? <CoverageFold c={d.coverage} onSelect={onSelect} /> : null}
      {d.implies?.length ? (
        <Fold title="Implies (Lean-proved Mathlib/Axis)" count={d.implies.length} open>
          <p className="m-0 mb-2 text-note text-ink-3">Weaker primitives automatically implied when you assume this.</p>
          <div className="flex flex-col gap-1">
            {d.implies.map((e) => (
              <div key={e.id} className="flex items-baseline justify-between gap-2 text-note">
                <button type="button" onClick={() => onSelect({ type: 'assumption', id: e.id })} className="min-w-0 truncate text-left text-ink hover:opacity-60">
                  ⇒ {e.name}
                </button>
                {e.leanUrl ? (
                  <a href={e.leanUrl} target="_blank" rel="noreferrer" className="shrink-0 font-mono text-[11px] text-ink-3 underline hover:text-ink">
                    Lean ↗
                  </a>
                ) : null}
              </div>
            ))}
          </div>
        </Fold>
      ) : null}
      {d.impliedBy?.length ? (
        <Fold title="Stronger Mathlib specializations" count={d.impliedBy.length}>
          <p className="m-0 mb-2 text-note text-ink-3">Stronger primitives that imply this one.</p>
          <div className="flex flex-wrap gap-1.5">
            {d.impliedBy.map((e) => (
              <button key={e.id} type="button" onClick={() => onSelect({ type: 'assumption', id: e.id })} className="hover:opacity-60">
                <Chip tone="outline">{e.name}</Chip>
              </button>
            ))}
          </div>
        </Fold>
      ) : null}
      {d.leanTheorems?.length ? (
        <Fold title="Lean 6-axis theorems" count={d.leanTheorems.length} open>
          <div className="flex flex-col gap-0.5">
            {d.leanTheorems.map((t) => (
              <button key={t.id} type="button" onClick={() => onSelect({ type: 'lean6', id: t.id })} className="flex w-full items-start gap-2 py-1 text-left text-note hover:opacity-60">
                <StatusGlyph status={t.status} size={11} className="mt-[3px]" />
                <span className="min-w-0">
                  <span className="block text-ink">{t.title}</span>
                  {t.sub ? <span className="block truncate font-mono text-[11px] text-ink-3">{t.sub}</span> : null}
                </span>
              </button>
            ))}
          </div>
        </Fold>
      ) : null}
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

function Lean6Panel({ d, onSelect, onTogglePin }: { d: Lean6Detail; onSelect: Select; onTogglePin?: (id: string) => void }) {
  return (
    <>
      <Head kind={<StatusMark status={d.status} label={`${d.statusWord} · ${d.modality}`} />} title={d.title} mono={d.leanDecl ?? d.id} />
      <div className="flex flex-wrap gap-1.5 pb-4">
        <Chip>{d.observable}</Chip>
        {d.certified ? <Chip tone="ink">Kernel-certified</Chip> : null}
        {d.nonvacKernel ? <Chip tone="ink">Tier-A non-vacuous</Chip> : null}
        {d.minimal ? <Chip tone="ink">Proved subset-minimal</Chip> : null}
        {d.bracket ? <Chip>Bracket: {d.bracket.status}</Chip> : null}
      </div>
      {d.conclusion ? (
        <div className="mb-4 bg-well px-3 py-2.5 font-mono text-[12px] break-words text-ink">⊢ {d.conclusion}</div>
      ) : null}
      <dl className="m-0 grid grid-cols-[100px_minmax(0,1fr)] gap-y-1.5 pb-4 text-note">
        <dt className="text-ink-3">Axioms</dt>
        <dd className="m-0 font-mono text-[11.5px] break-all">{d.axioms.length ? d.axioms.join(', ') : 'None (pure kernel)'}</dd>
        {d.bracket ? (
          <>
            <dt className="text-ink-3">Bracket</dt>
            <dd className="m-0 font-mono text-[11.5px]">
              {d.bracket.status} ({d.bracket.lower_count}L / {d.bracket.upper_count}U)
            </dd>
          </>
        ) : null}
      </dl>
      {d.leanUrl ? (
        <div className="pb-5">
          <ButtonLink href={d.leanUrl} external variant="outline">
            Lean source ↗
          </ButtonLink>
        </div>
      ) : null}
      <Fold title="Assumptions (6+1 primitives)" count={d.assumptions.length} open>
        <div className="flex flex-col gap-1">
          {d.assumptions.map((a) => (
            <div key={a.id} className="flex items-baseline justify-between gap-2 text-note">
              <button type="button" onClick={() => onSelect({ type: 'assumption', id: a.id })} className="flex min-w-0 flex-1 items-baseline gap-3 text-left hover:opacity-60">
                <span className="w-[5.5rem] shrink-0 text-ink-3 capitalize">{a.axis}</span>
                <span className="truncate">{a.name}</span>
              </button>
              {onTogglePin ? (
                <button type="button" onClick={() => onTogglePin(a.id)} className="shrink-0 font-mono text-[11px] text-ink-3 hover:text-ink">
                  +pin
                </button>
              ) : null}
            </div>
          ))}
        </div>
      </Fold>
      {d.sideConditions.length ? (
        <Fold title="Side conditions (parameters)" count={d.sideConditions.length}>
          <p className="m-0 mb-2 text-note text-ink-3">Numeric / regularity side conditions of the theorem statement (kept separate from the 6+1 Assumption Space).</p>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 font-mono text-[11.5px] text-ink-2">
            {d.sideConditions.map((s, i) => (
              <li key={i} className="break-words">
                {s}
              </li>
            ))}
          </ul>
        </Fold>
      ) : null}
    </>
  );
}

function OpenFrontierPanel({ d, onSelect, onTogglePin }: { d: OpenFrontierDetail; onSelect: Select; onTogglePin?: (id: string) => void }) {
  return (
    <>
      <Head kind={<StatusMark status="conjectured" label={`Open Frontier · ${d.modality}`} />} title={d.title} mono={d.leanDecl ?? d.id} />
      <div className="flex flex-wrap gap-1.5 pb-4">
        <Chip>{d.observable}</Chip>
        <Chip tone="outline">Unproved open target</Chip>
      </div>
      <p className="m-0 pb-4 text-body text-ink-2">
        Registered open frontier conjecture in Lean. Proving this theorem (or exhibiting a formal countermodel) closes an open cell in the theorem space.
      </p>
      {d.leanUrl ? (
        <div className="pb-5">
          <ButtonLink href={d.leanUrl} external variant="outline">
            Lean target ↗
          </ButtonLink>
        </div>
      ) : null}
      {d.assumptions.length ? (
        <Fold title="Target assumptions" count={d.assumptions.length} open>
          <div className="flex flex-col gap-1">
            {d.assumptions.map((a) => (
              <div key={a.id} className="flex items-baseline justify-between gap-2 text-note">
                <button type="button" onClick={() => onSelect({ type: 'assumption', id: a.id })} className="flex min-w-0 flex-1 items-baseline gap-3 text-left hover:opacity-60">
                  <span className="w-[5.5rem] shrink-0 text-ink-3 capitalize">{a.axis}</span>
                  <span className="truncate">{a.name}</span>
                </button>
                {onTogglePin ? (
                  <button type="button" onClick={() => onTogglePin(a.id)} className="shrink-0 font-mono text-[11px] text-ink-3 hover:text-ink">
                    +pin
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </Fold>
      ) : null}
    </>
  );
}
