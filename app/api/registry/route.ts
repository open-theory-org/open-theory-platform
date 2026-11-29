import { NextResponse } from 'next/server';
import { FORMAL, STAGES, PILLARS, PROGRAMME_PROBLEMS, allAssumptions, allResults, displayStatus, formalStatus } from '@/lib/registry';
import { MILESTONES } from '@/content/stages';

/** The whole knowledge graph as JSON, for agents, scripts and the Lean core repo's tooling. */
export function GET() {
  return NextResponse.json({
    schema: 'opentheory.registry/v1',
    formal: { source: FORMAL.source, commit: FORMAL.commit, toolchain: FORMAL.toolchain, generatedAt: FORMAL.generatedAt },
    pillars: PILLARS,
    assumptions: allAssumptions(),
    results: allResults().map((r) => ({ ...r, formalStatus: formalStatus(r.id), displayStatus: displayStatus(r) })),
    stages: STAGES,
    milestones: MILESTONES,
    problems: PROGRAMME_PROBLEMS,
  });
}
