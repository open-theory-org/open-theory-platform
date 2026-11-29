import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import {
  Button,
  Chip,
  CodeBlock,
  Columns,
  Dot,
  Figure,
  IndexLabel,
  LineList,
  MetricStrip,
  NumberedList,
  Rule,
  SectionHeading,
  Statement,
  StatusGlyph,
  StatusMark,
  STATUS_META,
  STATUS_ORDER,
  type DisplayStatus,
} from '@/components/ui';
import { TabsDemo } from './tabs-demo';

export const metadata: Metadata = {
  title: 'Design system — OpenTheory',
  description: 'Tokens, type and components of the OpenTheory platform, taken from open-theory.org.',
};

/* ---------- Data for the page ---------- */

const SURFACES = [
  { name: 'Paper', token: 'paper', value: '#f2f2f2', use: 'Page background' },
  { name: 'Well', token: 'well', value: '#e4e4e4', use: 'Figures, chips, code, quiet buttons' },
  { name: 'Well soft', token: 'well-soft', value: '#ececec', use: 'Lemma nodes' },
  { name: 'Well deep', token: 'well-deep', value: '#d8d8d8', use: 'Theorem nodes' },
];

const INKS = [
  { name: 'Ink', token: 'ink', value: '#010101', use: 'Text, primary actions, the dot' },
  { name: 'Ink 2', token: 'ink-2', value: '#6b6b6b', use: 'Secondary text' },
  { name: 'Ink 3', token: 'ink-3', value: '#8a8a8a', use: 'Nav, notes, inactive tabs' },
  { name: 'Ink 4', token: 'ink-4', value: '#b0b0b0', use: 'Index numerals' },
  { name: 'Ink 5', token: 'ink-5', value: '#b5b5b5', use: 'Grey half of a headline' },
];

const LINES = [
  { name: 'Line', token: 'line', value: 'ink / 14%', use: 'Column dividers' },
  { name: 'Line strong', token: 'line-strong', value: 'ink / 20%', use: 'Rules, list rows' },
  { name: 'Line edge', token: 'line-edge', value: 'ink / 38%', use: 'Diagram edges' },
  { name: 'Line ink', token: 'line-ink', value: 'ink / 55%', use: 'Diagram node outlines' },
];

const STATUS_HEX: Record<DisplayStatus, string> = {
  unexplored: '#8a8a8a',
  conjectured: '#b8322a',
  'in-progress': '#1f6fd1',
  proved: '#a87a10',
  verified: '#11825a',
  refuted: '#010101',
  definition: '#8a8a8a',
};

const STATUS_TOKEN: Record<DisplayStatus, string> = {
  unexplored: 'st-unexplored',
  conjectured: 'st-conjectured',
  'in-progress': 'st-progress',
  proved: 'st-proved',
  verified: 'st-verified',
  refuted: 'st-refuted',
  definition: 'st-definition',
};

const TYPE_SCALE: { token: string; spec: string; sample: ReactNode; className: string }[] = [
  { token: 'text-display', spec: '72 / 1.02 · 450 · −0.03em', sample: <><strong className="font-heavy">OpenTheory.</strong> Open foundations.</>, className: 'text-[clamp(44px,6vw,72px)] leading-[1.02] tracking-[-0.03em]' },
  { token: 'text-headline', spec: '32–44 / 1.05 · 680 · −0.04em', sample: 'Areas of focus', className: 'text-headline font-heavy' },
  { token: 'text-essay', spec: '30 / 36 · 450', sample: 'Proofs checked before they are trusted.', className: 'text-essay' },
  { token: 'text-title', spec: '22 / 1.2 · 680 · −0.03em', sample: 'Generalization under µP', className: 'text-title font-heavy' },
  { token: 'text-lead', spec: '18 / 1.4 · 450', sample: 'Collaborative between people and AI, and distributed across the work.', className: 'text-lead' },
  { token: 'text-body', spec: '16 / 22.4 · 450', sample: 'The theorem graph shows every result and what it depends on.', className: 'text-body' },
  { token: 'text-note', spec: '14 / 1.45 · 450 · ink-3', sample: 'Allow the full flourishing of values and human diversity.', className: 'text-note text-ink-3' },
  { token: 'text-index', spec: '12 · 0.12em · ink-4', sample: '001', className: 'text-index text-ink-4' },
  { token: 'font-mono', spec: 'Geist Mono 13 · code and ids only', sample: 'ALG.ZP.T4.001  theorem gen_bound', className: 'font-mono text-[13px]' },
];

