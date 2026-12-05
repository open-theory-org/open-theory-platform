'use client';

import { useMemo, useState } from 'react';
import { Button, Chip, StatusGlyph, cn } from '@/components/ui';
import type { Selection } from '@/lib/mapdata';
import type { CombinationEvaluation, EvaluatedArchitecture, ExplorerPayload, ExplorerPrimitive, ExplorerTheorem } from '@/lib/unified6axis';

const AXIS_SHORT: Record<string, string> = {
  task: 'Task',
  population: 'Pop',
  sampling: 'Samp',
  architecture: 'Arch',
  algorithm: 'Alg',
  objective: 'Obj',
  joint: 'Joint',
};

const BRIDGE_WORD: Record<string, string> = {
  testable: 'Testable',
  untestable: 'Untestable',
  split: 'Split',
  open: 'Bridge open',
};

/**
 * Compact live Multi-Axis Combination Bar sitting directly above the treemap canvas.
 * Lets users pin multiple primitives across all 6+1 axes (including multiple in the same axis)
 * AND inspect their custom Models.Grammar architecture live.
 */
export function CombinationBar({
  explorer,
  pinned,
  customArch,
  evaluation,
  inspectingCombo,
  onAdd,
  onRemove,
  onClear,
  onOpenComposer,
  onClearArch,
  onToggleInspect,
}: {
  explorer: ExplorerPayload;
  pinned: string[];
  customArch: EvaluatedArchitecture | null;
  evaluation: CombinationEvaluation | null;
  inspectingCombo: boolean;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onOpenComposer: () => void;
  onClearArch: () => void;
  onToggleInspect: () => void;
}) {
  const [q, setQ] = useState('');
  const primById = useMemo(() => new Map(explorer.primitives.map((p) => [p.id, p])), [explorer]);
  const derivedSet = useMemo(() => new Set(customArch?.derivedPrimitives.map((d) => d.primitive) ?? []), [customArch]);
  const manualPinned = useMemo(() => pinned.filter((id) => !derivedSet.has(id)), [pinned, derivedSet]);

  const query = q.trim().toLowerCase();
  const suggestions = useMemo(() => {
    if (!query) return [];
    const terms = query.split(/\s+/);
    const out: ExplorerPrimitive[] = [];
    for (const p of explorer.primitives) {
      if (pinned.includes(p.id)) continue;
      const hay = `${p.name} ${p.id} ${p.axis} ${(p.typeclasses ?? []).join(' ')}`.toLowerCase();
      if (terms.every((t) => hay.includes(t))) {
        out.push(p);
        if (out.length === 8) break;
      }
    }
    return out;
  }, [query, explorer.primitives, pinned]);

  return (
    <div className="flex flex-wrap items-center gap-2 border border-line-strong bg-paper px-3 py-2 text-note">
      <span className="font-mono text-[11px] uppercase tracking-wider text-ink-3">Setting</span>

      {/* Custom composed architecture chip */}
      {customArch && !customArch.empty ? (
        <span className="inline-flex items-center gap-1.5 bg-ink px-2.5 py-1 text-[12px] text-paper">
          <button type="button" onClick={onOpenComposer} className="hover:underline">
            {customArch.summary}
          </button>
          <span className="text-paper/60">({customArch.derivedPrimitives.length} prims)</span>
          <button type="button" onClick={onClearArch} aria-label="Remove custom architecture" className="ml-0.5 text-paper/70 hover:text-paper">
            ×
          </button>
        </span>
      ) : null}

      {/* Manually pinned primitives across axes */}
      {manualPinned.map((id) => {
        const p = primById.get(id);
        return (
          <span key={id} className="inline-flex items-center gap-1.5 border border-line-ink bg-well px-2 py-0.5 text-[12px] text-ink">
            <span className="font-mono text-[10.5px] uppercase text-ink-3">{AXIS_SHORT[p?.axis ?? ''] ?? p?.axis}</span>
            <span>{p?.name ?? id}</span>
            <button type="button" onClick={() => onRemove(id)} aria-label={`Remove ${p?.name ?? id}`} className="text-ink-3 hover:text-ink">
              ×
            </button>
          </span>
        );
      })}

      {/* Quick inline search to add any of the 1,653 Mathlib / TorchLean / 6+1 primitives */}
      <div className="relative min-w-[200px] max-w-[280px] flex-1">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && suggestions[0]) {
              onAdd(suggestions[0].id);
              setQ('');
            }
            if (e.key === 'Escape') setQ('');
          }}
          placeholder="+ Add assumption (e.g. RingHom, Lipschitz, IID, GD)…"
          aria-label="Add assumption to combination"
          style={{ outline: 'none' }}
          className="w-full bg-well-soft px-2.5 py-1 text-[12.5px] text-ink placeholder:text-ink-3 focus:bg-well"
        />
        {query ? (
          <div className="absolute top-8 left-0 z-30 w-[340px] max-w-[90vw] border border-line-strong bg-paper">
            {suggestions.length ? (
              <ul className="m-0 list-none p-0">
                {suggestions.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onAdd(s.id);
                        setQ('');
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] hover:bg-well-soft"
                    >
                      <span className="w-11 shrink-0 font-mono text-[10.5px] uppercase text-ink-3">{AXIS_SHORT[s.axis] ?? s.axis}</span>
                      <span className="min-w-0 flex-1 truncate text-ink">{s.name}</span>
                      {s.generated ? <span className="font-mono text-[10px] text-ink-3">Mathlib</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 px-3 py-2 text-[12px] text-ink-3">No matching primitive in the 6+1 space.</p>
            )}
          </div>
        ) : null}
      </div>

      {/* Live summary counters & actions */}
      {evaluation && pinned.length > 0 ? (
        <div className="ml-auto flex flex-wrap items-center gap-2 text-[12px]">
          <span className="font-mono text-ink-2">
            {evaluation.applicable.length} claims · +{evaluation.implied.length} implied · {evaluation.openGaps.length} gaps
          </span>
          <button
            type="button"
            onClick={onToggleInspect}
            className={cn(
              'border px-2.5 py-1 text-[12px] transition-colors',
              inspectingCombo ? 'border-ink bg-ink text-paper' : 'border-line-strong bg-paper text-ink hover:border-ink',
            )}
          >
            {inspectingCombo ? 'Showing combination' : 'Inspect combination'}
          </button>
          <button type="button" onClick={onClear} className="text-ink-3 underline hover:text-ink">
            Clear
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Side panel displaying the full mathematical analysis of the user's pinned multi-axis combination:
 *   - "What changed" delta when adding/removing a Mathlib assumption
 *   - Active custom Models.Grammar architecture + Lean proofs
 *   - Applicable proved claims, lower bounds, open theorems & "[L_R, U_R]" brackets
 *   - "1 Assumption Away" theorems (with 1-click "+ Pin" to test adding that assumption!)
 *   - Open (Observable × Modality) gaps and world-axis Bridge testability
 */
export function CombinationInspector({
  explorer,
  evaluation,
  customArch,
  onSelectNode,
  onAddPrimitive,
  onOpenComposer,
  onClose,
}: {
  explorer: ExplorerPayload;
  evaluation: CombinationEvaluation;
  customArch: EvaluatedArchitecture | null;
  onSelectNode: (sel: Selection) => void;
  onAddPrimitive: (id: string) => void;
  onOpenComposer: () => void;
  onClose: () => void;
}) {
  const primById = useMemo(() => new Map(explorer.primitives.map((p) => [p.id, p])), [explorer]);
  const nameOf = (id: string) => primById.get(id)?.name ?? id;

  const selectTheorem = (t: ExplorerTheorem) => {
    const type: Selection['type'] =
      t.source === 'lean-6axis' ? 'lean6' : t.source === 'open-frontier' ? 'open-frontier' : 'result';
    onSelectNode({ type, id: t.nodeId });
  };

  return (
    <div className="flex flex-col">
      <div className="flex items-start justify-between gap-4 pb-4">
        <div className="min-w-0 flex-1">
          <p className="m-0 text-note text-ink-2">Combination · {evaluation.pinned.length} pinned</p>
          <h2 className="m-0 mt-1 text-title font-heavy">What holds in this setting</h2>
          <p className="m-0 mt-1 font-mono text-[11.5px] text-ink-3">
            {evaluation.closure.size} satisfied primitives ({evaluation.implied.length} implied via Lean Mathlib edges)
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="flex size-9 shrink-0 items-center justify-center border border-line-strong text-ink-2 hover:border-ink hover:text-ink"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
            <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        </button>
      </div>

      {/* Live "What changed" Delta card when adding/removing an assumption */}
      {evaluation.delta ? (
        <div className="mb-4 border border-line-ink bg-well px-3.5 py-3 text-note">
          <p className="m-0 font-mono text-[11px] uppercase tracking-wider text-ink-3">What changed</p>
          {evaluation.delta.added.length ? (
            <p className="m-0 mt-1 text-ink">
              Added: <strong className="font-medium">{evaluation.delta.added.map(nameOf).join(', ')}</strong>
            </p>
          ) : null}
          {evaluation.delta.removed.length ? (
            <p className="m-0 mt-1 text-ink-2">Removed: {evaluation.delta.removed.map(nameOf).join(', ')}</p>
          ) : null}
          <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0 text-[12.5px] text-ink-2">
            <li>
              <strong className="font-medium text-ink">+{evaluation.delta.newlyUnlocked.length}</strong> newly unlocked claims
            </li>
            <li>
              <strong className="font-medium text-ink">+{evaluation.delta.newlyImplied.length}</strong> implied Mathlib/axis ancestors
            </li>
            {evaluation.delta.droppedLowerBounds.length ? (
              <li className="text-ink">
                <strong>{evaluation.delta.droppedLowerBounds.length}</strong> weaker lower bound(s) may no longer hold (added assumption may rule out their hard instance)
              </li>
            ) : null}
          </ul>
          {evaluation.delta.newlyUnlocked.length ? (
            <div className="mt-2 flex flex-col gap-0.5 border-t border-line-strong pt-2">
              {evaluation.delta.newlyUnlocked.slice(0, 6).map((t) => (
                <button key={t.id} type="button" onClick={() => selectTheorem(t)} className="flex items-start gap-2 py-0.5 text-left text-[12.5px] hover:opacity-60">
                  <StatusGlyph status={t.status} size={10} className="mt-1" />
                  <span className="text-ink">{t.title}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Active Custom Architecture */}
      {customArch && !customArch.empty ? (
        <div className="mb-4 border border-line-strong bg-well-soft px-3.5 py-3 text-note">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-ink">{customArch.summary}</span>
            <Button size="sm" variant="outline" onClick={onOpenComposer}>
              Edit
            </Button>
          </div>
          <p className="m-0 mt-1.5 break-all font-mono text-[11px] text-ink-2">{customArch.leanExpr}</p>
          <div className="mt-2 flex flex-wrap gap-1">
            {customArch.derivedPrimitives.map((d) => (
              <Chip key={d.primitive} mono>
                {d.shortId}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}

      {/* Applicable Proved Theorems */}
      <Section title="Applicable proved claims" count={evaluation.provedUpper.length} open>
        {!evaluation.provedUpper.length ? (
          <p className="m-0 text-note text-ink-3">No proved upper/universal theorem matches this exact combination yet.</p>
        ) : (
          <div className="flex flex-col gap-1">
            {evaluation.provedUpper.slice(0, 60).map((t) => (
              <button key={t.id} type="button" onClick={() => selectTheorem(t)} className="flex w-full items-start gap-2 py-1 text-left text-note hover:opacity-60">
                <StatusGlyph status={t.status} size={11} className="mt-[3px]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-ink">{t.title}</span>
                  <span className="block font-mono text-[11px] text-ink-3">
                    {t.observableId} · {t.modality}
                    {t.nonvacKernel ? ' · non-vacuous' : ''}
                    {t.minimal ? ' · minimal' : ''}
                    {t.bracket ? ` · [${t.bracket.status}]` : ''}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </Section>

      {/* Lower Bounds / Limits */}
      {evaluation.lowerBounds.length ? (
        <Section title="Lower bounds & countermodels" count={evaluation.lowerBounds.length} open>
          <div className="flex flex-col gap-1">
            {evaluation.lowerBounds.map((t) => (
              <button key={t.id} type="button" onClick={() => selectTheorem(t)} className="flex w-full items-start gap-2 py-1 text-left text-note hover:opacity-60">
                <StatusGlyph status={t.status} size={11} className="mt-[3px]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-ink">{t.title}</span>
                  <span className="block font-mono text-[11px] text-ink-3">
                    {t.observableId} · {t.modality}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </Section>
      ) : null}

      {/* 1 Assumption Away */}
      {evaluation.oneAway.length ? (
        <Section title="1 assumption away (click + to test)" count={evaluation.oneAway.length} open>
          <div className="flex flex-col gap-2">
            {evaluation.oneAway.slice(0, 12).map(({ theorem: t, missing }) => (
              <div key={t.id} className="flex items-start justify-between gap-2 bg-well-soft px-2.5 py-2 text-note">
                <button type="button" onClick={() => selectTheorem(t)} className="min-w-0 flex-1 text-left hover:opacity-60">
                  <span className="block text-ink">{t.title}</span>
                  <span className="block font-mono text-[11px] text-ink-3">needs: {nameOf(missing)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddPrimitive(missing)}
                  className="shrink-0 border border-line-strong bg-paper px-2 py-0.5 text-[11.5px] text-ink hover:border-ink"
                >
                  + Pin
                </button>
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      {/* Open Theorems & Structural Gaps */}
      <Section title="Open theorems & uncovered gaps" count={evaluation.openTheorems.length + evaluation.openGaps.length}>
        {evaluation.openTheorems.length ? (
          <div className="mb-3 flex flex-col gap-1">
            <p className="m-0 text-[12px] text-ink-3">Registered open conjectures applying here:</p>
            {evaluation.openTheorems.map((t) => (
              <button key={t.id} type="button" onClick={() => selectTheorem(t)} className="flex items-start gap-2 py-1 text-left text-note hover:opacity-60">
                <StatusGlyph status="conjectured" size={11} className="mt-[3px]" />
                <span className="text-ink">{t.title}</span>
              </button>
            ))}
          </div>
        ) : null}
        {evaluation.openGaps.length ? (
          <div className="flex flex-wrap gap-1.5">
            {evaluation.openGaps.map((g) => (
              <Chip key={`${g.observableId}.${g.modality}`} tone="outline">
                {g.observableId} · {g.modality}
              </Chip>
            ))}
          </div>
        ) : (
          <p className="m-0 text-note text-ink-3">Every T1–T4 × modality cell has a proved theorem here.</p>
        )}
      </Section>

      {/* Bridge Testability */}
      {evaluation.worldBridge.length ? (
        <Section title="Bridge testability (world axes)" count={evaluation.worldBridge.length} open>
          <div className="flex flex-col gap-1.5 text-note">
            {evaluation.worldBridge.map((w) => (
              <div key={w.id} className="bg-well-soft px-2.5 py-2">
                <p className="m-0 font-medium text-ink">
                  {w.name} <span className="font-mono text-[11px] font-normal text-ink-3">({w.axis})</span>
                </p>
                <p className="m-0 mt-0.5 font-mono text-[11px] text-ink-2">
                  samples: {BRIDGE_WORD[w.samples] ?? w.samples} · queries: {BRIDGE_WORD[w.queries] ?? w.queries}
                </p>
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      {/* Implied Mathlib / Axis Closure */}
      {evaluation.implied.length ? (
        <Section title="Implied via Lean Mathlib edges" count={evaluation.implied.length}>
          <div className="flex flex-wrap gap-1">
            {evaluation.implied.slice(0, 80).map((id) => (
              <button key={id} type="button" onClick={() => onSelectNode({ type: 'assumption', id })} className="hover:opacity-60">
                <Chip>{nameOf(id)}</Chip>
              </button>
            ))}
            {evaluation.implied.length > 80 ? <span className="text-note text-ink-3">+{evaluation.implied.length - 80} more</span> : null}
          </div>
        </Section>
      ) : null}
    </div>
  );
}

function Section({ title, count, open, children }: { title: string; count?: number; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group border-t border-line-strong">
      <summary className="flex cursor-pointer list-none items-center gap-2 py-3 text-body font-medium [&::-webkit-details-marker]:hidden">
        <span className="text-[10px] text-ink-3 transition-transform duration-200 group-open:rotate-90" aria-hidden>
          ▶
        </span>
        {title}
        {count !== undefined ? <span className="text-ink-3 tabular-nums">{count}</span> : null}
      </summary>
      <div className="pb-3.5">{children}</div>
    </details>
  );
}
