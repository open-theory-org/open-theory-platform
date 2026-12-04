import { generativeSkeleton } from '@/lib/generative-data';

/** Full Generative Atlas skeleton (Audit ON: includes tier1-logical & vacuity checks). Built once, served static. */
export const dynamic = 'force-static';

export function GET() {
  return Response.json(generativeSkeleton(true));
}