/* ---------- Small page-local pieces ---------- */

function Section({ n, title, note, children }: { n: number; title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="ot-pad py-20 md:py-24" aria-labelledby={`ds-${n}`}>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
        <div>
          <IndexLabel n={n} className="mb-4" />
          <h2 id={`ds-${n}`} className="m-0 text-headline font-heavy">
            {title}
          </h2>
          {note ? <p className="mt-3.5 mb-0 max-w-[24em] text-note text-ink-3">{note}</p> : null}
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

function Sub({ children }: { children: ReactNode }) {
  return <h3 className="mt-0 mb-5 text-body text-ink-3">{children}</h3>;
}

function Swatch({ name, token, value, use, fill }: { name: string; token: string; value: string; use: string; fill: string }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="aspect-[4/3] border border-line" style={{ background: fill }} />
      <div>
        <p className="m-0 text-body">{name}</p>
        <p className="m-0 font-mono text-[12px] text-ink-2">
          {token} · {value}
        </p>
        <p className="m-0 mt-1 text-note text-ink-3">{use}</p>
      </div>
    </div>
  );
}

/** Miniature of the homepage proof DAG, drawn with the shared .ot-dag-* classes. */
function MiniDag() {
  type N = { id: string; x: number; y: number; w: number; label: string; kind: 'def' | 'lemma' | 'thm'; status: DisplayStatus };
  const nodes: N[] = [
    { id: 'a', x: 40, y: 24, w: 76, label: 'Def. 1.1', kind: 'def', status: 'definition' },
    { id: 'b', x: 190, y: 24, w: 76, label: 'Def. 1.2', kind: 'def', status: 'definition' },
    { id: 'c', x: 340, y: 24, w: 76, label: 'Def. 1.3', kind: 'def', status: 'definition' },
    { id: 'd', x: 70, y: 96, w: 86, label: 'Lemma 1.4', kind: 'lemma', status: 'verified' },
    { id: 'e', x: 220, y: 96, w: 86, label: 'Lemma 1.5', kind: 'lemma', status: 'proved' },
    { id: 'f', x: 340, y: 96, w: 86, label: 'Lemma 1.6', kind: 'lemma', status: 'in-progress' },
    { id: 'g', x: 110, y: 172, w: 150, label: 'Thm. 2.2 / Generalization', kind: 'thm', status: 'conjectured' },
    { id: 'h', x: 290, y: 172, w: 120, label: 'Thm. 2.3 / Limits', kind: 'thm', status: 'unexplored' },
  ];
  const edges: [string, string][] = [['a', 'd'], ['a', 'e'], ['b', 'e'], ['c', 'f'], ['d', 'g'], ['e', 'g'], ['e', 'h'], ['f', 'h']];
  const by = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const H = 26;
  const fill = { def: 'var(--color-paper)', lemma: 'var(--color-well-soft)', thm: 'var(--color-well-deep)' };

  return (
    <svg viewBox="0 0 460 230" className="mx-auto block h-auto w-full max-w-[760px]" role="img" aria-label="Example proof dependency graph with status marks">
      <defs>
        <marker id="ds-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0 0L7 3.5L0 7Z" className="ot-dag-arrow" />
        </marker>
      </defs>
      {edges.map(([f, t]) => {
        const a = by[f];
        const b = by[t];
        const x1 = a.x + a.w / 2;
        const y1 = a.y + H;
        const x2 = b.x + b.w / 2;
        const y2 = b.y;
        const m = (y1 + y2) / 2;
        const bend = (x2 - x1) * 0.18;
        return <path key={f + t} className="ot-dag-edge" d={`M${x1} ${y1}C${x1 + bend} ${m},${x2 - bend} ${m},${x2} ${y2}`} markerEnd="url(#ds-arrow)" />;
      })}
      {nodes.map((n) => {
        const r = n.kind === 'def' ? 3 : H / 2;
        return (
          <g key={n.id}>
            <rect x={n.x} y={n.y} width={n.w} height={H} rx={r} className="ot-dag-node" style={{ fill: fill[n.kind] }} />
            <g transform={`translate(${n.x + 9} ${n.y + H / 2 - 5})`}>
              <StatusGlyph status={n.status} size={10} />
            </g>
            <text x={n.x + n.w / 2 + 6} y={n.y + H / 2 + 0.5} className="ot-dag-label" fontSize="8.5">
              {n.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ---------- Page ---------- */

export default function DesignSystemPage() {
  return (
    <article className="pb-16">
      {/* Intro */}
      <header className="ot-pad pt-24 pb-16 md:pt-32">
        <div className="flex items-center gap-3 text-body text-ink-3">
          <Dot />
          <span>Design system</span>
        </div>
        <h1 className="mt-10 mb-0 max-w-[13em] text-[clamp(44px,6vw,72px)] leading-[1.02] tracking-[-0.03em]">
          <strong className="font-heavy">Paper, ink and a dot.</strong> The visual language of open-theory.org, built for
          working on the platform.
        </h1>
        <p className="mt-8 mb-0 max-w-[36em] text-lead text-ink-2">
          Every value here is taken from the live website. The only additions are what the platform needs and the
          website does not: status colours for results, code, and controls for dense views.
        </p>
      </header>

      <div className="ot-pad">
        <Columns cols={3}>
          {[
            { n: 1, t: 'Paper and ink', b: 'A warm grey page, near-black ink and hairlines. Grey wells hold anything secondary. No shadows, no gradients.', d: ['M18 70C48 30 80 96 118 54C142 28 160 44 168 36'] },
            { n: 2, t: 'Square by default', b: 'Buttons, chips, inputs and panels have square corners. The one rounded surface is the 28px figure panel that holds diagrams.', d: ['M30 96V28h120v68Z'] },
            { n: 3, t: 'Colour means status', b: 'Colour appears only to show the status of a result, and always with a distinct shape and a label, never colour alone.', d: ['M40 62a22 22 0 1 0 44 0a22 22 0 1 0-44 0', 'M100 62a22 22 0 1 0 44 0'] },
          ].map((p) => (
            <div key={p.n} className="flex flex-col">
              <IndexLabel n={p.n} className="mb-7 self-center" />
              <svg viewBox="0 0 180 130" className="ot-draw mx-auto mt-3 mb-12 h-[108px] w-[148px]" aria-hidden="true">
                {p.d.map((d) => (
                  <path key={d} d={d} />
                ))}
              </svg>
              <h3 className="m-0 mb-2.5 text-title font-heavy">{p.t}</h3>
              <p className="m-0 max-w-[18em] text-note text-ink-3">{p.b}</p>
            </div>
          ))}
        </Columns>
      </div>

      <Section n={1} title="Colour" note="Utilities follow the token name: bg-paper, text-ink-3, border-line-strong. CSS variables are --color-{token}.">
        <Sub>Surfaces</Sub>
        <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
          {SURFACES.map((s) => (
            <Swatch key={s.token} {...s} fill={s.value} />
          ))}
        </div>
        <Rule className="my-12" />
        <Sub>Ink</Sub>
        <div className="grid grid-cols-2 gap-5 md:grid-cols-5">
          {INKS.map((s) => (
            <Swatch key={s.token} {...s} fill={s.value} />
          ))}
        </div>
        <Rule className="my-12" />
        <Sub>Lines</Sub>
        <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
          {LINES.map((l) => (
            <div key={l.token} className="flex flex-col gap-3">
              <div className="flex aspect-[4/3] items-center bg-paper px-4">
                <div className="h-px w-full" style={{ background: `var(--color-${l.token})` }} />
              </div>
              <div>
                <p className="m-0 text-body">{l.name}</p>
                <p className="m-0 font-mono text-[12px] text-ink-2">
                  {l.token} · {l.value}
                </p>
                <p className="m-0 mt-1 text-note text-ink-3">{l.use}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Rule className="mx-[var(--ot-pad)]" />

      <Section n={2} title="Type" note="Satoshi throughout: 450 for reading, 680 for headings, with tight tracking at large sizes. Geist Mono is for Lean code and identifiers only.">
        <div className="border-t border-line-strong">
          {TYPE_SCALE.map((t) => (
            <div key={t.token} className="grid gap-3 border-b border-line-strong py-6 md:grid-cols-[180px_minmax(0,1fr)] md:gap-8">
              <div>
                <p className="m-0 font-mono text-[12px]">{t.token}</p>
                <p className="m-0 mt-1 text-note text-ink-3">{t.spec}</p>
              </div>
              <p className={`m-0 min-w-0 ${t.className}`}>{t.sample}</p>
            </div>
          ))}
        </div>
        <div className="mt-14">
          <Statement muted="Open proofs and conjectures, validated in incremental steps.">OpenTheory is the open platform for deep learning theory.</Statement>
          <p className="mt-3 mb-0 text-note text-ink-3">Statement: a heavy sentence with its continuation in ink-5.</p>
        </div>
      </Section>

      <Rule className="mx-[var(--ot-pad)]" />

      <Section
        n={3}
        title="Status"
        note="The status of a result is shown by a glyph, a colour and a label. The shapes alone are enough to tell statuses apart, so the scale still works for colour-blind readers and in print."
      >
        <div className="border-t border-line-strong">
          {STATUS_ORDER.map((s) => (
            <div key={s} className="grid grid-cols-[28px_minmax(0,1fr)] items-start gap-4 border-b border-line-strong py-5 md:grid-cols-[28px_200px_minmax(0,1fr)_160px]">
              <StatusGlyph status={s} size={16} className="mt-0.5" />
              <p className="m-0 text-body">{STATUS_META[s].label}</p>
              <p className="col-start-2 m-0 text-note text-ink-3 md:col-start-auto">{STATUS_META[s].description}</p>
              <p className="col-start-2 m-0 font-mono text-[12px] text-ink-2 md:col-start-auto md:text-right">
                {STATUS_TOKEN[s]} · {STATUS_HEX[s]}
              </p>
            </div>
          ))}
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <div className="bg-well p-6">
            <p className="m-0 mb-4 text-note text-ink-3">In context</p>
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              {STATUS_ORDER.map((s) => (
                <StatusMark key={s} status={s} />
              ))}
            </div>
          </div>
          <div className="bg-well p-6 grayscale">
            <p className="m-0 mb-4 text-note text-ink-3">Without colour</p>
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              {STATUS_ORDER.map((s) => (
                <StatusMark key={s} status={s} />
              ))}
            </div>
          </div>
        </div>
      </Section>

      <Rule className="mx-[var(--ot-pad)]" />

      <Section n={4} title="Figures" note="Graphs, treemaps and matrices sit on a well with 28px corners. Definitions are square, lemmas and theorems are pills, and the fill darkens as results build up.">
        <Figure caption="Edges at 38% ink with small arrowheads; node outlines at 55% ink. Classes: ot-dag-edge, ot-dag-node, ot-dag-arrow, ot-dag-label." className="flex aspect-[4/3] items-center justify-center p-6 md:aspect-[16/9] md:p-10">
          <MiniDag />
        </Figure>
      </Section>

      <Rule className="mx-[var(--ot-pad)]" />

      <Section n={5} title="Components" note="Import from '@/components/ui'. Every control is square; hover darkens grey text to ink.">
        <Sub>Buttons</Sub>
        <div className="flex flex-wrap items-center gap-7">
          <Button size="lg" arrow>
            Get started
          </Button>
          <Button variant="quiet">Join the community</Button>
          <Button variant="well">Log in</Button>
          <Button variant="outline">Open in Lean</Button>
          <Button size="sm">Verify</Button>
          <Button size="sm" variant="outline">
            Copy
          </Button>
        </div>
        <p className="mt-4 mb-0 font-mono text-[12px] text-ink-2">variant: primary · quiet · well · outline — size: lg · md · sm</p>

        <Rule className="my-12" />
        <Sub>Chips</Sub>
        <div className="flex flex-wrap items-center gap-2">
          <Chip>T4 Statistics</Chip>
          <Chip tone="outline">Architecture</Chip>
          <Chip mono>ALG.ZP.T4.001</Chip>
          <Chip tone="ink">Stage 1 · active</Chip>
          <Chip>
            <StatusGlyph status="verified" size={10} />
            Verified
          </Chip>
        </div>

        <Rule className="my-12" />
        <Sub>Tabs</Sub>
        <TabsDemo />

        <Rule className="my-12" />
        <Sub>Metric strip</Sub>
        <MetricStrip
          metrics={[
            { value: 42, label: 'Results', note: 'Across six pillars' },
            { value: 11, label: 'Verified in Lean' },
            { value: 9, label: 'Open problems' },
            { value: '0', label: 'Custom axioms' },
          ]}
        />

        <Rule className="my-12" />
        <div className="grid gap-12 md:grid-cols-2">
          <div>
            <Sub>Line list</Sub>
            <LineList
              items={[
                { label: 'GitHub', note: 'Code repository', href: '#' },
                { label: 'Discord', note: 'Central server for discussion', href: '#' },
                { label: 'Zulip', note: 'Lean formalization chat', href: '#' },
              ]}
            />
          </div>
          <div>
            <Sub>Numbered list</Sub>
            <NumberedList
              items={[
                'Mathematical proofs, formalized in Lean 4 and checked before they are trusted.',
                'Collaborative between people and AI, and distributed across the work.',
                'Deep learning theory in its range: architectures, data and the claims that join them.',
              ]}
            />
          </div>
        </div>

        <Rule className="my-12" />
        <Sub>Code</Sub>
        <CodeBlock title="OpenTheory/Statistics/Generalization.lean" meta="Lean 4">
          {`theorem gen_bound {n : ℕ} (hn : 0 < n) (δ : ℝ) (hδ : 0 < δ) :
    ℙ[excessRisk f ≤ Φ n δ] ≥ 1 - δ := by
  sorry`}
        </CodeBlock>

        <Rule className="my-12" />
        <Sub>Section heading</Sub>
        <SectionHeading title="Join the community" note="OpenTheory is an open collaborative enterprise." />
      </Section>

      <Rule className="mx-[var(--ot-pad)]" />

      <Section n={6} title="Space and motion" note="40px page gutters (24px on mobile) on a 12-column grid with 20px gaps. Sections breathe: 72–120px between them.">
        <LineList
          items={[
            { label: 'Page gutter', note: '--ot-pad · 40px, 24px below 768px' },
            { label: 'Column gap', note: '--ot-gap · 20px' },
            { label: 'Grid', note: '.ot-grid · 12 columns' },
            { label: 'Header', note: '84px, paper at 72% with 16px blur' },
            { label: 'Easing', note: 'ease-ot · cubic-bezier(.215, .61, .355, 1)' },
            { label: 'Link underline', note: '.ot-link-line · draws in over 600ms' },
            { label: 'Hover', note: 'grey → ink, or opacity .88 on ink blocks' },
          ]}
        />
        <p className="mt-6 mb-0 text-note text-ink-3">
          Hover <span className="ot-link-line text-ink">this link</span> to see the underline.
        </p>
      </Section>
    </article>
  );
}
