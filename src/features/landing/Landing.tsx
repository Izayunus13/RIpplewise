import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { getTranslations } from 'next-intl/server';
import {
  BellRing,
  CalendarClock,
  Droplets,
  Gauge,
  Lock,
  MessageCircle,
  PenLine,
  Repeat,
  Sparkles,
  Target,
  Waves,
} from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { HeaderLogo, PlipView } from '@/three';
import { buttonClass, Card, GoalRing } from '@/ui';
import { LocaleSelect } from '@/features/common';

// Phase 4 drops the HyperFrames loop here; the band appears automatically once the files exist.
const hasVideo = existsSync(join(process.cwd(), 'public/video/hero.mp4'));

const steps = [
  { key: 'log', icon: PenLine },
  { key: 'see', icon: Waves },
  { key: 'warn', icon: BellRing },
  { key: 'reach', icon: Target },
] as const;
const features = [
  { key: 'safe', icon: Gauge },
  { key: 'runout', icon: CalendarClock },
  { key: 'warnings', icon: BellRing },
  { key: 'recurring', icon: Repeat },
  { key: 'ai', icon: MessageCircle },
  { key: 'privacy', icon: Lock },
] as const;

export async function Landing() {
  const t = await getTranslations('Landing');
  const nav = await getTranslations('Nav');

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-2 px-[max(16px,env(safe-area-inset-left))] py-3 sm:px-6">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 text-lg font-extrabold tracking-[-0.015em]">
          <HeaderLogo />
          Ripplewise
        </Link>
        <nav aria-label={nav('main')} className="ms-6 hidden gap-1 md:flex">
          {(['how', 'features', 'goals'] as const).map((k) => (
            <a key={k} href={`#${k}`} className="inline-flex min-h-11 items-center rounded-md px-3 text-[15px] text-ink-2 hover:bg-glass hover:text-ink">
              {t(`nav.${k}`)}
            </a>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <LocaleSelect />
          <Link href="/sign-in" className={buttonClass('ghost', 'md', 'hidden sm:inline-flex')}>
            {t('signIn')}
          </Link>
          <Link href="/sign-up" className={buttonClass('primary', 'md')}>
            {t('getStarted')}
          </Link>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-[1240px] items-center gap-8 px-[max(16px,env(safe-area-inset-left))] pt-6 pb-12 sm:px-6 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:pt-12 lg:pb-20">
          <div className="stagger order-2 md:order-1">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-aqua/30 bg-aqua/10 px-3 py-1 text-sm font-semibold text-aqua">
              <Droplets className="size-4" strokeWidth={1.75} aria-hidden />
              {t('eyebrow')}
            </p>
            <h1 className="text-[length:var(--rw-font-size-display)] leading-[1.05] font-extrabold tracking-[-0.03em] text-balance">{t('title')}</h1>
            <p className="mt-5 max-w-[58ch] text-lg text-ink-2">{t('lede')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/sign-up" className={buttonClass('primary', 'lg')}>
                {t('getStarted')}
              </Link>
              <a href="#how" className={buttonClass('secondary', 'lg')}>
                {t('howCta')}
              </a>
            </div>
            <ul className="mt-8 grid gap-2 text-[15px] text-ink-2 sm:grid-cols-3">
              {(['fast', 'early', 'languages'] as const).map((k) => (
                <li key={k} className="flex items-center gap-2">
                  <Sparkles className="size-4 shrink-0 text-violet" strokeWidth={1.75} aria-hidden />
                  {t(`facts.${k}`)}
                </li>
              ))}
            </ul>
          </div>
          <div className="order-1 md:order-2">
            <PlipView size="lg" className="mx-auto aspect-square w-full max-w-[520px]" />
          </div>
        </section>

        {hasVideo && (
          <section aria-label={t('videoLabel')} className="mx-auto max-w-[1240px] px-[max(16px,env(safe-area-inset-left))] pb-12 sm:px-6">
            <video
              className="aspect-[21/9] w-full rounded-xl border border-line object-cover shadow-e2 motion-reduce:hidden"
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              poster="/video/hero-poster.webp"
            >
              <source src="/video/hero.webm" type="video/webm" />
              <source src="/video/hero.mp4" type="video/mp4" />
            </video>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/video/hero-poster.webp" alt="" className="hidden aspect-[21/9] w-full rounded-xl object-cover motion-reduce:block" />
          </section>
        )}

        {/* How it works */}
        <section id="how" className="scroll-mt-20 mx-auto max-w-[1240px] px-[max(16px,env(safe-area-inset-left))] py-[var(--rw-space-section)] sm:px-6">
          <h2 className="mb-2 text-3xl font-extrabold tracking-[-0.02em] text-balance">{t('how.title')}</h2>
          <p className="mb-8 max-w-[60ch] text-ink-2">{t('how.lede')}</p>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(({ key, icon: Icon }, i) => (
              <Card as="li" key={key} className="relative">
                <span className="tabular absolute top-4 end-5 text-4xl font-extrabold text-ink/10" aria-hidden>
                  {i + 1}
                </span>
                <Icon className="mb-4 size-8 text-aqua" strokeWidth={1.75} aria-hidden />
                <h3 className="mb-1 text-lg font-bold">{t(`how.${key}.title`)}</h3>
                <p className="text-[15px] text-ink-2">{t(`how.${key}.body`)}</p>
              </Card>
            ))}
          </ol>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20 mx-auto max-w-[1240px] px-[max(16px,env(safe-area-inset-left))] pb-[var(--rw-space-section)] sm:px-6">
          <h2 className="mb-8 text-3xl font-extrabold tracking-[-0.02em] text-balance">{t('features.title')}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ key, icon: Icon }) => (
              <Card as="article" key={key}>
                <span className="mb-4 grid size-11 place-items-center rounded-md bg-violet/15 text-violet" aria-hidden>
                  <Icon className="size-6" strokeWidth={1.75} />
                </span>
                <h3 className="mb-1 text-lg font-bold">{t(`features.${key}.title`)}</h3>
                <p className="text-[15px] text-ink-2">{t(`features.${key}.body`)}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Savings goals */}
        <section id="goals" className="scroll-mt-20 mx-auto grid max-w-[1240px] items-center gap-8 px-[max(16px,env(safe-area-inset-left))] pb-[var(--rw-space-section)] sm:px-6 md:grid-cols-2">
          <div>
            <h2 className="mb-3 text-3xl font-extrabold tracking-[-0.02em] text-balance">{t('goals.title')}</h2>
            <p className="max-w-[56ch] text-ink-2">{t('goals.body')}</p>
            <ul className="mt-5 grid gap-2 text-[15px]">
              {(['plan', 'feasible', 'milestones'] as const).map((k) => (
                <li key={k} className="flex gap-2">
                  <Target className="mt-1 size-4 shrink-0 text-aqua" strokeWidth={1.75} aria-hidden />
                  {t(`goals.points.${k}`)}
                </li>
              ))}
            </ul>
          </div>
          <Card className="flex items-center gap-5">
            <GoalRing progress={0.62} size={96} label={t('goals.example.ring')} />
            <div className="min-w-0">
              <p className="text-sm text-muted">{t('goals.example.label')}</p>
              <p className="text-xl font-bold">{t('goals.example.name')}</p>
              <p className="mt-1 text-ink-2">{t('goals.example.plan')}</p>
              <p className="mt-2 inline-flex rounded-full bg-safe-tint px-2.5 py-1 text-[13px] font-bold text-safe">{t('goals.example.status')}</p>
            </div>
          </Card>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-[1240px] px-[max(16px,env(safe-area-inset-left))] pb-[var(--rw-space-section)] sm:px-6">
          <Card className="grid justify-items-center gap-4 px-6 py-12 text-center">
            <h2 className="text-3xl font-extrabold tracking-[-0.02em] text-balance">{t('cta.title')}</h2>
            <p className="max-w-[52ch] text-ink-2">{t('cta.body')}</p>
            <Link href="/sign-up" className={buttonClass('primary', 'lg')}>
              {t('getStarted')}
            </Link>
          </Card>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-4 px-[max(16px,env(safe-area-inset-left))] py-6 text-sm text-muted sm:px-6">
          <span>{t('footer.tagline')}</span>
          <span className="ms-auto">{t('footer.copyright')}</span>
        </div>
      </footer>
    </div>
  );
}
