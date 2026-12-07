'use client';
import { useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Bell, BellRing, CheckCheck, CircleCheck, Info, OctagonAlert, TriangleAlert } from 'lucide-react';
import type { Level, Trigger, TriggerKind } from '@/engine';
import { renderNotification } from '@/lib/ai/notify';
import { enablePush, markAlertRead, saveProfile, useAlerts, useAuthUser, useCategories, useGoals, useProfile, useRecurring, useSnapshot, type Alert, type PushResult } from '@/lib/data';
import { Button, Card, CardTitle, cn, EmptyState, ErrorState, LoadingBlock, PageHeader, TextField, Toggle, useToast } from '@/ui';
import { useCategoryLabel, useFmt } from '@/features/common';
import { resolveRefs } from '@/features/plip';

const levelStyle: Record<Level, { icon: typeof Info; className: string }> = {
  info: { icon: Info, className: 'text-aqua bg-aqua/12' },
  reminder: { icon: Bell, className: 'text-violet bg-violet/15' },
  caution: { icon: TriangleAlert, className: 'text-caution bg-caution-tint' },
  alert: { icon: OctagonAlert, className: 'text-alert bg-alert-tint' },
  urgent: { icon: OctagonAlert, className: 'text-alert bg-alert-tint' },
};

/** Alert doc → engine Trigger (doc id is the trigger key `${cycle}:${kind}:${level}[:${subject}][:${suffix}]`). */
const toTrigger = (a: Alert): Trigger => ({
  key: a.id,
  kind: a.trigger as TriggerKind,
  level: a.level,
  subjectId: a.id.startsWith('daily:') ? undefined : a.id.split(':')[3],
  vars: a.vars,
});

const DEFAULT_NOTIFY = { enabled: false, dailyTime: '20:00', quietStart: '22:00', quietEnd: '07:00' };

function ReminderSettings() {
  const tc = useTranslations('Common');
  const profile = useProfile();
  if (profile.loading) return <LoadingBlock label={tc('loading')} rows={1} />;
  return <ReminderForm saved={profile.data?.notify ?? DEFAULT_NOTIFY} />;
}

