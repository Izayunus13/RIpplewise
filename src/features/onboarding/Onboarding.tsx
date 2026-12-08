'use client';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowLeft, BellRing } from 'lucide-react';
import {
  completeOnboarding,
  enablePush,
  ONBOARDING_STEPS,
  saveProfile,
  seedDefaultCategories,
  setBudget,
  upsertGoal,
  useAuthUser,
  useCategories,
  useProfile,
  type PartialProfile,
} from '@/lib/data';
import { useRouter } from '@/i18n/navigation';
import { localeMeta, type Locale } from '@/i18n/locales';
import { PlipView } from '@/three';
import { Button, Card, ErrorState, LoadingBlock, SelectField, SpeechBubble, TextField, useToast } from '@/ui';
import {
  AmountField,
  amountChange,
  browserTimeZone,
  CategoryIcon,
  CurrencySelect,
  fromLocalInput,
  LanguagePicker,
  TimezoneSelect,
  useAmount,
  useCategoryLabel,
} from '@/features/common';

type Step = (typeof ONBOARDING_STEPS)[number];
const STEPS = ONBOARDING_STEPS.filter((s) => s !== 'done');
const DEFAULT_NOTIFY = { dailyTime: '20:00', quietStart: '22:00', quietEnd: '07:00' };

/**
 * Six-step setup. The current step lives in profile.onboarding.step and every step saves before moving on,
 * so a reload (or another device) resumes exactly where the user left off.
 */
export function Onboarding() {
  const tc = useTranslations('Common');
  const profile = useProfile();
  if (profile.loading) return <LoadingBlock label={tc('loading')} />;
  if (profile.error) return <ErrorState title={tc('loadError')} body={profile.error.message} />;
  return <Wizard profile={profile.data ?? {}} />;
}

function Wizard({ profile }: { profile: PartialProfile }) {
  const t = useTranslations('Onboarding');
  const toast = useToast();
  const router = useRouter();
  const step: Step = profile.onboarding?.step ?? 'language';
  const index = Math.max(0, STEPS.indexOf(step as (typeof STEPS)[number]));
  const heading = useRef<HTMLHeadingElement>(null);

  // Move focus to the new step's heading so keyboard and screen-reader users land on it.
  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  const go = (next: Step, patch: Omit<PartialProfile, 'onboarding'> = {}) =>
    saveProfile({ ...patch, onboarding: { step: next, done: false } }).catch(() => toast({ message: t('saveFailed'), tone: 'alert' }));
  const back = index > 0 ? () => go(STEPS[index - 1]) : undefined;

  async function finish() {
    try {
      await completeOnboarding();
      router.replace('/dashboard');
    } catch {
      toast({ message: t('saveFailed'), tone: 'alert' });
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-5">
      <div className="flex items-center gap-4">
        <PlipView size="sm" className="size-20 shrink-0 sm:size-24" />
        <SpeechBubble className="flex-1">
          <span role="status" aria-live="polite">
            {t(`${STEPS[index]}.plip`)}
          </span>
        </SpeechBubble>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-ink-2">{t('progress', { step: index + 1, total: STEPS.length })}</p>
        <div
          role="progressbar"
          aria-label={t('progressLabel')}
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={index + 1}
          className="h-1.5 overflow-hidden rounded-full bg-glass-strong"
        >
          <div className="h-full rounded-full bg-[image:var(--rw-gradient-primary)] transition-[width] duration-500 ease-emphasized" style={{ width: `${((index + 1) / STEPS.length) * 100}%` }} />
        </div>
      </div>

      <Card as="section" aria-labelledby="ob-h" className="p-5 sm:p-7">
        <h1 id="ob-h" ref={heading} tabIndex={-1} className="mb-1 text-2xl font-extrabold tracking-[-0.02em] outline-none">
          {t(`${STEPS[index]}.title`)}
        </h1>
        <p className="mb-5 text-ink-2">{t(`${STEPS[index]}.body`)}</p>
        {step === 'language' && <LanguageStep go={go} />}
        {step === 'currency' && <CurrencyStep profile={profile} go={go} back={back} />}
        {step === 'income' && <IncomeStep profile={profile} go={go} back={back} />}
        {step === 'categories' && <CategoriesStep go={go} back={back} />}
        {step === 'goal' && <GoalStep go={go} back={back} />}
        {(step === 'notifications' || step === 'done') && <NotificationsStep profile={profile} back={back} finish={finish} />}
      </Card>
    </div>
  );
}

type Go = (next: Step, patch?: Omit<PartialProfile, 'onboarding'>) => Promise<unknown>;

function Nav({ back, next, skip, busy }: { back?: () => void; next: ReactNode; skip?: () => void; busy?: boolean }) {
  const t = useTranslations('Onboarding');
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2">
      {back && (
        <Button variant="ghost" onClick={back}>
          <ArrowLeft className="size-5 rtl:-scale-x-100" strokeWidth={1.75} aria-hidden />
          {t('back')}
        </Button>
      )}
      <div className="ms-auto flex flex-wrap gap-2">
        {skip && (
          <Button variant="secondary" onClick={skip}>
            {t('skip')}
          </Button>
        )}
        <Button type="submit" loading={busy}>
          {next}
        </Button>
      </div>
    </div>
  );
}

