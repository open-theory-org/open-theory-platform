import Link from 'next/link';
import { cn } from './cn';

/** The OpenTheory mark: a solid ink dot (site: .brand-dot). */
export function Dot({ size = 10, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('block shrink-0 rounded-full bg-ink', className)}
      style={{ width: size, height: size }}
    />
  );
}

/** Dot + wordmark, linking home (site: .brand). */
export function Brand({ href = '/', suffix }: { href?: string; suffix?: string }) {
  return (
    <Link href={href} className="flex w-fit items-center gap-3" aria-label="OpenTheory — home">
      <Dot />
      <span className="whitespace-nowrap text-body">OpenTheory</span>
      {suffix ? <span className="whitespace-nowrap text-body text-ink-3">{suffix}</span> : null}
    </Link>
  );
}
