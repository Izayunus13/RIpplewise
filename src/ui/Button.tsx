import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from './cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'lg';

const base =
  'inline-flex items-center justify-center gap-2 rounded-md font-bold select-none cursor-pointer ' +
  'transition-[transform,box-shadow,background-color,opacity] duration-200 ease-standard active:scale-[0.97] active:duration-[120ms] ' +
  'disabled:opacity-50 disabled:pointer-events-none';

const variants: Record<Variant, string> = {
  primary: 'bg-[image:var(--rw-gradient-primary)] text-on-primary shadow-glow hover:brightness-110',
  secondary: 'bg-glass-strong border border-line text-ink hover:bg-glass hover:border-highlight',
  ghost: 'text-aqua hover:bg-glass',
  danger: 'bg-alert text-on-alert hover:brightness-110',
};
const sizes: Record<Size, string> = { md: 'min-h-11 px-4 text-[15px]', lg: 'min-h-13 px-6 text-base' };

/** Class string for links that look like buttons (Link from @/i18n/navigation). */
export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', className?: string) =>
  cn(base, variants[variant], sizes[size], className);

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean }) {
  return (
    <button type={type} className={buttonClass(variant, size, className)} aria-busy={loading || undefined} disabled={rest.disabled || loading} {...rest}>
      {loading && <Loader2 className="size-4 animate-spin" strokeWidth={2} aria-hidden />}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-2 cursor-pointer transition-colors duration-200 hover:bg-glass hover:text-ink active:scale-[0.97]',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
