'use client';

import Link from 'next/link';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button, STATUS_META, StatusGlyph, cn } from '@/components/ui';
import { RichText } from '@/components/math/Tex';
import { FinderIndex, PRESETS, addToSetting, assumptionLabel, assumptionTrail, findTheorems, isAncestorOrSelf, readDescription, type Gap, type Match } from '@/lib/finder';
import type { FinderData } from '@/lib/mapdata';
import { BASE_PATH } from '@/lib/site';

/* ─────────────────────────────── State ─────────────────────────────── */

/**
 * Finder state lives with the map so it survives closing the popup, and so the search bar
 * and the inspector can open it with a description or an assumption already filled in.
 */
export function useFinder() {
  const [open, setOpen] = useState(false);
  const [setting, setSetting] = useState<string[]>([]);
  const [text, setTextState] = useState('');
  const [ignored, setIgnored] = useState<string[]>([]);
  const setText = (t: string) => {
    setTextState(t);
    if (!t.trim()) setIgnored([]);
  };
  return {
    open,
    setting,
    text,
    ignored,
    setSetting,
    setText,
    setIgnored,
    close: () => setOpen(false),
    /** Open, optionally with a description to read or an assumption to add. */
    show: (o: { text?: string; add?: string } = {}) => {
      if (o.text !== undefined) setText(o.text);
      if (o.add) setSetting((s) => addToSetting(s, o.add!));
      setOpen(true);
    },
  };
}
export type FinderState = ReturnType<typeof useFinder>;

/* ─────────────────────────────── Dialog ─────────────────────────────── */

const NEARBY_PREVIEW = 6;
const KIND_LABEL = { theorem: 'Theorem', lemma: 'Lemma', corollary: 'Corollary', counterexample: 'Counterexample', definition: 'Definition' } as const;
/* The finder works on a small index (hand-written tree + atlas cards), fetched the first time it opens. */
const IxCtx = createContext<FinderIndex | null>(null);
const useIx = () => useContext(IxCtx)!;
let ixPromise: Promise<FinderIndex> | null = null;
function loadIndex() {
  ixPromise ??= fetch(`${BASE_PATH}/api/map/finder`)
    .then((r) => r.json() as Promise<FinderData>)
    .then((d) => new FinderIndex(d));
  return ixPromise;
}

/** The theorem finder: describe a problem in words or pick its assumptions, see what holds there. */
export function FinderDialog({ finder, onShowOnMap }: { finder: FinderState; onShowOnMap: (resultId: string) => void }) {
  const { open, close } = finder;
  const dialog = useRef<HTMLDialogElement>(null);
  const [ix, setIx] = useState<FinderIndex | null>(null);

  useEffect(() => {
    if (open && !ix) loadIndex().then(setIx);
  }, [open, ix]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onClose={close}
      onClick={(e) => e.target === dialog.current && close()}
      aria-label="Find a theorem"
      className={cn(
        'm-auto h-[min(880px,calc(100dvh-2rem))] max-h-none w-[min(1240px,calc(100vw-2rem))] max-w-none overflow-hidden border border-line-strong bg-paper p-0 text-ink',
        'backdrop:bg-ink/20 backdrop:backdrop-blur-[6px]',
        'transition-[opacity,translate] duration-300 ease-ot starting:open:translate-y-3 starting:open:opacity-0',
      )}
    >
      {open ? (
        ix ? (
          <IxCtx.Provider value={ix}>
            <FinderBody finder={finder} onShowOnMap={onShowOnMap} />
          </IxCtx.Provider>
        ) : (
          <p className="m-0 p-9 text-note text-ink-3">Loading the assumption space…</p>
        )
      ) : null}
    </dialog>
  );
}

