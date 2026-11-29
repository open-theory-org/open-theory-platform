import type { ReactNode } from 'react';
import { cn } from './cn';

/** Index numeral, e.g. "001" over a card (site: .focus-index). */
export function IndexLabel({ n, digits = 3, className }: { n: number | string; digits?: number; className?: string }) {
  const value = typeof n === 'number' ? String(n).padStart(digits, '0') : n;
  return <p className={cn('m-0 text-index font-book text-ink-4', className)}>{value}</p>;
}

/**
 * Section heading with an optional grey note underneath
 * (site: .approach h2 + p, .community-lead).
 */
export function SectionHeading({
  title,
  note,
  as: Tag = 'h2',
  className,
}: {
  title: ReactNode;
  note?: ReactNode;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
}) {
  return (
    <div className={className}>
      <Tag className="m-0 text-headline font-heavy">{title}</Tag>
      {note ? <p className="mt-3.5 mb-0 max-w-[26em] text-note text-ink-3">{note}</p> : null}
    </div>
  );
}

/**
 * Two-tone statement: heavy ink sentence with a grey continuation
 * (site: .theory-copy, "OpenTheory is the open platform… <span>Open proofs…</span>").
 */
export function Statement({ children, muted, className }: { children: ReactNode; muted?: ReactNode; className?: string }) {
  return (
    <p className={cn('m-0 text-headline font-heavy', className)}>
      {children} {muted ? <span className="text-ink-5">{muted}</span> : null}
    </p>
  );
}

/** Numbered list with large heavy numerals (site: .approach ol). */
export function NumberedList({ items, className }: { items: ReactNode[]; className?: string }) {
  return (
    <ol className={cn('m-0 list-none p-0', className)}>
      {items.map((item, i) => (
        <li key={i} className="mb-8 grid grid-cols-[2.6em_minmax(0,1fr)] items-baseline gap-[18px] text-lead last:mb-0">
          <span className="text-[32px] leading-none font-heavy tracking-[-0.04em]">{String(i + 1).padStart(2, '0')}</span>
          <div>{item}</div>
        </li>
      ))}
    </ol>
  );
}
