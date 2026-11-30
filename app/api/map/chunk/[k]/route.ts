import { chunk, chunkCount } from '@/lib/mapdata';

/** Details of the map nodes k·CHUNK … k·CHUNK + CHUNK − 1, fetched when one of them is selected. */
export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return Array.from({ length: chunkCount() }, (_, k) => ({ k: String(k) }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ k: string }> }) {
  const { k } = await params;
  return Response.json(chunk(Number(k)));
}
