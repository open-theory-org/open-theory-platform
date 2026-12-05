import { explorerPayload } from '@/lib/unified6axis-server';

/** Unified 6+1 systematic explorer payload: primitives, 2,722 Mathlib implies edges, Models.Grammar catalog, theorems & open frontiers. */
export const dynamic = 'force-static';

export function GET() {
  return Response.json(explorerPayload());
}
