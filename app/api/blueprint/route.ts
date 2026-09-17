import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET() {
  const remoteUrl = process.env.MATH_REPO_BLUEPRINT_URL || process.env.NEXT_PUBLIC_MATH_REPO_BLUEPRINT_URL;

  if (remoteUrl) {
    try {
      const res = await fetch(remoteUrl, {
        next: { revalidate: 60 },
      });
      if (res.ok) {
        const data = await res.json();
        return NextResponse.json(data, {
          headers: {
            'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
          },
        });
      }
    } catch {
      // Fallback to local bundled blueprint if remote fetch fails
    }
  }

  // Fallback to local public/blueprint.json
  try {
    const localPath = path.join(process.cwd(), 'public', 'blueprint.json');
    if (fs.existsSync(localPath)) {
      const fileData = fs.readFileSync(localPath, 'utf-8');
      const json = JSON.parse(fileData);
      return NextResponse.json(json, {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      });
    }
  } catch (err) {
    return NextResponse.json(
      { error: 'Failed to read local blueprint data' },
      { status: 500 }
    );
  }

  return NextResponse.json({ message: 'No blueprint data available' }, { status: 404 });
}
