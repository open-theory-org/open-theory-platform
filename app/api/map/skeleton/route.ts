import { skeleton } from '@/lib/mapdata';

/** The map's skeleton: every node's rectangle, status and label, in tree order. Built once, served static. */
export const dynamic = 'force-static';

export function GET() {
  return Response.json(skeleton());
}
