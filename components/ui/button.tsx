import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from './cn';

type Variant = 'primary' | 'well' | 'quiet' | 'outline';
type Size = 'sm' | 'md' | 'lg';

const base =
  'inline-flex shrink-0 items-center gap-2 whitespace-nowrap font-medium transition-[color,opacity,border-color] duration-200 ease-ot disabled:pointer-events-none disabled:opacity-40 cursor-pointer';

const variants: Record<Variant, string> = {
  // site: .btn-start — ink block, paper text
  primary: 'bg-ink text-paper hover:opacity-88',
  // site: .nav-platform / .manifesto-play — grey well, quiet text
  well: 'bg-well text-ink-3 hover:text-ink',
  // site: .btn-community — text only
  quiet: 'text-[#8d8d8d] hover:text-ink',
  // login page: outline action
  outline: 'border border-line-strong text-ink hover:border-ink',
};

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-note',
  md: 'h-9 px-3.5 text-body',
  // site: .btn-start — 52px tall, 196px min, label and arrow pushed apart
  lg: 'h-[52px] min-w-[196px] justify-between gap-10 px-5 text-body',
};

interface CommonProps {
  variant?: Variant;
  size?: Size;
  /** Append the site's → arrow. */
  arrow?: boolean;
  className?: string;
  children: ReactNode;
}

type ButtonProps = CommonProps & Omit<ComponentProps<'button'>, keyof CommonProps>;
type LinkProps = CommonProps & { href: string; external?: boolean };

export function buttonClass({
  variant = 'primary',
  size = 'md',
  className,
}: { variant?: Variant; size?: Size; className?: string } = {}) {
  // quiet buttons have no box, so no horizontal padding
  return cn(base, variants[variant], sizes[size], variant === 'quiet' && 'px-0', className);
}

function Content({ children, arrow }: { children: ReactNode; arrow?: boolean }) {
  return (
    <>
      {children}
      {arrow ? <span aria-hidden="true">→</span> : null}
    </>
  );
}

/** Square button. No radius anywhere, as on open-theory.org. */
export function Button({ variant, size, arrow, className, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={buttonClass({ variant, size, className })} {...rest}>
      <Content arrow={arrow}>{children}</Content>
    </button>
  );
}

/** Same styles, rendered as a link. External links open in a new tab. */
export function ButtonLink({ href, external, variant, size, arrow, className, children }: LinkProps) {
  const cls = buttonClass({ variant, size, className });
  if (external) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={cls}>
        <Content arrow={arrow}>{children}</Content>
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      <Content arrow={arrow}>{children}</Content>
    </Link>
  );
}
