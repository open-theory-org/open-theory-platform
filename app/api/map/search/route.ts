import { searchIndex } from '@/lib/mapdata';

/** One row per selectable node, fetched on the map's first search. */
export const dynamic = 'force-static';

export function GET() {
  return Response.json(searchIndex());
}
