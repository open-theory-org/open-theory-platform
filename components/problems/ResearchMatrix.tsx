'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Chip, Figure, STATUS_META, StatusGlyph, StatusMark, cn } from '@/components/ui';
import { RichText } from '@/components/math/Tex';
import { PILLARS, STAGES, allResults, bestStatus, displayStatus, stageOf, type DisplayStatus } from '@/lib/registry';
import type { Pillar } from '@/lib/schema';

const LEGEND: DisplayStatus[] = ['unexplored', 'conjectured', 'in-progress', 'proved', 'verified'];
const STATE_LABEL = { active: 'Active', next: 'Next', planned: 'Planned', reference: 'Reference' } as const;

/** Rows = research stages, columns = T1–T6. Each cell summarises the results registered there. */
export function ResearchMatrix() {
  const results = allResults().filter((r) => r.pillar);
  const cell = (stage: string, p: Pillar) => results.filter((r) => r.pillar === p && stageOf(r)?.id === stage);
  const [open, setOpen] = useState<{ stage: string; pillar: Pillar } | null>({ stage: 'S1', pillar: 'T4' });
  const openResults = open ? cell(open.stage, open.pillar) : [];
  const openStage = STAGES.find((s) => s.id === open?.stage);
  const openPillar = PILLARS.find((p) => p.id === open?.pillar);

  return (
    <div className="flex flex-col gap-8">
      <Figure className="overflow-x-auto p-5" caption="Each cell shows the most advanced status among its results. Unregistered cells are empty: nobody has stated a target there yet.">
        <table className="w-full min-w-[880px] border-separate border-spacing-[3px] text-left">
          <thead>
            <tr>
              <th className="w-[260px] px-3 pb-2 text-note font-medium text-ink-3">Stage · task region</th>
              {PILLARS.map((p) => (
                <th key={p.id} className="px-3 pb-2 align-bottom" scope="col">
                  <span className="block text-index text-ink-4">{p.id}</span>
                  <span className="block text-note font-medium">{p.name}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {STAGES.map((s) => (
              <tr key={s.id}>
                <th scope="row" className="bg-paper px-3 py-2.5 align-top">
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-ink-3">{s.id}</span>
                    <span className="text-note font-medium">{s.name}</span>
                  </span>
                  <span className={cn('mt-1 block text-[12px]', s.state === 'active' ? 'text-ink' : 'text-ink-3')}>
                    {s.state === 'active' ? '● ' : ''}
                    {STATE_LABEL[s.state]}
                  </span>
                </th>
                {PILLARS.map((p) => {
                  const rs = cell(s.id, p.id);
                  const best = bestStatus(rs);
                  const isOpen = open?.stage === s.id && open?.pillar === p.id;
                  return (
                    <td key={p.id} className="p-0">
                      <button
                        type="button"
                        onClick={() => setOpen({ stage: s.id, pillar: p.id })}
                        aria-pressed={isOpen}
                        aria-label={`${s.name}, ${p.name}: ${rs.length} results${best ? `, best status ${STATUS_META[best].label}` : ''}`}
                        className={cn(
                          'flex h-[60px] w-full flex-col justify-between px-3 py-2 text-left transition-colors',
                          rs.length ? 'bg-well-soft hover:bg-paper' : 'border border-dashed border-line hover:border-line-ink',
                          isOpen && 'outline-[1.5px] outline-ink -outline-offset-1',
                        )}
                      >
                        <span className="font-mono text-[11px] text-ink-4">
                          {s.id === 'S*' ? `${p.id}*` : `${p.id[1]}.${s.index}`}
                        </span>
                        {best ? (
                          <span className="flex items-center gap-1.5 text-[12px] text-ink-2">
                            <StatusGlyph status={best} size={11} />
                            {STATUS_META[best].label}
                            {rs.length > 1 ? <span className="text-ink-3">· {rs.length}</span> : null}
                          </span>
                        ) : (
                          <span className="text-[12px] text-ink-4">—</span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Figure>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-note text-ink-2">
        {LEGEND.map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <StatusGlyph status={s} />
            {STATUS_META[s].label}
          </span>
        ))}
      </div>

      {open && openStage && openPillar ? (
        <section aria-live="polite" className="grid grid-cols-1 gap-8 border-t border-line-strong pt-8 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="flex flex-col gap-2">
            <p className="m-0 text-index text-ink-4">
              {openStage.id} × {openPillar.id}
            </p>
            <h2 className="m-0 text-title font-heavy">
              {openStage.name} · {openPillar.name}
            </h2>
            <p className="m-0 text-note text-ink-3">{openPillar.question}</p>
            <p className="m-0 text-note text-ink-3">{openStage.goal}</p>
          </div>
          {openResults.length ? (
            <ul className="m-0 flex list-none flex-col border-t border-line-strong p-0">
              {openResults.map((r) => (
                <li key={r.id} className="border-b border-line-strong">
                  <Link href={`/theorems/${encodeURIComponent(r.id)}`} className="grid grid-cols-1 gap-2 py-4 hover:opacity-60 md:grid-cols-[180px_minmax(0,1fr)_auto] md:gap-6">
                    <Chip mono className="w-fit">{r.id}</Chip>
                    <span className="flex flex-col gap-1">
                      <span className="text-body">{r.title}</span>
                      <span className="text-note text-ink-3">
                        <RichText>{r.summary}</RichText>
                      </span>
                    </span>
                    <StatusMark status={displayStatus(r)} className="md:justify-end" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col gap-2 border-t border-line-strong pt-4 text-note text-ink-3">
              <p className="m-0 text-body text-ink-2">No target registered for this cell.</p>
              <p className="m-0">
                Add a theorem card to <code className="font-mono text-[12px]">atlas/theorems</code> in the core repo with pillar {openPillar.id}
                {openStage.region ? (
                  <>
                    {' '}and a region inside <code className="font-mono text-[12px]">{openStage.region}</code>
                  </>
                ) : null}
                .
              </p>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
