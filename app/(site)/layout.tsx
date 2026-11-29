import { SiteHeader } from '@/components/site/SiteHeader';
import { SiteFooter } from '@/components/site/SiteFooter';
import { FORMAL, FORMAL_LINKED } from '@/lib/registry';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader formal={{ linked: FORMAL_LINKED, commit: FORMAL.commit }} />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </>
  );
}
