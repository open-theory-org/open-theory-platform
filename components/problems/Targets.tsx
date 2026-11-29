import Link from 'next/link';
import { Chip, StatusMark } from '@/components/ui';
import { RichText } from '@/components/math/Tex';
import { PILLARS, PROGRAMME_PROBLEMS, blockers, displayStatus, getAssumption, stageOf } from '@/lib/registry';
import type { Result } from '@/lib/schema';

export function Targets({ open }: { open: Result[] }) {
  return (
    <div className="flex flex-col gap-20">
      <section className="grid grid-cols-1 gap-10 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <h2 className="m-0 text-title font-heavy">Registered targets</h2>
          <p className="m-0 text-note text-ink-3">
            Results stated in the registry and not yet proved, ordered by stage. <em>Blocked by</em> lists unproved prerequisites, including the special cases a
            generalization extends.
          </p>
        </div>
        <ul className="m-0 list-none border-t border-line-strong p-0">
          {open.map((r) => {
            const blocked = blockers(r.id);
            const stage = stageOf(r);
            const pillar = PILLARS.find((p) => p.id === r.pillar)!;
            return (
              <li key={r.id} className="border-b border-line-strong">
                <Link href={`/theorems/${encodeURIComponent(r.id)}`} className="grid grid-cols-1 gap-3 py-5 transition-opacity hover:opacity-60 md:grid-cols-[minmax(0,1fr)_240px] md:gap-8">
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip mono>{r.id}</Chip>
                      <Chip tone="outline">
                        {pillar.id} · {pillar.name}
                      </Chip>
                      {stage ? <span className="text-note text-ink-3">Stage {stage.id} · {stage.name}</span> : null}
                    </div>
                    <span className="text-lead">{r.title}</span>
                    <span className="text-note text-ink-2">
                      <RichText>{r.summary}</RichText>
                    </span>
                  </div>
                  <div className="flex flex-col gap-2 text-note">
                    <StatusMark status={displayStatus(r)} />
                    {blocked.length ? (
                      <span className="text-ink-3">
                        Blocked by <span className="font-mono text-[12px] text-ink-2">{blocked.map((b) => b.id).join(', ')}</span>
                      </span>
                    ) : (
                      <span className="text-ink">Ready: prerequisites proved</span>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="grid grid-cols-1 gap-10 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <h2 className="m-0 text-title font-heavy">Programme questions</h2>
          <p className="m-0 text-note text-ink-3">Questions about the programme as a whole. Each would take many results to settle.</p>
        </div>
        <ul className="m-0 list-none border-t border-line-strong p-0">
          {PROGRAMME_PROBLEMS.map((p) => (
            <li key={p.id} className="grid grid-cols-1 gap-3 border-b border-line-strong py-5 md:grid-cols-[96px_minmax(0,1fr)] md:gap-6">
              <span className="font-mono text-[12px] text-ink-3">{p.id}</span>
              <div className="flex flex-col gap-2">
                <span className="text-lead">{p.title}</span>
                <span className="text-body text-ink-2">{p.question}</span>
                <span className="text-note text-ink-3">{p.why}</span>
                <span className="flex flex-wrap gap-1.5 pt-1">
                  {p.pillars.map((x) => (
                    <Chip key={x} tone="outline">
                      {x}
                    </Chip>
                  ))}
                  {p.regions?.map((a) => (
                    <Link key={a} href={`/?select=${encodeURIComponent(a)}`} className="hover:opacity-60">
                      <Chip>{getAssumption(a)?.name}</Chip>
                    </Link>
                  ))}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
