'use client';
import { useMemo, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Bike, Car, Gift, GraduationCap, House, Laptop, PiggyBank, Plane, Shield, Smartphone, type LucideIcon } from 'lucide-react';
import { planSavingsGoal } from '@/engine';
import { upsertGoal, useEngineInput, useNow, type Goal } from '@/lib/data';
import { Button, cn, SelectField, StateBadge, TextField, useToast } from '@/ui';
import { AmountField, fromLocalInput, toLocalInput, useAmount } from '@/features/common';
import { feasibilityTone } from './feasibility';

export const GOAL_ICONS: Record<string, LucideIcon> = {
  piggy: PiggyBank,
  plane: Plane,
  house: House,
  laptop: Laptop,
  phone: Smartphone,
  car: Car,
  bike: Bike,
  study: GraduationCap,
  gift: Gift,
  safety: Shield,
};

/** Create or edit a goal; shows the engine's plan (per day/week/month + feasibility) before saving. */
export function GoalForm({ initial, onDone }: { initial?: Goal; onDone: (id: string) => void }) {
  const t = useTranslations('Goals');
  const toast = useToast();
  const input = useEngineInput().data;
  const now = useNow();
  const target = useAmount(initial?.target);
  const starting = useAmount();
  const fmt = target.fmt;
  const [name, setName] = useState(initial?.name ?? '');
  const [icon, setIcon] = useState(initial?.icon ?? 'piggy');
  const [deadline, setDeadline] = useState(initial?.deadline ? toLocalInput(initial.deadline, true) : '');
  const [priority, setPriority] = useState(initial?.priority ?? 3);
  const [errors, setErrors] = useState<{ name?: string; target?: string; deadline?: string }>({});

  const deadlineMs = fromLocalInput(deadline);
  const saved = initial?.saved ?? starting.minor ?? 0;
  const plan = useMemo(() => {
    if (!input || !target.minor) return null;
    try {
      return planSavingsGoal({ target: target.minor, saved, deadline: deadlineMs }, input, now);
    } catch {
      return null;
    }
  }, [input, target.minor, saved, deadlineMs, now]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const next = {
      name: name.trim() ? undefined : t('errors.name'),
      target: target.minor && target.minor > 0 ? undefined : t('errors.target'),
      deadline: deadlineMs !== undefined && deadlineMs <= Date.now() ? t('errors.deadline') : undefined,
    };
    setErrors(next);
    if (next.name || next.target || next.deadline) return;
    try {
      const { id, done } = upsertGoal({
        id: initial?.id,
        name,
        icon,
        target: target.minor!,
        startingAmount: initial ? undefined : (starting.minor ?? 0),
        deadline: deadlineMs,
        priority,
        autoAmount: initial?.auto?.amount,
      });
      done.catch(() => toast({ message: t('saveFailed'), tone: 'alert' }));
      toast({ message: initial ? t('updated') : t('created') });
      onDone(id);
    } catch {
      setErrors({ target: t('saveFailed') });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <TextField label={t('name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} error={errors.name} autoFocus />
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink-2">{t('icon')}</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(GOAL_ICONS).map(([k, Icon]) => (
            <label
              key={k}
              className={cn(
                'grid size-11 cursor-pointer place-items-center rounded-md border border-line text-ink-2 hover:bg-glass',
                'has-checked:border-violet has-checked:bg-violet/15 has-checked:text-violet has-focus-visible:outline-2 has-focus-visible:outline-focus',
              )}
            >
              <input type="radio" name="goal-icon" value={k} checked={icon === k} onChange={() => setIcon(k)} className="sr-only" aria-label={t(`icons.${k}`)} />
              <Icon className="size-5" strokeWidth={1.75} aria-hidden />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <AmountField label={t('target')} amount={target} error={errors.target} />
        {!initial && <AmountField label={t('starting')} amount={starting} hint={t('startingHint')} />}
        <TextField label={t('deadline')} type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} hint={t('deadlineHint')} error={errors.deadline} />
        <SelectField label={t('priority')} value={priority} onChange={(e) => setPriority(Number(e.target.value))}>
          {[1, 2, 3, 4, 5].map((p) => (
            <option key={p} value={p}>
              {t(`priorities.${p}`)}
            </option>
          ))}
        </SelectField>
      </div>

      {plan && (
        <div className="grid gap-2 rounded-md bg-glass px-4 py-3" aria-live="polite">
          <StateBadge tone={feasibilityTone(plan.feasibility)}>{t(`feasibility.${plan.feasibility}`)}</StateBadge>
          {plan.feasibility !== 'done' && (
            <p className="tabular text-[15px] text-ink-2">
              {t('planLine', { day: fmt.money(plan.perDay), week: fmt.money(plan.perWeek), month: fmt.money(plan.perMonth) })}
            </p>
          )}
        </div>
      )}

      <Button type="submit" size="lg" className="w-full">
        {initial ? t('save') : t('create')}
      </Button>
    </form>
  );
}
