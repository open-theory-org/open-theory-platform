import { cn } from './cn';

/**
 * Display status of a result. Combines the schema's MathStatus with Lean verification:
 * a result that is `proved` and whose formal status is `verified` displays as `verified`.
 */
export type DisplayStatus =
  | 'unexplored'
  | 'conjectured'
  | 'in-progress'
  | 'proved'
  | 'verified'
  | 'refuted'
  | 'definition';

export const STATUS_META: Record<
  DisplayStatus,
  { label: string; text: string; bg: string; border: string; stroke: string; description: string }
> = {
  unexplored: {
    label: 'Unexplored',
    text: 'text-st-unexplored',
    bg: 'bg-st-unexplored',
    border: 'border-st-unexplored',
    stroke: 'var(--color-st-unexplored)',
    description: 'A region of the problem space with no stated result yet.',
  },
  conjectured: {
    label: 'Conjectured',
    text: 'text-st-conjectured',
    bg: 'bg-st-conjectured',
    border: 'border-st-conjectured',
    stroke: 'var(--color-st-conjectured)',
    description: 'Stated precisely, believed, not proved.',
  },
  'in-progress': {
    label: 'In progress',
    text: 'text-st-progress',
    bg: 'bg-st-progress',
    border: 'border-st-progress',
    stroke: 'var(--color-st-progress)',
    description: 'A proof is being written or formalized.',
  },
  proved: {
    label: 'Proved',
    text: 'text-st-proved',
    bg: 'bg-st-proved',
    border: 'border-st-proved',
    stroke: 'var(--color-st-proved)',
    description: 'Proved on paper. Not yet checked by Lean.',
  },
  verified: {
    label: 'Verified',
    text: 'text-st-verified',
    bg: 'bg-st-verified',
    border: 'border-st-verified',
    stroke: 'var(--color-st-verified)',
    description: 'Proved and checked by the Lean kernel.',
  },
  refuted: {
    label: 'Refuted',
    text: 'text-st-refuted',
    bg: 'bg-st-refuted',
    border: 'border-st-refuted',
    stroke: 'var(--color-st-refuted)',
    description: 'Shown false, usually by a counterexample.',
  },
  definition: {
    label: 'Definition',
    text: 'text-st-definition',
    bg: 'bg-st-definition',
    border: 'border-st-definition',
    stroke: 'var(--color-st-definition)',
    description: 'A definition in the foundations layer.',
  },
};

/** Order used in legends and filters: from open to settled. */
export const STATUS_ORDER: DisplayStatus[] = [
  'unexplored',
  'conjectured',
  'in-progress',
  'proved',
  'verified',
  'refuted',
  'definition',
];

/**
 * Status glyph. Every status has its own shape as well as its own colour, so the
 * status is still readable without colour (colour-blind readers, print):
 *
 *   unexplored ◌ dashed ring    conjectured ○ ring       in-progress ◐ half
 *   proved     ● disc           verified    ◉ sealed disc
 *   refuted    ⊘ struck ring    definition  ■ square
 */
export function StatusGlyph({ status, size = 12, className }: { status: DisplayStatus; size?: number; className?: string }) {
  const c = STATUS_META[status].stroke;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      {status === 'unexplored' && (
        <circle cx="6" cy="6" r="4.75" fill="none" stroke={c} strokeWidth="1.25" strokeDasharray="1.9 1.6" />
      )}
      {status === 'conjectured' && <circle cx="6" cy="6" r="4.6" fill="none" stroke={c} strokeWidth="1.5" />}
      {status === 'in-progress' && (
        <>
          <circle cx="6" cy="6" r="4.6" fill="none" stroke={c} strokeWidth="1.5" />
          <path d="M6 1.4a4.6 4.6 0 0 1 0 9.2Z" fill={c} />
        </>
      )}
      {status === 'proved' && <circle cx="6" cy="6" r="5" fill={c} />}
      {status === 'verified' && (
        <>
          <circle cx="6" cy="6" r="5.25" fill="none" stroke={c} strokeWidth="1" />
          <circle cx="6" cy="6" r="3.25" fill={c} />
        </>
      )}
      {status === 'refuted' && (
        <>
          <circle cx="6" cy="6" r="4.6" fill="none" stroke={c} strokeWidth="1.5" />
          <path d="M2.8 9.2 9.2 2.8" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}
      {status === 'definition' && <rect x="2" y="2" width="8" height="8" rx="1" fill={c} />}
    </svg>
  );
}

/** Glyph + label. The label stays in a text ink; only the glyph carries the colour. */
export function StatusMark({
  status,
  label,
  hideLabel,
  className,
}: {
  status: DisplayStatus;
  /** Override the default label. */
  label?: string;
  hideLabel?: boolean;
  className?: string;
}) {
  const meta = STATUS_META[status];
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-note text-ink-2', className)} title={meta.description}>
      <StatusGlyph status={status} />
      {hideLabel ? <span className="sr-only">{label ?? meta.label}</span> : <span>{label ?? meta.label}</span>}
    </span>
  );
}