function FinderBody({ finder, onShowOnMap }: { finder: FinderState; onShowOnMap: (resultId: string) => void }) {
  const ix = useIx();
  const { setting, text, ignored, setSetting, setText, setIgnored, close } = finder;
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  /* What the description adds: its matches, minus dismissed ones and lines the user already set by hand. */
  const reading = useMemo(() => readDescription(ix, text), [ix, text]);
  const pending = reading.recognised.filter((r) => !ignored.includes(r) && !setting.some((s) => isAncestorOrSelf(s, r) || isAncestorOrSelf(r, s)));
  const effective = useMemo(() => [...setting, ...pending], [setting, pending]);
  const { applies, nearby } = useMemo(() => findTheorems(ix, effective), [ix, effective]);

  const keep = () => {
    setSetting(pending.reduce((s, id) => addToSetting(s, id), setting));
    setText('');
  };
  const toggle = (id: string) => {
    if (setting.includes(id)) setSetting(setting.filter((s) => s !== id));
    else if (pending.includes(id)) setIgnored([...ignored, id]);
    else setSetting(addToSetting(setting, id));
  };

  return (
        <div className="flex h-full flex-col">
          {/* Describe */}
          <header className="flex flex-col gap-5 px-6 pt-6 pb-6 md:px-9 md:pt-8">
            <div className="flex items-start justify-between gap-6">
              <div className="flex flex-col gap-3">
                <p className="m-0 text-index text-ink-4">Find a theorem</p>
                <p className="m-0 max-w-[30em] text-[clamp(26px,2.6vw,36px)] leading-[1.08] font-heavy tracking-[-0.03em]">
                  Describe your problem. <span className="text-ink-5">We list every result that holds there.</span>
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                className="flex size-10 shrink-0 items-center justify-center border border-line-strong text-ink-2 transition-colors hover:border-ink hover:text-ink"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
                  <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.4" />
                </svg>
              </button>
            </div>

            <label className="group flex h-16 items-center gap-4 border border-transparent bg-well px-5 focus-within:border-line-ink">
              <SearchIcon />
              <input
                ref={input}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && pending.length && keep()}
                placeholder="e.g. modular addition, two-layer MLP with quadratic activation, gradient descent"
                aria-label="Describe your problem"
                /* The field's border shows focus; skip the global outline. */
                style={{ outline: 'none' }}
                className="h-full min-w-0 flex-1 bg-transparent text-lead text-ink placeholder:text-ink-4 focus:outline-none"
              />
              {pending.length ? (
                <Button size="sm" onClick={keep} className="shrink-0">
                  Keep {pending.length} <span aria-hidden>↵</span>
                </Button>
              ) : null}
            </label>

            {text.trim() ? (
              <div className="flex flex-col gap-2.5">
                <SuggestionRow label="Read as">
                  {pending.length ? (
                    pending.map((id) => (
                      <Pill key={id} tone="pending" title={`${assumptionTrail(ix, id)}. Click to drop.`} onClick={() => setIgnored([...ignored, id])} mark="×">
                        {assumptionLabel(ix, id)}
                      </Pill>
                    ))
                  ) : (
                    <span className="text-note text-ink-3">Nothing recognised yet. Name the task, the data, the model, the optimizer or the loss.</span>
                  )}
                </SuggestionRow>
                {reading.alternatives.filter((a) => !effective.includes(a)).length ? (
                  <SuggestionRow label="Or">
                    {reading.alternatives
                      .filter((a) => !effective.includes(a))
                      .map((id) => (
                        <Pill key={id} tone="free" title={assumptionTrail(ix, id)} onClick={() => setSetting(addToSetting(setting, id))} mark="+">
                          {assumptionLabel(ix, id)}
                        </Pill>
                      ))}
                  </SuggestionRow>
                ) : null}
              </div>
            ) : !setting.length ? (
              <SuggestionRow label="Try">
                {PRESETS.map((p) => (
                  <Pill key={p.label} tone="free" onClick={() => setText(p.text)} mark="→">
                    {p.label}
                  </Pill>
                ))}
              </SuggestionRow>
            ) : null}
          </header>

          {/* Pick and read */}
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto border-t border-line-strong md:grid-cols-[320px_minmax(0,1fr)] md:overflow-hidden">
            <nav aria-label="Assumptions" className="border-line-strong px-6 py-6 max-md:border-b md:overflow-y-auto md:border-r md:px-7">
              <p className="m-0 mb-3 text-note font-medium text-ink-3">Or pick assumptions</p>
              <div className="flex flex-col border-t border-line-strong">
                {ix.axes.map((axis) => (
                  <AxisSection key={axis} axis={axis} setting={setting} pending={pending} onToggle={toggle} />
                ))}
              </div>
            </nav>

            <section className="flex min-w-0 flex-col gap-10 px-6 py-6 md:overflow-y-auto md:px-9">
              <SettingBar setting={setting} pending={pending} onToggle={toggle} onClear={() => (setSetting([]), setText(''))} />
              {effective.length ? (
                <>
                  <ResultGroup
                    title="Holds in your setting"
                    count={applies.length}
                    note="Every hypothesis of these results follows from your setting. Established results first."
                    empty="No registered result covers this whole setting yet. The ones below need one more assumption or a different choice."
                  >
                    {applies.map((m) => (
                      <ResultCard key={m.result.id} m={m} onShowOnMap={onShowOnMap} />
                    ))}
                  </ResultGroup>
                  <NearbyGroup matches={nearby} onShowOnMap={onShowOnMap} />
                </>
              ) : (
                <Empty />
              )}
            </section>
          </div>
        </div>
  );
}

