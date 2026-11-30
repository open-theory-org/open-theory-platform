'use client';

import type { ReactNode } from 'react';
import { Button, ButtonLink, Chip, StatusGlyph, StatusMark } from '@/components/ui';
import { RichText, Tex } from '@/components/math/Tex';
import { AgentBox } from '@/components/theorem/AgentBox';
import {
  AXIS_IDS,
  FORMAL,
  FORMAL_LABEL,
  STAGES,
  assumptionPath,
  dependents,
  displayStatus,
  formalDeclaration,
  formalStatus,
  generalizedBy,
  getAssumption,
  getResult,
  pillarMeta,
  resultsForAssumption,
  resultsInPillar,
  stageOf,
  taskAssumption,
} from '@/lib/registry';
import type { Pillar, Result } from '@/lib/schema';

export type Selection = { type: 'assumption' | 'result' | 'pillar'; id: string };

type Select = (s: Selection) => void;

export function Inspector({
  selection,
  onSelect,
  onClose,
  onFind,
}: {
  selection: Selection;
  onSelect: Select;
  onClose: () => void;
  /** Open the theorem finder with this assumption in the setting. */
  onFind?: (assumptionId: string) => void;
}) {
  return (
    <div className="flex flex-col">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          {selection.type === 'result' ? <ResultPanel id={selection.id} onSelect={onSelect} /> : null}
          {selection.type === 'assumption' ? <AssumptionPanel id={selection.id} onSelect={onSelect} onFind={onFind} /> : null}
          {selection.type === 'pillar' ? <PillarPanel id={selection.id as Pillar} onSelect={onSelect} /> : null}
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

function ResultRow({ r, onSelect }: { r: Result; onSelect: Select }) {
  return (
    <button type="button" onClick={() => onSelect({ type: 'result', id: r.id })} className="flex w-full items-start gap-2 py-1 text-left text-note hover:opacity-60">
      <StatusGlyph status={displayStatus(r)} size={11} className="mt-[3px]" />
      <span className="min-w-0">
        <span className="block font-mono text-[11px] text-ink-3">{r.id}</span>
        <span className="block text-ink">{r.title}</span>
      </span>
    </button>
  );
}

function Rows({ rs, onSelect, empty }: { rs: Result[]; onSelect: Select; empty?: string }) {
  if (!rs.length) return <p className="m-0 text-note text-ink-3">{empty ?? 'None.'}</p>;
  return (
    <div className="flex flex-col gap-0.5">
      {rs.map((r) => (
        <ResultRow key={r.id} r={r} onSelect={onSelect} />
      ))}
    </div>
  );
}

/* ─────────────────────────────── Panels ─────────────────────────────── */

function ResultPanel({ id, onSelect }: { id: string; onSelect: Select }) {
  const r = getResult(id);
  if (!r) return null;
  const deps = (r.dependsOn ?? []).map((d) => getResult(d)!);
  const users = dependents(r.id);
  const gens = (r.generalizes ?? []).map((g) => getResult(g)!);
  const genBy = generalizedBy(r.id);
  const decl = formalDeclaration(r.id);
  const t = taskAssumption(r);
  const stage = stageOf(r);
  const leanUrl = decl?.file && FORMAL.source && FORMAL.commit ? `${FORMAL.source}/blob/${FORMAL.commit}/${decl.file}${decl.line ? `#L${decl.line}` : ''}` : null;
  const assumptions = [...r.assumptions].sort(
    (a, b) => AXIS_IDS.indexOf(a.split('.')[0] as never) - AXIS_IDS.indexOf(b.split('.')[0] as never),
  );

  return (
    <>
      <Head
        kind={<StatusMark status={displayStatus(r)} label={`${statusWord(r)} · ${r.kind}`} />}
        title={r.title}
        mono={r.lean?.decl ?? r.id}
        path={[
          ...(r.pillar ? [{ label: `${r.pillar} ${pillarMeta(r.pillar).name}`, onClick: () => onSelect({ type: 'pillar', id: r.pillar! }) }] : []),
          ...(t ? [{ label: getAssumption(t)!.name, onClick: () => onSelect({ type: 'assumption', id: t }) }] : []),
        ]}
      />
      <p className="m-0 pb-4 text-body">
        <RichText>{r.summary}</RichText>
      </p>
      {r.statement ? (
        <div className="mb-4 overflow-x-auto bg-well px-3 py-2 text-[13px]">
          <Tex display>{r.statement}</Tex>
        </div>
      ) : null}
      <dl className="m-0 grid grid-cols-[96px_minmax(0,1fr)] gap-y-1.5 pb-5 text-note">
        <dt className="text-ink-3">Id</dt>
        <dd className="m-0 font-mono text-[12px]">{r.id}</dd>
        <dt className="text-ink-3">Lean</dt>
        <dd className="m-0">{FORMAL_LABEL[formalStatus(r.id)]}</dd>
        {stage ? (
          <>
            <dt className="text-ink-3">Stage</dt>
            <dd className="m-0">
              {stage.id} · {stage.name}
            </dd>
          </>
        ) : null}
      </dl>
      <div className="flex flex-wrap gap-2.5 pb-5">
        <ButtonLink href={`/theorems/${encodeURIComponent(r.id)}`} arrow>
          Theorem card
        </ButtonLink>
        {leanUrl ? (
          <ButtonLink href={leanUrl} external variant="outline">
            Lean ↗
          </ButtonLink>
        ) : (
          <Button variant="outline" disabled title={FORMAL.source ? 'No declaration reported for this id' : 'Lean core repository not linked yet'}>
            Lean ↗
          </Button>
        )}
      </div>
      <AgentBox id={r.id} onOpen={(rid) => onSelect({ type: 'result', id: rid })} className="mb-5 p-4" />

      <Fold title="Assumptions" count={assumptions.length} open>
        <div className="flex flex-col gap-1">
          {assumptions.map((a) => (
            <button key={a} type="button" onClick={() => onSelect({ type: 'assumption', id: a })} className="flex items-baseline gap-3 text-left text-note hover:opacity-60">
              <span className="w-[5.5rem] shrink-0 text-ink-3 capitalize">{a.split('.')[0]}</span>
              <span>{getAssumption(a)?.name}</span>
            </button>
          ))}
          {!assumptions.length ? (
            <p className="m-0 text-note text-ink-3">
              {r.chapter && !r.pillar ? 'Not stated: only atlas cards record the region a result covers.' : r.kind === 'definition' ? 'None: a foundations definition.' : 'None: it holds in every setting.'}
            </p>
          ) : null}
        </div>
      </Fold>
      <Fold title="Depends on" count={deps.length}>
        <Rows rs={deps} onSelect={onSelect} empty="To be identified during proof development." />
      </Fold>
      <Fold title="Used by" count={users.length}>
        <Rows rs={users} onSelect={onSelect} />
      </Fold>
      {gens.length || genBy.length ? (
        <Fold title="Generalization" count={gens.length + genBy.length}>
          {gens.length ? <p className="m-0 mb-1 text-note text-ink-3">Extends</p> : null}
          {gens.length ? <Rows rs={gens} onSelect={onSelect} /> : null}
          {genBy.length ? <p className="m-0 mt-2 mb-1 text-note text-ink-3">Extended by</p> : null}
          {genBy.length ? <Rows rs={genBy} onSelect={onSelect} /> : null}
        </Fold>
      ) : null}
      {r.literature?.length ? (
        <Fold title="Literature" count={r.literature.length}>
          <div className="flex flex-col gap-2">
            {r.literature.map((c, i) => (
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

function statusWord(r: Result) {
  if (r.kind === 'definition') return 'Foundations';
  return { definition: 'Definition', unexplored: 'Unexplored', conjectured: 'Conjectured', 'in-progress': 'In progress', proved: 'Proved', verified: 'Verified', refuted: 'Refuted' }[displayStatus(r)];
}

function AssumptionPanel({ id, onSelect, onFind }: { id: string; onSelect: Select; onFind?: (id: string) => void }) {
  const a = getAssumption(id);
  if (!a) return null;
  const path = assumptionPath(id).slice(0, -1);
  const { covering, specializing } = resultsForAssumption(id);
  const stage = STAGES.find((s) => s.region === id);

  return (
    <>
      <Head
        kind={
          <span className="text-ink-2 capitalize">
            {a.instance ? 'Instance' : 'Assumption'} · {a.axis}
          </span>
        }
        title={a.name}
        mono={a.id}
        path={path.map((p) => ({ label: p.name, onClick: () => onSelect({ type: 'assumption', id: p.id }) }))}
      />
      {a.summary ? (
        <p className="m-0 pb-4 text-body">
          <RichText>{a.summary}</RichText>
        </p>
      ) : null}
      {a.mathlib?.length || stage ? (
        <div className="flex flex-wrap gap-1.5 pb-5">
          {a.mathlib?.map((m) => (
            <Chip key={m} mono>
              {m}
            </Chip>
          ))}
          {stage ? <Chip tone="ink">Stage {stage.id}</Chip> : null}
        </div>
      ) : null}
      {onFind ? (
        <div className="pb-5">
          <Button variant="outline" size="sm" arrow onClick={() => onFind(id)}>
            Find theorems for this setting
          </Button>
        </div>
      ) : null}
      <Fold title="Applies here" count={covering.length} open>
        <p className="m-0 mb-2 text-note text-ink-3">Results that assume this, or something weaker on the same axis.</p>
        <Rows rs={covering} onSelect={onSelect} empty="Nothing registered covers this region yet." />
      </Fold>
      <Fold title="Inside this region" count={specializing.length} open={covering.length === 0}>
        <p className="m-0 mb-2 text-note text-ink-3">Results that assume something stronger.</p>
        <Rows rs={specializing} onSelect={onSelect} />
      </Fold>
      {a.children.length ? (
        <Fold title="Refinements" count={a.children.length}>
          <div className="flex flex-wrap gap-1.5">
            {a.children.map((c) => (
              <button key={c} type="button" onClick={() => onSelect({ type: 'assumption', id: c })} className="hover:opacity-60">
                <Chip tone="outline">{getAssumption(c)!.name}</Chip>
              </button>
            ))}
          </div>
        </Fold>
      ) : null}
    </>
  );
}

function PillarPanel({ id, onSelect }: { id: Pillar; onSelect: Select }) {
  const p = pillarMeta(id);
  const rs = resultsInPillar(id);
  return (
    <>
      <Head kind={<span className="text-ink-2">Theorem family</span>} title={`${p.id} ${p.name}`} />
      <p className="m-0 pb-4 text-body">{p.question}</p>
      <div className="mb-5 overflow-x-auto bg-well px-3 py-2 text-[13px]">
        <Tex display>{p.target}</Tex>
      </div>
      <Fold title="Results" count={rs.length} open>
        <Rows rs={rs} onSelect={onSelect} empty="No results registered yet." />
      </Fold>
      <div className="border-t border-line-strong pt-4">
        <ButtonLink href="/problems?view=matrix" variant="quiet" arrow>
          {p.id} across all stages
        </ButtonLink>
      </div>
    </>
  );
}