function LanguageStep({ go }: { go: Go }) {
  const t = useTranslations('Onboarding');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [value, setValue] = useState<Locale>(locale);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        go('currency', { locale: value });
        if (value !== locale) router.replace('/onboarding', { locale: value });
      }}
    >
      <LanguagePicker value={value} onChange={setValue} />
      <Nav next={t('next')} />
    </form>
  );
}

function CurrencyStep({ profile, go, back }: { profile: PartialProfile; go: Go; back?: () => void }) {
  const t = useTranslations('Onboarding');
  const locale = useLocale() as Locale;
  const [currency, setCurrency] = useState(profile.currency ?? localeMeta[locale]?.currency ?? 'USD');
  const [timezone, setTimezone] = useState(profile.timezone ?? browserTimeZone());
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        go('income', { currency, timezone, timezoneSource: timezone === browserTimeZone() ? 'auto' : 'manual' });
      }}
      className="grid gap-4"
    >
      <CurrencySelect label={t('currency.currency')} value={currency} onChange={setCurrency} />
      <TimezoneSelect label={t('currency.timezone')} value={timezone} onChange={setTimezone} />
      <Nav back={back} next={t('next')} />
    </form>
  );
}

function IncomeStep({ profile, go, back }: { profile: PartialProfile; go: Go; back?: () => void }) {
  const t = useTranslations('Onboarding');
  const income = useAmount(profile.income);
  const [payDay, setPayDay] = useState(profile.payDay ?? 1);
  const [error, setError] = useState<string>();
  function submit(e: FormEvent) {
    e.preventDefault();
    if (income.minor === null || income.minor < 0) return setError(t('income.error'));
    go('categories', { income: income.minor, payDay });
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <AmountField label={t('income.income')} amount={income} error={error} hint={t('income.hint')} autoFocus />
      <SelectField label={t('income.payDay')} value={payDay} onChange={(e) => setPayDay(Number(e.target.value))} hint={t('income.payDayHint')}>
        {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </SelectField>
      <div className="sm:col-span-2">
        <Nav back={back} next={t('next')} />
      </div>
    </form>
  );
}

function CategoriesStep({ go, back }: { go: Go; back?: () => void }) {
  const t = useTranslations('Onboarding');
  const tc = useTranslations('Common');
  const label = useCategoryLabel();
  const cats = useCategories();
  const [budgets, setBudgets] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const seeded = useRef(false);
  const { fmt } = useAmount();
  const { parseAmount, currency } = fmt;

  useEffect(() => {
    if (!cats.loading && !cats.error && !cats.data?.length && !seeded.current) {
      seeded.current = true;
      seedDefaultCategories().catch(() => (seeded.current = false));
    }
  }, [cats.loading, cats.error, cats.data?.length]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const writes = Object.entries(budgets)
      .map(([id, text]) => [id, text.trim() ? parseAmount(text) : null] as const)
      .filter((x): x is readonly [string, number] => typeof x[1] === 'number' && x[1] > 0)
      .map(([id, minor]) => setBudget(id, minor));
    await Promise.allSettled(writes);
    setBusy(false);
    go('goal');
  }

  if (cats.error) return <ErrorState title={tc('loadError')} body={cats.error.message} />;
  if (cats.loading || !cats.data?.length) return <LoadingBlock label={tc('loading')} />;
  return (
    <form onSubmit={submit} noValidate>
      <ul className="grid gap-2 sm:grid-cols-2">
        {cats.data
          .filter((c) => !c.archived)
          .map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-md bg-glass p-2">
              <CategoryIcon category={c} />
              <label className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{label(c)}</span>
                <input
                  inputMode="decimal"
                  value={budgets[c.id] ?? ''}
                  onChange={amountChange(fmt, (text) => setBudgets((b) => ({ ...b, [c.id]: text })))}
                  placeholder={t('categories.placeholder', { currency })}
                  className="tabular mt-1 min-h-11 w-full rounded-sm border border-line bg-abyss/60 px-3 text-base placeholder:text-muted focus-visible:border-aqua"
                />
              </label>
            </li>
          ))}
      </ul>
      <Nav back={back} next={t('next')} busy={busy} />
    </form>
  );
}