/* ─────────────────────────────── Pieces ─────────────────────────────── */

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" className="shrink-0 text-ink-3" aria-hidden>
      <circle cx="7.5" cy="7.5" r="5.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M12 12l4.5 4.5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function SuggestionRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1.5 w-14 shrink-0 text-note text-ink-3">{label}</span>
      {children}
    </div>
  );
}

/** Assumption tag. ink = in your setting, pending = read from your words, free = can be added. */
function Pill({
  tone,
  mark,
  title,
  onClick,
  children,
}: {
  tone: 'ink' | 'pending' | 'free';
  mark: string;
  title?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={cn(
        'group inline-flex h-8 items-center gap-2 px-3 text-[13px] font-medium transition-colors duration-200',
        tone === 'ink' && 'bg-ink text-paper',
        tone === 'pending' && 'border border-dashed border-ink text-ink',
        tone === 'free' && 'border border-line-strong text-ink-2 hover:border-ink hover:text-ink',
      )}
    >
      {children}
      <span aria-hidden className={cn(tone === 'ink' ? 'text-paper/55 group-hover:text-paper' : 'text-ink-4 group-hover:text-ink')}>
        {mark}
      </span>
    </button>
  );
}

function SettingBar({ setting, pending, onToggle, onClear }: { setting: string[]; pending: string[]; onToggle: (id: string) => void; onClear: () => void }) {
  const ix = useIx();
  const axisIndex = (id: string) => ix.axes.indexOf(id.split('.')[0]);
  const all = [...setting.map((id) => ({ id, pending: false })), ...pending.map((id) => ({ id, pending: true }))].sort((a, b) => axisIndex(a.id) - axisIndex(b.id));
  if (!all.length) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="m-0 text-note font-medium text-ink-3">
          Your setting{pending.length ? <span className="font-normal text-ink-4"> · dashed = read from your description</span> : null}
        </h2>
        <Button variant="quiet" size="sm" onClick={onClear}>
          Clear
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {all.map(({ id, pending }) => (
          <Pill key={id} tone={pending ? 'pending' : 'ink'} mark="×" title={`${assumptionTrail(ix, id)}. Click to remove.`} onClick={() => onToggle(id)}>
            <span className={cn('capitalize', pending ? 'text-ink-3' : 'text-paper/55')}>{id.split('.')[0]}</span>
            {assumptionLabel(ix, id)}
          </Pill>
        ))}
      </div>
    </div>
  );
}

