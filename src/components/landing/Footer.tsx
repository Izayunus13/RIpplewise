'use client';
import { useTranslations } from 'next-intl';
import type { MouseEvent } from 'react';
import { Link } from '@/i18n/navigation';
import { LocaleSelect } from '@/features/common';
import { ThemeToggle } from '@/features/theme';
import { ForwardArrow } from './Hero';

// MIT attribution for the layout template (full notice in CREDITS.md). Kept in English like the licence itself.
const CREDIT = 'Landing layout adapted from the “Himal Journeys” template by Kedhareswer Naidu (MIT)';

export function Footer({ onGo }: { onGo: (id: string) => void }) {
  const t = useTranslations('Landing.footer');
  const jump = (id: string) => (e: MouseEvent) => {
    e.preventDefault();
    onGo(id);
  };
  return (
    <footer className="rw-foot" data-formation="closing" data-flow="footer">
      <div className="rw-foot-cta">
        <h2>{t.rich('title', { em: (c) => <span className="rw-serif">{c}</span> })}</h2>
        <Link className="rw-foot-btn" href="/sign-up">
          {t('cta')}
          <ForwardArrow />
        </Link>
      </div>
      <div className="rw-foot-side">
        <nav aria-label={t('links')}>
          <ul className="rw-foot-links">
            <li>
              <a href="#features" onClick={jump('features')}>
                {t('features')}
              </a>
            </li>
            <li>
              <a href="#pricing" onClick={jump('pricing')}>
                {t('pricing')}
              </a>
            </li>
            {/* Legal pages (§16.8) are not written yet: listed, not linked, so nobody lands on a 404. */}
            {(['privacy', 'terms', 'refund'] as const).map((k) => (
              <li key={k} className="rw-soon">
                {t(k)} <small>{t('soon')}</small>
              </li>
            ))}
          </ul>
        </nav>
        <div className="rw-foot-tools">
          <span className="rw-lang">
            <LocaleSelect />
          </span>
          <ThemeToggle variant="icon" />
        </div>
        <small className="rw-foot-legal">
          {t('copyright')}
          <br />
          <span lang="en">{CREDIT}</span>
        </small>
      </div>
    </footer>
  );
}
