import Link from 'next/link';
import { NAV } from './nav';

export function SiteFooter() {
  return (
    <footer className="mt-auto pb-10">
      <div className="ot-pad">
        <div className="h-px bg-line-strong" />
      </div>
      <div className="ot-grid items-start pt-10">
        <p className="col-span-12 text-[clamp(40px,4.6vw,72px)] leading-[0.95] font-medium tracking-[-0.04em] md:col-span-6">
          Open Theory
        </p>
        <p className="col-span-6 mt-6 max-w-xs text-ink-2 md:col-span-3 md:mt-0">
          A map of deep learning theory. Proofs live in the Lean core repository.
        </p>
        <nav aria-label="Footer" className="col-span-6 mt-6 grid grid-cols-2 gap-x-5 text-ink-3 md:col-span-3 md:mt-0">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="ot-link-line w-fit hover:text-ink">
              {item.label}
            </Link>
          ))}
          <Link href="/design-system" className="ot-link-line w-fit hover:text-ink">
            Design system
          </Link>
          <a href="/api/registry" className="ot-link-line w-fit hover:text-ink">
            Registry JSON
          </a>
        </nav>
      </div>
    </footer>
  );
}
