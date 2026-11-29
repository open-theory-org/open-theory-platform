'use client';

import type { KeyboardEvent, ReactNode } from 'react';
import { useRef } from 'react';
import { cn } from './cn';

export interface TabItem<T extends string> {
  id: T;
  label: ReactNode;
  count?: number;
}

/**
 * View switcher in the site's nav style: grey labels that turn ink, and the
 * brand dot marks the active one. Arrow keys move between tabs.
 *
 * Render each panel with id={`${idPrefix}-panel-${tab.id}`} and
 * aria-labelledby={`${idPrefix}-tab-${tab.id}`}.
 */
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  idPrefix = 'ot',
  label,
  className,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  idPrefix?: string;
  /** Accessible name for the tab list. */
  label: string;
  className?: string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function onKeyDown(e: KeyboardEvent, index: number) {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (index + dir + items.length) % items.length;
    refs.current[next]?.focus();
    onChange(items[next].id);
  }

  return (
    <div role="tablist" aria-label={label} className={cn('flex flex-wrap items-center gap-x-8 gap-y-2', className)}>
      {items.map((item, i) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            type="button"
            id={`${idPrefix}-tab-${item.id}`}
            aria-selected={active}
            aria-controls={`${idPrefix}-panel-${item.id}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              'relative inline-flex cursor-pointer items-center gap-2 text-body transition-colors duration-200',
              active ? 'text-ink' : 'text-ink-3 hover:text-ink',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'absolute top-1/2 -left-3.5 size-1.5 -translate-y-1/2 rounded-full bg-ink transition-[opacity,scale] duration-300 ease-ot',
                active ? 'scale-100 opacity-100' : 'scale-0 opacity-0',
              )}
            />
            {item.label}
            {item.count !== undefined ? <span className="text-note text-ink-4 tabular-nums">{item.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
