import Link from 'next/link';
import { Chip, StatusGlyph } from '@/components/ui';
import { MILESTONES } from '@/content/stages';
import { STAGES, allResults, bestStatus, stageOf } from '@/lib/registry';
import type { Citation, Result } from '@/lib/schema';

const STATE = { active: 'Active', next: 'Next', planned: 'Planned', reference: 'Reference' } as const;

export function Timeline() {
  const results = allResults();
  // A paper can support several results; list it once with all of them.
  const papers = new Map<string, { c: Citation; rs: Result[] }>();
  results
    .flatMap((r) => (r.literature ?? []).map((c) => ({ c, r })))
    .sort((a, b) => a.c.year - b.c.year || a.c.authors.localeCompare(b.c.authors))
    .forEach(({ c, r }) => {
      const key = `${c.year}|${c.title}`;
      const e = papers.get(key) ?? { c, rs: [] };
      if (!e.rs.includes(r)) e.rs.push(r);
      papers.set(key, e);
    });

  return (
    <div className="flex flex-col gap-20">
      <section className="grid grid-cols-1 gap-10 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <h2 className="m-0 text-title font-heavy">Stages</h2>
          <p className="m-0 text-note text-ink-3">Stages widen the task region step by step. A stage is complete when T1–T5 hold for its region.</p>
        </div>
        <ol className="m-0 flex list-none flex-col p-0">
          {STAGES.filter((s) => s.state !== 'reference').map((s) => {
            const rs = results.filter((r) => r.pillar && stageOf(r)?.id === s.id);
            const best = bestStatus(rs);
            return (
              <li key={s.id} className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-4 pb-8 last:pb-0">
                <span className="relative flex justify-center" aria-hidden>
                  <span className={`mt-1.5 block size-2.5 rounded-full ${s.state === 'active' ? 'bg-ink' : 'border border-line-ink bg-paper'}`} />
                  <span className="absolute top-5 bottom-[-6px] w-px bg-line-strong" />
                </span>
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[12px] text-ink-3">{s.id}</span>
                    <span className="text-lead font-medium">{s.name}</span>
                    <Chip tone={s.state === 'active' ? 'ink' : 'well'}>{STATE[s.state]}</Chip>
                  </div>
                  <p className="m-0 text-note text-ink-2">{s.goal}</p>
                  <p className="m-0 flex items-center gap-2 text-note text-ink-3">
                    {best ? <StatusGlyph status={best} size={11} /> : null}
                    {rs.length ? `${rs.length} registered · ${new Set(rs.map((r) => r.pillar)).size} of 6 theorem families touched` : 'No targets registered yet'}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="grid grid-cols-1 gap-10 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <h2 className="m-0 text-title font-heavy">Milestones</h2>
          <p className="m-0 text-note text-ink-3">Planned milestones are not dated until they are scheduled.</p>
        </div>
        <ul className="m-0 list-none border-t border-line-strong p-0">
          {MILESTONES.map((m) => (
            <li key={m.title} className="grid grid-cols-[96px_minmax(0,1fr)] gap-6 border-b border-line-strong py-4">
              <span className="font-mono text-[12px] text-ink-3">{m.date ?? '—'}</span>
              <div className="flex flex-col gap-1">
                <span className="flex items-center gap-2 text-body">
                  <span className={`block size-2 rounded-full ${m.done ? 'bg-ink' : 'border border-line-ink'}`} aria-hidden />
                  {m.title}
                  <span className="sr-only">{m.done ? '(done)' : '(planned)'}</span>
                </span>
                <span className="text-note text-ink-3">{m.detail}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid grid-cols-1 gap-10 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <h2 className="m-0 text-title font-heavy">Literature</h2>
          <p className="m-0 text-note text-ink-3">
            Every paper cited in the registry, by year. <em>Proof</em> means the paper proves the result; <em>evidence</em> is empirical support only and never
            upgrades a status.
          </p>
        </div>
        <ul className="m-0 list-none border-t border-line-strong p-0">
          {[...papers.values()].map(({ c, rs }) => (
            <li key={`${c.year}|${c.title}`} className="grid grid-cols-[96px_minmax(0,1fr)] gap-6 border-b border-line-strong py-4">
              <span className="text-lead font-heavy tabular-nums">{c.year}</span>
              <div className="flex flex-col gap-1.5">
                <span className="text-body">{c.title}</span>
                <span className="text-note text-ink-3">
                  {c.authors}
                  {c.venue ? ` · ${c.venue}` : ''}
                  {c.arxiv ? (
                    <>
                      {' · '}
                      <a href={`https://arxiv.org/abs/${c.arxiv}`} className="ot-link-line hover:text-ink" target="_blank" rel="noreferrer">
                        arXiv:{c.arxiv}
                      </a>
                    </>
                  ) : null}
                </span>
                <span className="flex flex-wrap items-center gap-2 text-note">
                  <Chip tone={c.role === 'proof' ? 'ink' : 'outline'}>{c.role === 'proof' ? 'Proof' : c.role === 'background' ? 'Background' : 'Evidence'}</Chip>
                  {rs.map((r) => (
                    <Link key={r.id} href={`/theorems/${encodeURIComponent(r.id)}`} className="font-mono text-[12px] text-ink-2 hover:text-ink">
                      {r.id}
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
