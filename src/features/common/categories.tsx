'use client';
import {
  Bus,
  CircleEllipsis,
  Clapperboard,
  Coffee,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  PawPrint,
  Plane,
  Receipt,
  ShoppingBag,
  Smartphone,
  Sparkles,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { useTranslations } from 'next-intl';
import type { Category } from '@/lib/firebase/schema';
import { cn } from '@/ui';

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  food: UtensilsCrossed,
  transport: Bus,
  shopping: ShoppingBag,
  bills: Receipt,
  entertainment: Clapperboard,
  health: HeartPulse,
  education: GraduationCap,
  personal: Sparkles,
  social: Gift,
  other: CircleEllipsis,
  coffee: Coffee,
  home: House,
  travel: Plane,
  phone: Smartphone,
  games: Gamepad2,
  pets: PawPrint,
};
export const CUSTOM_ICON_KEYS = Object.keys(CATEGORY_ICONS);

/** Built-in categories are i18n keys; custom ones are the user's own text. */
export function useCategoryLabel() {
  const t = useTranslations('Categories');
  return (c: Pick<Category, 'key' | 'name'> | undefined) => (c?.key ? t(c.key) : (c?.name ?? t('unknown')));
}

export function CategoryIcon({ category, className }: { category?: Pick<Category, 'icon' | 'color'>; className?: string }) {
  const Icon = CATEGORY_ICONS[category?.icon ?? 'other'] ?? CircleEllipsis;
  return (
    <span
      aria-hidden
      // stored category colors are pastels tuned for the dark theme; in light, mix them with ink so icons keep ≥ 3:1
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-md bg-[color-mix(in_srgb,var(--cat)_18%,transparent)] text-(--cat) not-dark:text-[color-mix(in_srgb,var(--cat)_50%,var(--rw-color-text-primary))]',
        className,
      )}
      style={{ '--cat': category?.color ?? 'var(--rw-color-primary-base)' } as CSSProperties}
    >
      <Icon className="size-5" strokeWidth={1.75} />
    </span>
  );
}

/** Radio-group grid of categories (recents first is the caller's ordering). */
export function CategoryGrid({
  categories,
  value,
  onChange,
  legend,
}: {
  categories: Category[];
  value: string | undefined;
  onChange: (id: string) => void;
  legend: string;
}) {
  const label = useCategoryLabel();
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-ink-2">{legend}</legend>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
        {categories.map((c) => (
          <label
            key={c.id}
            className="grid min-h-[76px] cursor-pointer justify-items-center gap-1 rounded-md border border-transparent p-1.5 text-center text-xs font-semibold text-ink-2 transition-colors duration-200 hover:bg-glass has-checked:border-aqua/60 has-checked:bg-aqua/12 has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-focus"
          >
            <input type="radio" name="category" value={c.id} checked={value === c.id} onChange={() => onChange(c.id)} className="sr-only" />
            <CategoryIcon category={c} />
            <span className="line-clamp-2 leading-tight">{label(c)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
