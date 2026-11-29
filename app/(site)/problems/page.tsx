import type { Metadata } from 'next';
import { Statement } from '@/components/ui';
import { ProblemViews, type ViewId } from '@/components/problems/ProblemViews';
import { ResearchMatrix } from '@/components/problems/ResearchMatrix';
import { Targets } from '@/components/problems/Targets';
import { Timeline } from '@/components/problems/Timeline';
import { STAGES, allResults, blockers, stageOf } from '@/lib/registry';

export const metadata: Metadata = { title: 'Open problems — OpenTheory' };

const OPEN = new Set(['unexplored', 'conjectured', 'in-progress']);
const VIEWS: ViewId[] = ['targets', 'matrix', 'timeline'];

export default async function ProblemsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const requested = (await searchParams).view as ViewId | undefined;
  const initial = requested && VIEWS.includes(requested) ? requested : 'targets';
  const open = allResults()
    .filter((r) => r.pillar && OPEN.has(r.status))
    .sort((a, b) => (stageOf(a)?.index ?? 99) - (stageOf(b)?.index ?? 99) || a.id.localeCompare(b.id));
  const ready = open.filter((r) => blockers(r.id).length === 0).length;

  return (
    <div className="ot-pad flex flex-col gap-12 pt-12 pb-24">
      <header className="flex max-w-4xl flex-col gap-5">
        <p className="m-0 text-index text-ink-4">Open problems</p>
        <Statement muted={`${open.length} open targets, ${ready} ready to work on.`}>What to prove next.</Statement>
      </header>
      <ProblemViews
        initial={initial}
        panels={[
          { id: 'targets', label: 'Targets', count: open.length, content: <Targets open={open} /> },
          { id: 'matrix', label: 'Matrix', content: <ResearchMatrix /> },
          { id: 'timeline', label: 'Timeline', count: STAGES.filter((s) => s.state !== 'reference').length, content: <Timeline /> },
        ]}
      />
    </div>
  );
}
