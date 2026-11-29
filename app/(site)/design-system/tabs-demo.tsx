'use client';

import { useState } from 'react';
import { Tabs } from '@/components/ui';

const VIEWS = [
  { id: 'atlas', label: 'Atlas', count: 6 },
  { id: 'graph', label: 'Theorem graph', count: 42 },
  { id: 'matrix', label: 'Matrix' },
  { id: 'problems', label: 'Open problems', count: 9 },
] as const;

type View = (typeof VIEWS)[number]['id'];

export function TabsDemo() {
  const [view, setView] = useState<View>('graph');
  const current = VIEWS.find((v) => v.id === view)!;
  return (
    <div>
      <Tabs items={[...VIEWS]} value={view} onChange={setView} label="Platform views" idPrefix="ds" />
      <div
        role="tabpanel"
        id={`ds-panel-${view}`}
        aria-labelledby={`ds-tab-${view}`}
        className="mt-6 border-t border-line-strong pt-4 text-note text-ink-3"
      >
        Showing the {current.label.toLowerCase()} view.
      </div>
    </div>
  );
}