function ReminderForm({ saved }: { saved: typeof DEFAULT_NOTIFY }) {
  const t = useTranslations('Notifications');
  const toast = useToast();
  const user = useAuthUser().data;
  const [draft, setDraft] = useState(saved);
  const [push, setPush] = useState<PushResult | 'working' | null>(null);

  async function turnOnPush() {
    if (!user) return;
    setPush('working');
    try {
      const r = await enablePush(user.uid);
      setPush(r);
      if (r === 'granted') setDraft((d) => ({ ...d, enabled: true }));
    } catch {
      setPush('unsupported');
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    saveProfile({ notify: draft })
      .then(() => toast({ message: t('settingsSaved') }))
      .catch(() => toast({ message: t('saveFailed'), tone: 'alert' }));
  }

  return (
    <Card as="section" aria-labelledby="reminders-h" className="lg:sticky lg:top-8">
      <CardTitle icon={<BellRing strokeWidth={1.75} />}>
        <span id="reminders-h">{t('settings')}</span>
      </CardTitle>
      <form onSubmit={submit} className="grid gap-4">
        <Toggle label={t('enabled')} hint={t('enabledHint')} checked={draft.enabled} onChange={(enabled) => setDraft({ ...draft, enabled })} />
        <TextField label={t('dailyTime')} type="time" value={draft.dailyTime} onChange={(e) => setDraft({ ...draft, dailyTime: e.target.value })} required />
        <fieldset className="grid grid-cols-2 gap-3">
          <legend className="mb-2 text-sm font-semibold text-ink-2">{t('quietHours')}</legend>
          <TextField label={t('quietStart')} type="time" value={draft.quietStart} onChange={(e) => setDraft({ ...draft, quietStart: e.target.value })} required />
          <TextField label={t('quietEnd')} type="time" value={draft.quietEnd} onChange={(e) => setDraft({ ...draft, quietEnd: e.target.value })} required />
        </fieldset>
        <div className="grid gap-2 rounded-md bg-glass p-3">
          <p className="text-[15px] text-ink-2">{t('pushBody')}</p>
          <Button variant="secondary" onClick={turnOnPush} loading={push === 'working'}>
            {t('enablePush')}
          </Button>
          {push && push !== 'working' && (
            <p role="status" className={cn('text-sm', push === 'granted' ? 'text-safe' : 'text-caution')}>
              {t(`push.${push}`)}
            </p>
          )}
        </div>
        <Button type="submit">{t('saveSettings')}</Button>
      </form>
    </Card>
  );
}

export function NotificationsPage() {
  const t = useTranslations('Notifications');
  const tc = useTranslations('Common');
  const locale = useLocale();
  const fmt = useFmt();
  const alerts = useAlerts();
  const snapshot = useSnapshot().data ?? undefined;
  const goals = useGoals().data;
  const recurring = useRecurring().data;
  const categories = useCategories().data;
  const catLabel = useCategoryLabel();
  const unread = alerts.data?.filter((a) => !a.readAt) ?? [];

  const names = {
    goal: Object.fromEntries((goals ?? []).map((g) => [g.id, g.name])),
    recurring: Object.fromEntries((recurring ?? []).map((r) => [r.id, r.name])),
    category: Object.fromEntries((categories ?? []).map((c) => [c.id, catLabel(c)])),
  };
  const text = (a: Alert) => {
    try {
      const n = renderNotification(locale, toTrigger(a), { currency: fmt.currency, snapshot });
      const fb = (k: string) => t(`ref.${k === 'goal' ? 'goal' : k === 'recurring' ? 'recurring' : 'category'}`);
      return { title: resolveRefs(n.title, names, fb), body: resolveRefs(n.body, names, fb) };
    } catch {
      return { title: t('fallbackTitle'), body: '' };
    }
  };

  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={unread.length ? t('unread', { count: unread.length }) : undefined}
        action={
          unread.length > 0 && (
            <Button variant="secondary" onClick={() => unread.forEach((a) => markAlertRead(a.id).catch(() => {}))}>
              <CheckCheck className="size-5" strokeWidth={1.75} aria-hidden />
              {t('markAll')}
            </Button>
          )
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <section aria-label={t('list')}>
          {alerts.loading ? (
            <LoadingBlock label={tc('loading')} rows={4} />
          ) : alerts.error ? (
            <ErrorState title={tc('loadError')} body={alerts.error.message} />
          ) : !alerts.data?.length ? (
            <Card>
              <EmptyState icon={<CircleCheck strokeWidth={1.75} />} title={t('empty')} body={t('emptyBody')} />
            </Card>
          ) : (
            <ul className="grid gap-2">
              {alerts.data.map((a) => {
                const { icon: Icon, className } = levelStyle[a.level];
                const { title, body } = text(a);
                const isUnread = !a.readAt;
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => isUnread && markAlertRead(a.id).catch(() => {})}
                      aria-label={isUnread ? t('markReadLabel', { title }) : undefined}
                      className={cn(
                        'glass flex w-full items-start gap-3 rounded-lg p-4 text-start transition-opacity duration-200',
                        isUnread ? 'cursor-pointer' : 'cursor-default opacity-75',
                      )}
                    >
                      <span className={cn('grid size-10 shrink-0 place-items-center rounded-md', className)} aria-hidden>
                        <Icon className="size-5" strokeWidth={1.75} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 font-semibold">
                          {title}
                          {isUnread && (
                            <>
                              <span className="size-2 shrink-0 rounded-full bg-aqua" aria-hidden />
                              <span className="sr-only">{t('unreadMark')}</span>
                            </>
                          )}
                        </span>
                        {body && <span className="mt-0.5 block text-[15px] text-ink-2">{body}</span>}
                        <span className="mt-1 block text-sm text-muted">
                          {fmt.date(a.createdAt)} · {fmt.time(a.createdAt)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <ReminderSettings />
      </div>
    </>
  );
}
