import { CircleCheck, OctagonAlert, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn';

export type Tone = 'safe' | 'caution' | 'alert';

/** ratio (0..∞) → state tone, MASTER.md §2 thresholds. */
export const toneFor = (ratio: number): Tone => (ratio >= 1 ? 'alert' : ratio >= 0.8 ? 'caution' : 'safe');

const toneText: Record<Tone, string> = { safe: 'text-safe', caution: 'text-caution', alert: 'text-alert' };
const toneBg: Record<Tone, string> = { safe: 'bg-safe-tint', caution: 'bg-caution-tint', alert: 'bg-alert-tint' };
const toneStroke: Record<Tone, string> = { safe: 'stroke-safe', caution: 'stroke-caution', alert: 'stroke-alert' };
const toneFill: Record<Tone, string> = { safe: 'bg-safe', caution: 'bg-caution', alert: 'bg-alert' };
const ToneIcon = { safe: CircleCheck, caution: TriangleAlert, alert: OctagonAlert };

/** Never color alone: icon + word + color. */
export function StateBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  const Icon = ToneIcon[tone];
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-bold', toneBg[tone], toneText[tone])}>
      <Icon className="size-3.5" strokeWidth={2.25} aria-hidden />
      {children}
    </span>
  );
}

/**
 * Ripple meter: concentric rings, the outer one fills with the share of income spent.
 * The value is always printed; the rings are decoration.
 */
export function RippleMeter({ ratio, label, valueText, size = 156 }: { ratio: number; label: string; valueText: string; size?: number }) {
  const tone = toneFor(ratio);
  const r = 66;
  const c = 2 * Math.PI * r;
  const filled = Math.min(1, Math.max(0, ratio)) * c;
  return (
    <figure className="relative m-0 shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${valueText}`}>
      <svg viewBox="0 0 150 150" className="size-full" aria-hidden>
        <circle cx="75" cy="75" r={r} fill="none" className="stroke-glass-strong" strokeWidth="8" />
        <circle
          cx="75"
          cy="75"
          r={r}
          fill="none"
          className={cn(toneStroke[tone], 'transition-[stroke-dasharray] duration-500 ease-emphasized')}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${c}`}
          transform="rotate(-90 75 75)"
        />
        <circle cx="75" cy="75" r="50" fill="none" className="stroke-aqua/30 origin-center [transform-box:fill-box] motion-safe:animate-[ripple_4s_ease-out_infinite]" strokeWidth="1.5" />
        <circle cx="75" cy="75" r="38" fill="none" className="stroke-aqua/20" strokeWidth="1.5" />
      </svg>
      <figcaption className="absolute inset-0 grid place-content-center text-center">
        <span className="tabular text-2xl font-extrabold tracking-[-0.02em]">{valueText}</span>
      </figcaption>
    </figure>
  );
}

/** Budget bar with 50 / 80 / 100 % ticks; fills from the inline-start edge (RTL safe). */
export function BudgetBar({ ratio, label }: { ratio: number; label: string }) {
  const tone = toneFor(ratio);
  return (
    <div className="relative h-2.5 overflow-hidden rounded-full bg-glass-strong" role="img" aria-label={label}>
      <i className={cn('absolute inset-y-0 start-0 rounded-full transition-[width] duration-500 ease-emphasized', toneFill[tone])} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
      {[50, 80].map((p) => (
        <s key={p} className="absolute inset-y-0 w-px bg-ink/35" style={{ insetInlineStart: `${p}%` }} />
      ))}
    </div>
  );
}

/** Goal progress ring with the percentage inside. */
export function GoalRing({ progress, label, size = 64 }: { progress: number; label: string; size?: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const p = Math.min(1, Math.max(0, progress));
  return (
    <figure className="relative m-0 shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" className="stroke-glass-strong" strokeWidth="6" />
        <circle cx="32" cy="32" r={r} fill="none" className="stroke-violet" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${p * c} ${c}`} transform="rotate(-90 32 32)" />
      </svg>
      <figcaption className="tabular absolute inset-0 grid place-content-center text-[13px] font-bold">{Math.round(p * 100)}%</figcaption>
    </figure>
  );
}
