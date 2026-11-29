'use client';

import { useState, type ReactNode } from 'react';
import { Tabs } from '@/components/ui';

export type ViewId = 'targets' | 'matrix' | 'timeline';

/** Three views of the same open problems: the list, the stage × family matrix, the timeline. */
export function ProblemViews({ initial, panels }: { initial: ViewId; panels: { id: ViewId; label: string; count?: number; content: ReactNode }[] }) {
  const [view, setView] = useState<ViewId>(initial);
  const change = (id: ViewId) => {
    setView(id);
    const url = new URL(window.location.href);
    url.searchParams.set('view', id);
    window.history.replaceState(null, '', url);
  };
  return (
    <div className="flex flex-col gap-10">
      <Tabs items={panels.map(({ id, label, count }) => ({ id, label, count }))} value={view} onChange={change} label="Open problem views" idPrefix="op" className="pl-3.5" />
      {panels.map((p) => (
        <div key={p.id} role="tabpanel" id={`op-panel-${p.id}`} aria-labelledby={`op-tab-${p.id}`} hidden={p.id !== view}>
          {p.content}
        </div>
      ))}
    </div>
  );
}
