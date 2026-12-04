import { generativeChunk, generativeChunkCount } from '@/lib/generative-data';

/** Lazy 256-node detail chunks for the substantive Generative Atlas. */
export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return Array.from({ length: generativeChunkCount(false) }, (_, k) => ({ k: String(k) }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ k: string }> }) {
  const { k } = await params;
  return Response.json(generativeChunk(Number(k), false));
}