function Empty() {
  return (
    <div className="flex flex-1 flex-col justify-center gap-6 py-10">
      <ol className="m-0 grid max-w-[44em] list-none grid-cols-1 gap-6 p-0 sm:grid-cols-3">
        {[
          ['Describe', 'Write the problem as you would to a colleague: the task, the data, the model, how it is trained, the loss.'],
          ['Adjust', 'Check what was recognised. Refine it in the assumption tree on the left: pick only what you know holds.'],
          ['Read', 'Results whose hypotheses your setting satisfies come first, then nearby results with exactly what they lack.'],
        ].map(([t, d], i) => (
          <li key={t} className="flex flex-col gap-2">
            <span className="text-index text-ink-4">{String(i + 1).padStart(3, '0')}</span>
            <span className="text-body font-medium">{t}</span>
            <span className="text-note text-ink-3">{d}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ─────────────────────────────── Tree ─────────────────────────────── */

type TreeProps = { setting: string[]; pending: string[]; onToggle: (id: string) => void };

function AxisSection({ axis, ...p }: TreeProps & { axis: string }) {
  const ix = useIx();
  const root = ix.getAssumption(axis)!;
  const chosen = [...p.setting, ...p.pending].filter((s) => s.startsWith(axis + '.'));
  const [open, setOpen] = useState(chosen.length > 0);
  return (
    <section className="border-b border-line-strong">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-3 py-3 text-left hover:text-ink">
        <Caret open={open} />
        <span className="flex-1 text-body font-medium">{root.name}</span>
        {chosen.length ? <span className="bg-ink px-1.5 text-[12px] leading-5 font-medium text-paper tabular-nums">{chosen.length}</span> : null}
      </button>
      {open ? (
        <div className="pb-3">
          {root.children.map((c) => (
            <Branch key={c} id={c} {...p} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function Branch({ id, ...p }: TreeProps & { id: string }) {
  const a = useIx().getAssumption(id)!;
  const onPath = [...p.setting, ...p.pending].some((s) => isAncestorOrSelf(id, s) && s !== id);
  const [open, setOpen] = useState(a.depth < 2 || onPath);
  return (
    <div>
      <div className="flex items-center" style={{ paddingLeft: (a.depth - 1) * 16 }}>
        {a.children.length ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={`${open ? 'Collapse' : 'Expand'} ${a.name}`}
            className="flex size-6 shrink-0 items-center justify-center text-ink-3 hover:text-ink"
          >
            <Caret open={open} />
          </button>
        ) : (
          <span className="size-6 shrink-0" aria-hidden />
        )}
        <Option id={id} {...p} />
      </div>
      {open && a.children.length ? a.children.map((c) => <Branch key={c} id={c} {...p} />) : null}
    </div>
  );
}

/** One assumption: in the setting, read from the description, implied by a stronger choice, or free. */
function Option({ id, setting, pending, onToggle }: TreeProps & { id: string }) {
  const ix = useIx();
  const a = ix.getAssumption(id)!;
  const on = setting.includes(id);
  const read = pending.includes(id);
  const implied = !on && !read && [...setting, ...pending].some((s) => isAncestorOrSelf(id, s));
  const n = ix.relevance(id);
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on || read ? true : implied ? 'mixed' : false}
      onClick={() => onToggle(id)}
      title={implied ? 'Implied by your setting. Pick it to use this weaker assumption instead.' : a.summary?.replace(/\$/g, '')}
      className={cn('group flex min-w-0 flex-1 items-center gap-2.5 py-[5px] text-left', on || read ? 'text-ink' : 'text-ink-2 hover:text-ink')}
    >
      <span
        aria-hidden
        className={cn(
          'flex size-3.5 shrink-0 items-center justify-center border',
          on ? 'border-ink bg-ink' : read ? 'border-dashed border-ink' : implied ? 'border-ink' : 'border-line-ink group-hover:border-ink',
        )}
      >
        {on || read ? (
          <svg viewBox="0 0 10 10" className="size-2.5">
            <path d="M1.5 5.2 4 7.5 8.5 2.5" fill="none" stroke={on ? 'var(--color-paper)' : 'var(--color-ink)'} strokeWidth="1.6" />
          </svg>
        ) : implied ? (
          <span className="size-1.5 bg-ink" />
        ) : null}
      </span>
      <span className={cn('min-w-0 flex-1 truncate text-[14.5px]', (on || read) && 'font-medium')}>{a.name}</span>
      {n ? (
        <span className="shrink-0 text-[12px] text-ink-4 tabular-nums" title={`${n} results say something about this`}>
          {n}
        </span>
      ) : null}
    </button>
  );
}

function Caret({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 10 10" className={cn('size-2.5 shrink-0 transition-transform duration-200 ease-ot', open && 'rotate-90')} aria-hidden>
      <path d="M3 1.5 6.5 5 3 8.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

/* ─────────────────────────────── Results ─────────────────────────────── */

function ResultGroup({ title, count, note, empty, children }: { title: string; count: number; note: string; empty?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="m-0 flex items-baseline gap-3 text-[24px] leading-tight font-heavy tracking-[-0.02em]">
          {title}
          <span className="text-ink-4 tabular-nums">{count}</span>
        </h2>
        <p className="m-0 mt-1.5 max-w-[40em] text-note text-ink-3">{note}</p>
      </div>
      {count ? <ul className="m-0 list-none border-b border-line-strong p-0">{children}</ul> : empty ? <p className="m-0 bg-well p-5 text-note text-ink-2">{empty}</p> : null}
    </div>
  );
}

function NearbyGroup({ matches, onShowOnMap }: { matches: Match[]; onShowOnMap: (id: string) => void }) {
  const [all, setAll] = useState(false);
  if (!matches.length) return null;
  const shown = all ? matches : matches.slice(0, NEARBY_PREVIEW);
  return (
    <div className="flex flex-col gap-3">
      <ResultGroup title="Within reach" count={matches.length} note="These use part of your setting but need more. Each one says what is missing, closest first.">
        {shown.map((m) => (
          <ResultCard key={m.result.id} m={m} onShowOnMap={onShowOnMap} />
        ))}
      </ResultGroup>
      {matches.length > NEARBY_PREVIEW ? (
        <Button variant="quiet" size="sm" onClick={() => setAll((v) => !v)} className="self-start">
          {all ? 'Show fewer' : `Show all ${matches.length}`}
        </Button>
      ) : null}
    </div>
  );
}

function ResultCard({ m, onShowOnMap }: { m: Match; onShowOnMap: (id: string) => void }) {
  const ix = useIx();
  const r = m.result;
  return (
    <li className="grid grid-cols-[14px_minmax(0,1fr)] gap-x-3.5 border-t border-line-strong py-5">
      <StatusGlyph status={m.status} className="mt-[7px]" />
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <Link href={`/theorems/${encodeURIComponent(r.id)}`} className="text-lead font-medium hover:opacity-60">
            {r.title}
          </Link>
          <button type="button" onClick={() => onShowOnMap(r.id)} className="ot-link-line text-note text-ink-3 hover:text-ink">
            Show on the map
          </button>
        </div>
        <p className="m-0 flex flex-wrap gap-x-2 text-note text-ink-3">
          <span className="font-mono text-[12px]">{r.id}</span>
          <span>·</span>
          <span>{KIND_LABEL[r.kind as keyof typeof KIND_LABEL] ?? r.kind}</span>
          {r.pillar ? (
            <>
              <span>·</span>
              <span>
                {r.pillar} {ix.pillarName(r.pillar)}
              </span>
            </>
          ) : null}
          <span>·</span>
          <span>{STATUS_META[m.status].label}</span>
        </p>
        <p className="m-0 line-clamp-2 max-w-[48em] text-note text-ink-2">
          <RichText>{r.summary}</RichText>
        </p>
        {m.gaps.length ? (
          <ul className="m-0 mt-1 flex list-none flex-col gap-1 p-0 text-note">
            {m.gaps.map((g) => (
              <GapLine key={g.need} g={g} />
            ))}
          </ul>
        ) : null}
        {m.met.length ? (
          <p className="m-0 mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px] text-ink-3">
            <span>{m.gaps.length ? 'Already satisfied' : 'Hypotheses'}</span>
            {m.met.map(({ need, by }) => (
              <span
                key={need}
                title={need === by ? assumptionTrail(ix, need) : `Follows from your ${assumptionLabel(ix, by)}`}
                className="inline-flex h-6 items-center gap-1.5 border border-line-strong px-2 text-ink-2"
              >
                <span aria-hidden>✓</span>
                {assumptionLabel(ix, need)}
              </span>
            ))}
          </p>
        ) : !m.gaps.length ? (
          <p className="m-0 text-[12.5px] text-ink-3">No hypotheses beyond the general setting.</p>
        ) : null}
      </div>
    </li>
  );
}

function GapLine({ g }: { g: Gap }) {
  const ix = useIx();
  const need = <strong className="font-medium text-ink">{assumptionLabel(ix, g.need)}</strong>;
  const [mark, text] =
    g.kind === 'narrow'
      ? ['↓', <>Needs {need}, stronger than your {assumptionLabel(ix, g.have)}</>]
      : g.kind === 'differs'
        ? ['≠', <>Needs {need} instead of your {assumptionLabel(ix, g.have)}</>]
        : ['+', <>Needs {need}, which your setting does not specify</>];
  return (
    <li className="flex items-baseline gap-2.5 text-ink-2">
      <span className="w-3 shrink-0 text-center font-mono text-ink-3" aria-hidden>
        {mark}
      </span>
      <span>{text}</span>
    </li>
  );
}
