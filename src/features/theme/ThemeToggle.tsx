'use client';
import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { Monitor, Moon, Sun } from 'lucide-react';
import { cn, IconButton } from '@/ui';
import { useHydrated } from './ThemeProvider';
import { switchTheme, type ThemeChoice } from './switchTheme';

const morph = 'transition-[translate,scale,rotate,opacity] duration-500 ease-emphasized [transform-box:view-box] origin-center';

/** Sun ↔ moon: the rays retract and a shadow disc slides over the grown core to leave a crescent. Pure CSS (dark:), so it is right before hydration. */
function SunMoon() {
  const mask = `rw-moon-${useId().replace(/[^\w-]/g, '')}`;
  return (
    <svg viewBox="0 0 24 24" className="size-[22px]" aria-hidden>
      <mask id={mask}>
        <rect width="24" height="24" fill="white" />
        <circle cx="17" cy="7" r="6" fill="black" className={cn(morph, 'translate-x-[9px] -translate-y-[9px] dark:translate-x-0 dark:translate-y-0')} />
      </mask>
      {/* mask on the group, not the circle, so the cut-out doesn't scale with the core */}
      <g mask={`url(#${mask})`}>
        <circle cx="12" cy="12" r="5" fill="currentColor" className={cn(morph, 'dark:scale-[1.75]')} />
      </g>
      <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" className={cn(morph, 'dark:scale-50 dark:-rotate-45 dark:opacity-0')}>
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <line key={deg} x1="12" y1="2.5" x2="12" y2="4.5" transform={`rotate(${deg} 12 12)`} />
        ))}
      </g>
    </svg>
  );
}

const OPTIONS = [
  { value: 'light', Icon: Sun },
  { value: 'dark', Icon: Moon },
  { value: 'system', Icon: Monitor },
] as const;

// Contract for §18.10 (owned by the theme workstream): keep this signature.
// variant 'icon' = sun↔moon morph button (nav/footer/mobile menu); 'segmented' = Light / Dark / System (Settings).
export function ThemeToggle({ variant = 'icon', className }: { variant?: 'icon' | 'segmented'; className?: string }) {
  const t = useTranslations('Theme');
  const { theme, resolvedTheme, setTheme } = useTheme();
  const hydrated = useHydrated(); // theme is unknown on the server; don't claim a state before hydration
  const group = useId(); // Settings and the shell's sheet can both be mounted: separate radio groups

  if (variant === 'icon') {
    return (
      <IconButton
        label={t('toggle')}
        aria-pressed={hydrated ? resolvedTheme === 'dark' : undefined}
        onClick={(e) => switchTheme(resolvedTheme === 'dark' ? 'light' : 'dark', setTheme, e.currentTarget)}
        className={className}
      >
        <SunMoon />
      </IconButton>
    );
  }

  return (
    <fieldset className={cn('min-w-0', className)}>
      <legend className="sr-only">{t('title')}</legend>
      <div className="grid grid-cols-3 gap-1 rounded-md border border-line bg-glass p-1">
        {OPTIONS.map(({ value, Icon }) => (
          <label
            key={value}
            className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-sm px-2 text-[15px] font-semibold text-ink-2 transition-colors duration-200 hover:text-ink has-checked:bg-aqua/12 has-checked:text-ink has-checked:shadow-e1 has-checked:ring-1 has-checked:ring-aqua/45 has-checked:[&_svg]:text-aqua has-focus-visible:outline-2 has-focus-visible:outline-focus"
          >
            <input
              type="radio"
              name={group}
              value={value}
              checked={hydrated && theme === value}
              onChange={(e) => switchTheme(value as ThemeChoice, setTheme, e.currentTarget.parentElement)}
              className="sr-only"
            />
            <Icon className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
            <span className="truncate">{t(value)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
