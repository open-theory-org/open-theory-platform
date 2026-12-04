import { generativeSkeleton } from '@/lib/generative-data';

/** Substantive Generative Atlas skeleton (Audit OFF). Built once, served static. */
export const dynamic = 'force-static';

export function GET() {
  return Response.json(generativeSkeleton(false));
}
