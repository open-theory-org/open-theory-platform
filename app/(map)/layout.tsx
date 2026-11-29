import { SiteHeader } from '@/components/site/SiteHeader';
import { FORMAL, FORMAL_LINKED } from '@/lib/registry';

/** Full-height app shell: the map fills the viewport, no footer. */
export default function MapLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <SiteHeader formal={{ linked: FORMAL_LINKED, commit: FORMAL.commit }} />
      <main className="min-h-0 flex-1">{children}</main>
    </div>
  );
}
