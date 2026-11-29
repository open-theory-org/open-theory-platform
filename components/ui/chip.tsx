import type { ReactNode } from 'react';
import { cn } from './cn';

type Tone = 'well' | 'outline' | 'ink';

const tones: Record<Tone, string> = {
  well: 'bg-well text-ink-2',
  outline: 'border border-line-strong text-ink-2',
  ink: 'bg-ink text-paper',
};

/**
 * Small square tag for ids, pillars, axes, counts (site: .manifesto-play, scaled down).
 * Use `mono` for identifiers such as `ALG.ZP.T4.001`.
 */
export function Chip({
  children,
  tone = 'well',
  mono,
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  mono?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 whitespace-nowrap px-2 text-[13px] leading-none',
        mono ? 'font-mono text-[12px] tracking-[-0.01em]' : 'font-medium',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
