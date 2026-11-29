import type { ReactNode } from 'react';
import { cn } from './cn';

/**
 * Grey panel with 28px corners that holds a diagram, treemap or graph
 * (site: .theory-figure). The only rounded surface in the system.
 */
export function Figure({
  children,
  caption,
  className,
}: {
  children: ReactNode;
  caption?: ReactNode;
  className?: string;
}) {
  return (
    <figure className="m-0">
      <div className={cn('relative overflow-hidden rounded-figure bg-well', className)}>{children}</div>
      {caption ? <figcaption className="mt-3 text-note text-ink-3">{caption}</figcaption> : null}
    </figure>
  );
}

/**
 * Equal columns divided by vertical hairlines, outer edges included
 * (site: .focus-row / .focus-card). Stacks with horizontal rules on small screens.
 */
export function Columns({ children, cols = 3, className }: { children: ReactNode; cols?: 2 | 3 | 4; className?: string }) {
  const grid = { 2: 'md:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'md:grid-cols-2 xl:grid-cols-4' }[cols];
  return (
    <div
      className={cn(
        'grid grid-cols-1 border-y border-line md:border-y-0',
        '[&>*]:border-line [&>*]:py-7 md:[&>*]:border-l md:[&>*]:px-9 md:[&>*]:py-1 md:[&>*:last-child]:border-r',
        '[&>*+*]:border-t md:[&>*+*]:border-t-0',
        grid,
        className,
      )}
    >
      {children}
    </div>
  );
}

export interface Metric {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
}

/** A row of headline numbers in hairline columns, each topped by an index numeral. */
export function MetricStrip({ metrics, className }: { metrics: Metric[]; className?: string }) {
  return (
    <Columns cols={metrics.length >= 4 ? 4 : (Math.max(2, metrics.length) as 2 | 3)} className={className}>
      {metrics.map((m, i) => (
        <div key={i} className="flex flex-col gap-2">
          <p className="m-0 mb-3 text-index text-ink-4">{String(i + 1).padStart(3, '0')}</p>
          <p className="m-0 text-[40px] leading-none font-heavy tracking-[-0.04em] tabular-nums">{m.value}</p>
          <p className="m-0 text-body">{m.label}</p>
          {m.note ? <p className="m-0 text-note text-ink-3">{m.note}</p> : null}
        </div>
      ))}
    </Columns>
  );
}

export interface LineItem {
  label: ReactNode;
  note?: ReactNode;
  href?: string;
  external?: boolean;
}

/** List of rows between hairlines, label left and grey note right (site: .community-lines). */
export function LineList({ items, className }: { items: LineItem[]; className?: string }) {
  const row = 'flex items-baseline justify-between gap-6 border-b border-line-strong py-[18px] text-body';
  return (
    <ul className={cn('m-0 list-none border-t border-line-strong p-0', className)}>
      {items.map((item, i) => {
        const inner = (
          <>
            <span>{item.label}</span>
            {item.note ? <span className="text-right text-note text-ink-3">{item.note}</span> : null}
          </>
        );
        return (
          <li key={i}>
            {item.href ? (
              <a
                href={item.href}
                className={cn(row, 'transition-opacity duration-200 hover:opacity-55')}
                {...(item.external ? { target: '_blank', rel: 'noreferrer' } : {})}
              >
                {inner}
              </a>
            ) : (
              <div className={row}>{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Full-width hairline (site: .rule). */
export function Rule({ className }: { className?: string }) {
  return <div role="separator" className={cn('h-px bg-line-strong', className)} />;
}

/** Lean source and other code. Sits on the well, like every secondary surface. */
export function CodeBlock({ children, title, meta, className }: { children: string; title?: ReactNode; meta?: ReactNode; className?: string }) {
  return (
    <div className={cn('bg-well', className)}>
      {title || meta ? (
        <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-2.5 text-note text-ink-3">
          <span className="font-mono text-[12px]">{title}</span>
          {meta ? <span>{meta}</span> : null}
        </div>
      ) : null}
      <pre className="m-0 overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-ink">
        <code>{children}</code>
      </pre>
    </div>
  );
}
