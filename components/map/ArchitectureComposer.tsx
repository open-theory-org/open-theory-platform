'use client';

import { useMemo, useState } from 'react';
import { Button, Chip, cn } from '@/components/ui';
import {
  evaluateArchitecture,
  type ArchBlock,
  type EvaluatedArchitecture,
  type GrammarAtom,
  type GrammarCatalog,
} from '@/lib/unified6axis';

let uidSeq = 1;
const nextUid = () => `b${uidSeq++}`;

function makeStarter(kind: 'mlp' | 'resblock' | 'attn' | 'ssm'): ArchBlock[] {
  if (kind === 'mlp') {
    return [
      { uid: nextUid(), kind: 'atom', atomId: 'linear_bias_free' },
      { uid: nextUid(), kind: 'atom', atomId: 'act_relu' },
      { uid: nextUid(), kind: 'atom', atomId: 'linear_bias_free' },
    ];
  }
  if (kind === 'resblock') {
    return [
      {
        uid: nextUid(),
        kind: 'stack',
        times: 4,
        body: [
          {
            uid: nextUid(),
            kind: 'residual',
            body: [
              { uid: nextUid(), kind: 'atom', atomId: 'linear_bias_free' },
              { uid: nextUid(), kind: 'atom', atomId: 'act_relu' },
              { uid: nextUid(), kind: 'atom', atomId: 'linear_bias_free' },
            ],
          },
        ],
      },
    ];
  }
  if (kind === 'attn') {
    return [
      {
        uid: nextUid(),
        kind: 'stack',
        times: 6,
        body: [
          {
            uid: nextUid(),
            kind: 'residual',
            body: [
              { uid: nextUid(), kind: 'atom', atomId: 'layer_norm' },
              { uid: nextUid(), kind: 'atom', atomId: 'causal_attention' },
            ],
          },
          {
            uid: nextUid(),
            kind: 'residual',
            body: [
              { uid: nextUid(), kind: 'atom', atomId: 'layer_norm' },
              { uid: nextUid(), kind: 'atom', atomId: 'linear' },
              { uid: nextUid(), kind: 'atom', atomId: 'act_gelu' },
              { uid: nextUid(), kind: 'atom', atomId: 'linear' },
            ],
          },
        ],
      },
    ];
  }
  return [
    {
      uid: nextUid(),
      kind: 'scan',
      steps: 16,
      body: [
        { uid: nextUid(), kind: 'atom', atomId: 'ssm_step' },
        { uid: nextUid(), kind: 'atom', atomId: 'act_silu' },
      ],
    },
  ];
}

/**
 * Interactive Custom Architecture Composer backed strictly by OpenTheory's Lean
 * `Models.Grammar.Atom` primitives, `Arch` combinators (`seq`, `residual`, `stack`, `par`,
 * `scan`, `tie`), and proved preservation theorems (`Properties.lean`, `Features.lean`).
 */
