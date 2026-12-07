import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { cn } from './cn';

const control =
  'w-full min-h-11 rounded-sm border border-line bg-abyss/60 px-3 text-base text-ink placeholder:text-muted ' +
  'transition-colors duration-200 hover:border-highlight focus-visible:border-aqua aria-[invalid=true]:border-alert';

function Shell({ id, label, hint, error, children }: { id: string; label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink-2">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-err`} className="text-sm text-alert" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type Common = { label: ReactNode; hint?: ReactNode; error?: ReactNode };

export function TextField({ label, hint, error, className, id, ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Shell id={fid} label={label} hint={hint} error={error}>
      <input
        id={fid}
        className={cn(control, className)}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined}
        {...rest}
      />
    </Shell>
  );
}

export function SelectField({ label, hint, error, className, id, children, ...rest }: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Shell id={fid} label={label} hint={hint} error={error}>
      <select
        id={fid}
        className={cn(control, 'cursor-pointer', className)}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined}
        {...rest}
      >
        {children}
      </select>
    </Shell>
  );
}

/** Accessible switch: a checkbox with role="switch" so screen readers announce on/off. */
export function Toggle({ label, hint, checked, onChange, id }: { label: ReactNode; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; id?: string }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <label htmlFor={fid} className="grid cursor-pointer gap-0.5">
        <span className="text-[15px] font-semibold text-ink">{label}</span>
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </label>
      <input
        id={fid}
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full border border-line bg-glass-strong transition-colors duration-200
          before:absolute before:top-0.5 before:start-0.5 before:size-[22px] before:rounded-full before:bg-ink-2 before:transition-transform before:duration-200 before:ease-emphasized
          checked:border-aqua checked:bg-teal-deep checked:before:translate-x-5 checked:before:bg-aqua rtl:checked:before:-translate-x-5"
      />
    </div>
  );
}
