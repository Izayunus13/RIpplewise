'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Download, Globe, LogOut, SunMoon, Trash2, UserRound, Wallet } from 'lucide-react';
import { FirebaseError } from 'firebase/app';
import {
  deleteAccount,
  exportAllData,
  reauthMethod,
  saveProfile,
  signOutUser,
  useAuthUser,
  useProfile,
  type PartialProfile,
} from '@/lib/data';
import { usePathname, useRouter } from '@/i18n/navigation';
import type { Locale } from '@/i18n/locales';
import { Button, Card, CardTitle, ErrorState, LoadingBlock, PageHeader, SelectField, Sheet, TextField, Toggle, useToast } from '@/ui';
import { AmountField, browserTimeZone, CurrencySelect, downloadJson, LanguagePicker, TimezoneSelect, useAmount } from '@/features/common';
import { setBackgroundMotion, ThemeToggle, useBackgroundMotion } from '@/features/theme';

function Section({ id, icon, title, children }: { id: string; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card as="section" aria-labelledby={id}>
      <CardTitle icon={icon}>
        <span id={id}>{title}</span>
      </CardTitle>
      {children}
    </Card>
  );
}

export function SettingsPage() {
  const tc = useTranslations('Common');
  const t = useTranslations('Settings');
  const profile = useProfile();
  return (
    <>
      <PageHeader title={t('title')} />
      {profile.loading ? (
        <LoadingBlock label={tc('loading')} rows={4} />
      ) : profile.error || !profile.data ? (
        <ErrorState title={tc('loadError')} body={profile.error?.message} />
      ) : (
        <SettingsForms profile={profile.data} />
      )}
    </>
  );
}

