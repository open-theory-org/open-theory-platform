import { generativeSearchIndex } from '@/lib/generative-data';

/** Search rows for the full Audit Generative Atlas. Built once, served static. */
export const dynamic = 'force-static';

export function GET() {
  return Response.json(generativeSearchIndex(true));
}
