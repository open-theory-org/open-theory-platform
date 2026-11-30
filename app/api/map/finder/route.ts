import { finderData } from '@/lib/mapdata';

/** The hand-written assumption tree and the atlas cards, for the theorem finder. */
export const dynamic = 'force-static';

export function GET() {
  return Response.json(finderData());
}