export function ArchitectureComposer({
  open,
  grammar,
  sourceRepo,
  commit,
  blocks,
  onChangeBlocks,
  onApply,
  onClose,
}: {
  open: boolean;
  grammar: GrammarCatalog;
  sourceRepo: string;
  commit: string | null;
  blocks: ArchBlock[];
  onChangeBlocks: (next: ArchBlock[]) => void;
  onApply: (evaluated: EvaluatedArchitecture) => void;
  onClose: () => void;
}) {
  const [stackN, setStackN] = useState(4);
  const [scanT, setScanT] = useState(16);

  const atomById = useMemo(() => new Map(grammar.atoms.map((a) => [a.id, a])), [grammar]);
  const categories = useMemo(() => {
    const byCat = new Map<string, GrammarAtom[]>();
    for (const a of grammar.atoms) {
      const list = byCat.get(a.category) ?? [];
      list.push(a);
      byCat.set(a.category, list);
    }
    return [...byCat.entries()];
  }, [grammar]);

  const evaluated = useMemo(() => evaluateArchitecture(blocks, grammar, sourceRepo, commit), [blocks, grammar, sourceRepo, commit]);

  if (!open) return null;

  const appendAtom = (atomId: string) => {
    onChangeBlocks([...blocks, { uid: nextUid(), kind: 'atom', atomId }]);
  };

  const wrapAll = (kind: 'residual' | 'stack' | 'scan' | 'tie' | 'par') => {
    if (!blocks.length) return;
    if (kind === 'residual') onChangeBlocks([{ uid: nextUid(), kind: 'residual', body: blocks }]);
    else if (kind === 'stack') onChangeBlocks([{ uid: nextUid(), kind: 'stack', times: stackN, body: blocks }]);
    else if (kind === 'scan') onChangeBlocks([{ uid: nextUid(), kind: 'scan', steps: scanT, body: blocks }]);
    else if (kind === 'tie') onChangeBlocks([{ uid: nextUid(), kind: 'tie', body: blocks }]);
    else if (kind === 'par') {
      const mid = Math.max(1, Math.floor(blocks.length / 2));
      const left = blocks.slice(0, mid);
      const right = blocks.slice(mid).length ? blocks.slice(mid) : [{ uid: nextUid(), kind: 'atom' as const, atomId: 'linear_bias_free' }];
      onChangeBlocks([{ uid: nextUid(), kind: 'par', left, right }]);
    }
  };

  const removeAt = (idx: number) => onChangeBlocks(blocks.filter((_, i) => i !== idx));
  const moveAt = (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= blocks.length) return;
    const copy = [...blocks];
    [copy[idx], copy[j]] = [copy[j], copy[idx]];
    onChangeBlocks(copy);
  };
  const unwrapAt = (idx: number) => {
    const b = blocks[idx];
    if (b.kind === 'atom') return;
    const inner = b.kind === 'par' ? [...b.left, ...b.right] : b.body;
    const copy = [...blocks];
    copy.splice(idx, 1, ...inner);
    onChangeBlocks(copy);
  };
  const wrapSingle = (idx: number, kind: 'residual' | 'stack' | 'tie') => {
    const copy = [...blocks];
    const target = copy[idx];
    copy[idx] =
      kind === 'residual'
        ? { uid: nextUid(), kind: 'residual', body: [target] }
        : kind === 'stack'
          ? { uid: nextUid(), kind: 'stack', times: stackN, body: [target] }
          : { uid: nextUid(), kind: 'tie', body: [target] };
    onChangeBlocks(copy);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink/25 p-4 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-label="Build an architecture from Lean primitives"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex max-h-[min(860px,calc(100dvh-2rem))] w-[min(1220px,100%)] flex-col overflow-hidden border border-line-strong bg-paper text-ink">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-line-strong px-6 py-4">
          <div>
            <p className="m-0 font-mono text-[11px] uppercase tracking-wider text-ink-3">Models.Grammar.Arch · Closed TorchLean Atoms</p>
            <h2 className="m-0 mt-0.5 text-title font-heavy">Build an architecture from primitives</h2>
            <p className="m-0 mt-1 text-note text-ink-2">
              Compose layers from Lean atoms and combinators. Derived Architecture primitives are computed strictly from proved Lean preservation theorems.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close architecture composer"
            className="flex size-9 shrink-0 items-center justify-center border border-line-strong text-ink-2 hover:border-ink hover:text-ink"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
              <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.4" />
            </svg>
          </button>
        </div>

        {/* Body: 3 columns */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[310px_minmax(0,1fr)_340px]">
          {/* Col 1: Atom Palette */}
          <div className="border-b border-line-strong p-5 lg:overflow-y-auto lg:border-r lg:border-b-0">
            <p className="m-0 text-note font-medium text-ink">1. Click atoms to append</p>
            <div className="mt-3 flex flex-col gap-4">
              {categories.map(([cat, atoms]) => (
                <div key={cat}>
                  <p className="m-0 mb-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-3">{cat}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {atoms.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => appendAtom(a.id)}
                        title={`${a.lean_expr} (${a.lean_op})`}
                        className="border border-line-strong bg-paper px-2.5 py-1 text-left text-[12.5px] text-ink transition-colors hover:border-ink hover:bg-well"
                      >
                        + {a.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Col 2: Composed Term Canvas */}
          <div className="flex flex-col border-b border-line-strong p-5 lg:overflow-y-auto lg:border-r lg:border-b-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="m-0 text-note font-medium text-ink">2. Your composed pipeline ({evaluated.atomCount} ops · depth {evaluated.depth})</p>
              <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                <span className="text-ink-3">Editable start:</span>
                {(['mlp', 'resblock', 'attn', 'ssm'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => onChangeBlocks(makeStarter(k))}
                    className="border border-line-strong px-2 py-0.5 text-ink-2 hover:border-ink hover:text-ink"
                  >
                    {k === 'mlp' ? '2-Layer ReLU' : k === 'resblock' ? '4× ResBlock' : k === 'attn' ? '6× Causal Attn' : '16-step SSM'}
                  </button>
                ))}
                {blocks.length ? (
                  <button type="button" onClick={() => onChangeBlocks([])} className="ml-1 text-ink-3 underline hover:text-ink">
                    Clear
                  </button>
                ) : null}
              </div>
            </div>

            {/* Combinator wrap bar */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5 bg-well px-3 py-2 text-[12px]">
              <span className="mr-1 font-mono text-[11px] text-ink-3">Wrap all:</span>
              <button
                type="button"
                disabled={!blocks.length}
                onClick={() => wrapAll('residual')}
                className="border border-line-strong bg-paper px-2 py-1 hover:border-ink disabled:opacity-40"
              >
                residual(x + f)
              </button>
              <span className="inline-flex items-center border border-line-strong bg-paper">
                <button
                  type="button"
                  disabled={!blocks.length}
                  onClick={() => wrapAll('stack')}
                  className="px-2 py-1 hover:bg-well disabled:opacity-40"
                >
                  stack ×
                </button>
                <input
                  type="number"
                  min={1}
                  max={128}
                  value={stackN}
                  onChange={(e) => setStackN(Math.max(1, Math.min(128, Number(e.target.value) || 1)))}
                  aria-label="Stack count"
                  className="w-11 border-l border-line-strong bg-transparent px-1.5 py-0.5 font-mono text-[12px] text-ink"
                />
              </span>
              <button
                type="button"
                disabled={!blocks.length}
                onClick={() => wrapAll('par')}
                className="border border-line-strong bg-paper px-2 py-1 hover:border-ink disabled:opacity-40"
              >
                par (A ‖ B)
              </button>
              <span className="inline-flex items-center border border-line-strong bg-paper">
                <button
                  type="button"
                  disabled={!blocks.length}
                  onClick={() => wrapAll('scan')}
                  className="px-2 py-1 hover:bg-well disabled:opacity-40"
                >
                  scan T=
                </button>
                <input
                  type="number"
                  min={1}
                  max={512}
                  value={scanT}
                  onChange={(e) => setScanT(Math.max(1, Math.min(512, Number(e.target.value) || 1)))}
                  aria-label="Scan steps"
                  className="w-12 border-l border-line-strong bg-transparent px-1.5 py-0.5 font-mono text-[12px] text-ink"
                />
              </span>
              <button
                type="button"
                disabled={!blocks.length}
                onClick={() => wrapAll('tie')}
                className="border border-line-strong bg-paper px-2 py-1 hover:border-ink disabled:opacity-40"
              >
                tie (shared weights)
              </button>
            </div>

            {/* Block list */}
            <div className="mt-4 flex flex-1 flex-col gap-2">
              {!blocks.length ? (
                <div className="flex flex-1 flex-col items-center justify-center border border-dashed border-line-strong p-8 text-center text-note text-ink-3">
                  <p className="m-0 text-body text-ink-2">Start building your own architecture</p>
                  <p className="m-0 mt-1.5 max-w-[340px]">
                    Click atoms on the left to chain layers with <span className="font-mono">seq</span>, then wrap blocks with{' '}
                    <span className="font-mono">residual</span>, <span className="font-mono">stack</span>, <span className="font-mono">par</span>,{' '}
                    <span className="font-mono">scan</span>, or <span className="font-mono">tie</span>.
                  </p>
                </div>
              ) : (
                blocks.map((b, idx) => (
                  <div key={b.uid} className="border border-line-strong bg-well-soft p-3">
                    <div className="flex items-start justify-between gap-2">
                      <BlockView block={b} atomById={atomById} />
                      <div className="flex shrink-0 items-center gap-1 text-[11px]">
                        <button type="button" onClick={() => moveAt(idx, -1)} disabled={idx === 0} className="border border-line-strong bg-paper px-1.5 py-0.5 disabled:opacity-30" title="Move up">
                          ↑
                        </button>
                        <button type="button" onClick={() => moveAt(idx, 1)} disabled={idx === blocks.length - 1} className="border border-line-strong bg-paper px-1.5 py-0.5 disabled:opacity-30" title="Move down">
                          ↓
                        </button>
                        <button type="button" onClick={() => wrapSingle(idx, 'residual')} className="border border-line-strong bg-paper px-1.5 py-0.5 hover:border-ink" title="Wrap in residual">
                          +res
                        </button>
                        <button type="button" onClick={() => wrapSingle(idx, 'stack')} className="border border-line-strong bg-paper px-1.5 py-0.5 hover:border-ink" title={`Stack ×${stackN}`}>
                          ×{stackN}
                        </button>
                        {b.kind !== 'atom' ? (
                          <button type="button" onClick={() => unwrapAt(idx)} className="border border-line-strong bg-paper px-1.5 py-0.5 hover:border-ink" title="Unwrap combinator">
                            unwrap
                          </button>
                        ) : null}
                        <button type="button" onClick={() => removeAt(idx)} className="border border-line-strong bg-paper px-1.5 py-0.5 text-ink-3 hover:border-ink hover:text-ink" title="Remove">
                          ×
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {evaluated.leanExpr ? (
              <div className="mt-4 bg-well px-3 py-2.5">
                <p className="m-0 font-mono text-[10.5px] uppercase tracking-wider text-ink-3">Lean Models.Grammar.Arch Term</p>
                <p className="m-0 mt-1 break-all font-mono text-[11.5px] text-ink">{evaluated.leanExpr}</p>
              </div>
            ) : null}
          </div>

          {/* Col 3: Lean-Proved Derived Primitives */}
          <div className="flex flex-col p-5 lg:overflow-y-auto">
            <p className="m-0 text-note font-medium text-ink">3. Lean-derived Architecture primitives ({evaluated.derivedPrimitives.length})</p>
            <p className="m-0 mt-1 text-[12.5px] text-ink-3">
              Each primitive below follows from Lean preservation theorems in <span className="font-mono">Models/Grammar/</span> and will be pinned into the map&apos;s Combination Bar.
            </p>
            <div className="mt-3 flex flex-1 flex-col gap-2">
              {!evaluated.derivedPrimitives.length ? (
                <p className="m-0 text-note text-ink-3">Add at least one atom to derive Architecture primitives.</p>
              ) : (
                evaluated.derivedPrimitives.map((d) => (
                  <div key={d.primitive} className="border border-line-strong bg-paper px-3 py-2 text-note">
                    <div className="flex items-center justify-between gap-2">
                      <Chip tone="ink">{d.shortId}</Chip>
                      {d.leanUrl ? (
                        <a href={d.leanUrl} target="_blank" rel="noreferrer" className="font-mono text-[11px] text-ink-2 underline hover:text-ink">
                          Lean ↗
                        </a>
                      ) : null}
                    </div>
                    <p className="m-0 mt-1 text-[12px] text-ink-2">{d.reason}</p>
                    <p className="m-0 mt-0.5 break-all font-mono text-[10.5px] text-ink-3">{d.leanProof}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-strong bg-well-soft px-6 py-3.5">
          <span className="font-mono text-[12px] text-ink-2">{evaluated.summary}</span>
          <div className="flex items-center gap-2.5">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={evaluated.empty}
              onClick={() => {
                onApply(evaluated);
                onClose();
              }}
            >
              Apply {evaluated.derivedPrimitives.length} derived primitives to map →
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function BlockView({ block, atomById, nested = false }: { block: ArchBlock; atomById: Map<string, GrammarAtom>; nested?: boolean }) {
  if (block.kind === 'atom') {
    const a = atomById.get(block.atomId);
    return (
      <div className={cn('min-w-0', nested && 'pl-3')}>
        <span className="text-[13.5px] font-medium text-ink">{a?.label ?? block.atomId}</span>
        <span className="ml-2 font-mono text-[11px] text-ink-3">{a?.lean_expr}</span>
      </div>
    );
  }
  if (block.kind === 'par') {
    return (
      <div className={cn('min-w-0 flex-1', nested && 'pl-3')}>
        <p className="m-0 font-mono text-[11.5px] font-medium text-ink">par (left ‖ right)</p>
        <div className="mt-1.5 grid grid-cols-2 gap-2 border-l-2 border-line-ink pl-2.5">
          <div className="flex flex-col gap-1">
            {block.left.map((x) => (
              <BlockView key={x.uid} block={x} atomById={atomById} nested />
            ))}
          </div>
          <div className="flex flex-col gap-1 border-l border-line-strong pl-2">
            {block.right.map((x) => (
              <BlockView key={x.uid} block={x} atomById={atomById} nested />
            ))}
          </div>
        </div>
      </div>
    );
  }
  const title =
    block.kind === 'residual'
      ? 'residual (x + f(x))'
      : block.kind === 'stack'
        ? `stack × ${block.times}`
        : block.kind === 'scan'
          ? `scan (${block.steps} steps)`
          : 'tie (shared weights)';
  return (
    <div className={cn('min-w-0 flex-1', nested && 'pl-3')}>
      <p className="m-0 font-mono text-[11.5px] font-medium text-ink">{title}</p>
      <div className="mt-1.5 flex flex-col gap-1 border-l-2 border-line-ink pl-2.5">
        {block.body.map((x) => (
          <BlockView key={x.uid} block={x} atomById={atomById} nested />
        ))}
      </div>
    </div>
  );
}
