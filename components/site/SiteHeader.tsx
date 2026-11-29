'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Brand } from '@/components/ui';
import { NAV } from './nav';

export function SiteHeader({ formal }: { formal: { linked: boolean; commit: string | null } }) {
  const pathname = usePathname();
  const active = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  return (
    <header className="sticky top-0 z-30 bg-nav backdrop-blur-[16px]">
      <div className="ot-pad flex h-16 items-center gap-7">
        <Brand suffix="Theory map" />

        <nav aria-label="Main navigation" className="ml-auto hidden items-center gap-8 md:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active(item.href) ? 'page' : undefined}
              className={`whitespace-nowrap transition-colors duration-300 ease-ot ${
                active(item.href) ? 'text-ink' : 'text-ink-3 hover:text-ink'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <span
          className="ml-2 hidden h-9 items-center gap-2 bg-well px-3.5 text-note text-ink-3 lg:inline-flex"
          title={formal.linked ? `Formal status from Lean core @ ${formal.commit}` : 'The Lean core repository is not linked yet'}
        >
          <span className={`block size-1.5 rounded-full ${formal.linked ? 'bg-st-verified' : 'bg-ink-4'}`} aria-hidden />
          {formal.linked ? <>Lean core <span className="font-mono text-index">{formal.commit?.slice(0, 7)}</span></> : 'Lean core not linked'}
        </span>
      </div>

      <nav aria-label="Main navigation" className="ot-pad flex gap-5 overflow-x-auto pb-3 md:hidden">
        {NAV.map((item) => (
          <Link key={item.href} href={item.href} className={active(item.href) ? 'text-ink' : 'text-ink-3'}>
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