function GoalStep({ go, back }: { go: Go; back?: () => void }) {
  const t = useTranslations('Onboarding');
  const target = useAmount();
  const [name, setName] = useState('');
  const [deadline, setDeadline] = useState('');
  const [errors, setErrors] = useState<{ name?: string; target?: string }>({});
  function submit(e: FormEvent) {
    e.preventDefault();
    const next = { name: name.trim() ? undefined : t('goal.nameError'), target: target.minor && target.minor > 0 ? undefined : t('goal.targetError') };
    setErrors(next);
    if (next.name || next.target) return;
    upsertGoal({ name, icon: 'piggy', target: target.minor!, deadline: fromLocalInput(deadline) }).done.catch(() => {});
    go('notifications');
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <TextField label={t('goal.name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={t('goal.namePlaceholder')} error={errors.name} />
      </div>
      <AmountField label={t('goal.target')} amount={target} error={errors.target} />
      <TextField label={t('goal.deadline')} type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} hint={t('goal.deadlineHint')} />
      <div className="sm:col-span-2">
        <Nav back={back} next={t('goal.create')} skip={() => go('notifications')} />
      </div>
    </form>
  );
}

function NotificationsStep({ profile, back, finish }: { profile: PartialProfile; back?: () => void; finish: () => Promise<void> }) {
  const t = useTranslations('Onboarding');
  const user = useAuthUser().data;
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  async function done(enable: boolean) {
    setBusy(true);
    let enabled = false;
    if (enable && user) {
      const r = await enablePush(user.uid).catch(() => 'unsupported' as const);
      enabled = r === 'granted';
      setResult(r);
    }
    await saveProfile({ notify: { ...DEFAULT_NOTIFY, ...profile.notify, enabled } }).catch(() => {});
    await finish();
    setBusy(false);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        done(true);
      }}
    >
      <div className="flex items-start gap-3 rounded-md bg-glass p-4">
        <BellRing className="mt-0.5 size-6 shrink-0 text-aqua" strokeWidth={1.75} aria-hidden />
        <p className="text-[15px] text-ink-2">{t('notifications.detail')}</p>
      </div>
      {result && result !== 'granted' && (
        <p role="status" className="mt-3 text-sm text-caution">
          {t('notifications.notEnabled')}
        </p>
      )}
      <Nav back={back} next={t('notifications.enable')} skip={() => done(false)} busy={busy} />
    </form>
  );
}