function SettingsForms({ profile }: { profile: PartialProfile }) {
  const t = useTranslations('Settings');
  const tc = useTranslations('Common');
  const tt = useTranslations('Theme');
  const motion = useBackgroundMotion();
  const toast = useToast();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const user = useAuthUser().data;

  const [currency, setCurrency] = useState(profile.currency ?? 'USD');
  const [tzAuto, setTzAuto] = useState((profile.timezoneSource ?? 'auto') === 'auto');
  const [timezone, setTimezone] = useState(profile.timezone ?? browserTimeZone());
  const income = useAmount(profile.income);
  const [payDay, setPayDay] = useState(profile.payDay ?? 1);
  const [incomeError, setIncomeError] = useState<string>();
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const save = (p: Parameters<typeof saveProfile>[0]) =>
    saveProfile(p)
      .then(() => toast({ message: t('saved') }))
      .catch(() => toast({ message: t('saveFailed'), tone: 'alert' }));

  function switchLanguage(l: Locale) {
    save({ locale: l });
    router.replace(pathname, { locale: l });
  }

  function saveMoney(e: FormEvent) {
    e.preventDefault();
    if (income.minor === null || income.minor < 0) return setIncomeError(t('errors.income'));
    setIncomeError(undefined);
    save({ currency, income: income.minor, payDay, timezone: tzAuto ? browserTimeZone() : timezone, timezoneSource: tzAuto ? 'auto' : 'manual' });
  }

  async function exportData() {
    setExporting(true);
    try {
      downloadJson(await exportAllData(), `ripplewise-export-${new Date().toISOString().slice(0, 10)}.json`);
    } catch {
      toast({ message: t('exportFailed'), tone: 'alert' });
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <div className="grid gap-4">
        <Section id="theme-h" icon={<SunMoon strokeWidth={1.75} />} title={tt('title')}>
          {/* saved to the profile by the shell's ThemeSync */}
          <div className="grid gap-4">
            <ThemeToggle variant="segmented" />
            <Toggle label={tt('background')} hint={tt('backgroundHint')} checked={motion} onChange={setBackgroundMotion} />
          </div>
        </Section>
        <Section id="lang-h" icon={<Globe strokeWidth={1.75} />} title={t('language')}>
          <LanguagePicker value={locale} onChange={switchLanguage} />
        </Section>
      </div>

      <div className="grid gap-4">
        <Section id="money-h" icon={<Wallet strokeWidth={1.75} />} title={t('money')}>
          <form onSubmit={saveMoney} noValidate className="grid gap-4">
            <CurrencySelect label={t('currency')} value={currency} onChange={setCurrency} />
            {currency !== profile.currency && <p className="text-sm text-caution">{t('currencyWarning')}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <AmountField label={t('income')} amount={income} error={incomeError} />
              <SelectField label={t('payDay')} value={payDay} onChange={(e) => setPayDay(Number(e.target.value))}>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </SelectField>
            </div>
            <Toggle label={t('tzAuto')} hint={t('tzAutoHint', { tz: browserTimeZone() })} checked={tzAuto} onChange={setTzAuto} />
            {!tzAuto && <TimezoneSelect label={t('timezone')} value={timezone} onChange={setTimezone} />}
            <Button type="submit">{t('save')}</Button>
          </form>
        </Section>

        <Section id="profile-h" icon={<UserRound strokeWidth={1.75} />} title={t('profile')}>
          <div className="grid gap-3">
            {user?.displayName && <p className="text-lg font-bold">{user.displayName}</p>}
            {user?.email && <p className="text-sm text-muted">{t('signedInAs', { email: user.email })}</p>}
            <Button variant="secondary" className="justify-self-start" onClick={() => signOutUser().then(() => router.replace('/'))}>
              <LogOut className="size-5" strokeWidth={1.75} aria-hidden />
              {t('signOut')}
            </Button>
          </div>
        </Section>

        <Section id="data-h" icon={<Download strokeWidth={1.75} />} title={t('data')}>
          <p className="mb-3 text-[15px] text-ink-2">{t('exportBody')}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={exportData} loading={exporting}>
              <Download className="size-5" strokeWidth={1.75} aria-hidden />
              {t('export')}
            </Button>
            <Button variant="ghost" className="text-alert!" onClick={() => setDeleting(true)}>
              <Trash2 className="size-5" strokeWidth={1.75} aria-hidden />
              {t('delete')}
            </Button>
          </div>
        </Section>
      </div>

      <Sheet open={deleting} onClose={() => setDeleting(false)} title={t('deleteTitle')} closeLabel={tc('close')}>
        {deleting && user && <DeleteAccount method={reauthMethod(user)} onCancel={() => setDeleting(false)} onDeleted={() => router.replace('/')} />}
      </Sheet>
    </div>
  );
}

function DeleteAccount({ method, onCancel, onDeleted }: { method: 'password' | 'google'; onCancel: () => void; onDeleted: () => void }) {
  const t = useTranslations('Settings');
  const tc = useTranslations('Common');
  const word = t('deleteWord');
  const [confirm, setConfirm] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (confirm.trim().toLocaleLowerCase() !== word.toLocaleLowerCase()) return setError(t('deleteConfirmError', { word }));
    setBusy(true);
    setError(undefined);
    try {
      await deleteAccount(method === 'password' ? password : undefined);
      onDeleted();
    } catch (err) {
      const code = err instanceof FirebaseError ? err.code : '';
      setError(code === 'auth/invalid-credential' || code === 'auth/wrong-password' ? t('deleteWrongPassword') : t('deleteFailed'));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <p className="text-ink-2">{t('deleteBody')}</p>
      <TextField label={t('deleteConfirm', { word })} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
      {method === 'password' ? (
        <TextField label={t('password')} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      ) : (
        <p className="text-sm text-muted">{t('deleteGoogle')}</p>
      )}
      {error && (
        <p role="alert" className="rounded-sm bg-alert-tint px-3 py-2 text-sm">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {tc('cancel')}
        </Button>
        <Button type="submit" variant="danger" loading={busy}>
          {t('deleteCta')}
        </Button>
      </div>
    </form>
  );
}
