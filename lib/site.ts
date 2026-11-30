/**
 * Where the platform is served. It lives under open-theory.org/platform: the website's Vercel
 * project rewrites /platform/* to this app, which is built with this base path (next.config.ts).
 *
 * `next/link`, `useRouter` and Next's assets apply the base path themselves. Raw `<a href>`,
 * `fetch` and absolute URLs built by hand must prefix it.
 */
export const BASE_PATH = '/platform';

/**
 * Public origin for absolute URLs (for example in /api/tasks). Behind the website's rewrite the
 * request origin is this app's own deployment, not open-theory.org, so production sets SITE_URL.
 */
export function siteOrigin(fallback: string): string {
  return process.env.SITE_URL ?? fallback;
}
