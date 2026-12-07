'use client';
import { useTranslations } from 'next-intl';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { LocaleSelect } from '@/features/common';
import { ThemeToggle } from '@/features/theme';
import { HeaderLogo } from '@/three';
import { springStep } from './motion';

const LINKS = [
  { id: 'home', key: 'home' },
  { id: 'features', key: 'features' },
  { id: 'how', key: 'how' },
  { id: 'pricing', key: 'pricing' },
  { id: 'ai', key: 'ai', badge: true },
] as const;

/**
 * The nav: an ink pill that clips an inverted copy of the labels, its two edges on separate springs, so it
 * stretches toward where it is going and settles with a little give.
 */
export function Nav({ active, compact, reduced, onGo }: { active: string; compact: boolean; reduced: boolean; onGo: (id: string) => void }) {
  const t = useTranslations('Landing.nav');
  const row = useRef<HTMLDivElement>(null);
  const ink = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLElement>(null);
  const [hover, setHover] = useState('');
  const [open, setOpen] = useState(false);
  const s = useRef({ l: 0, r: 0, vl: 0, vr: 0, tl: 0, tr: 0, raf: 0, init: false });
  // over the hero the pill only follows the pointer; once the nav is a floating pill it marks the current section
  const target = hover || (compact ? active : '');

  useEffect(() => {
    const el = row.current;
    const pill = ink.current;
    if (!el || !pill) return;
    const link = el.querySelector<HTMLElement>(`[data-id="${target}"]`);
    const W = el.clientWidth;
    const st = s.current;
    if (link) {
      st.tl = link.offsetLeft;
      st.tr = W - (link.offsetLeft + link.offsetWidth);
    } else {
      const mid = st.init ? st.l + (W - st.l - st.r) / 2 : W / 2;
      st.tl = mid;
      st.tr = W - mid;
    }
    const paint = () => {
      pill.style.clipPath = `inset(0 ${st.r.toFixed(2)}px 0 ${st.l.toFixed(2)}px round 999px)`;
      pill.style.visibility = W - st.l - st.r < 1 ? 'hidden' : ''; // a collapsed pill would leave a hairline
    };
    if (!st.init || reduced) {
      st.l = st.tl;
      st.r = st.tr;
      st.init = true;
      paint();
      return;
    }
    // the leading edge runs on the stiff spring, the trailing edge on the soft one
    const goingRight = st.tl > st.l;
    let last = performance.now();
    cancelAnimationFrame(st.raf);
    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      [st.l, st.vl] = springStep(st.l, st.vl, st.tl, dt, goingRight ? 150 : 420, goingRight ? 17 : 34);
      [st.r, st.vr] = springStep(st.r, st.vr, st.tr, dt, goingRight ? 420 : 150, goingRight ? 34 : 17);
      paint();
      if (Math.abs(st.l - st.tl) + Math.abs(st.r - st.tr) + Math.abs(st.vl) + Math.abs(st.vr) > 0.3) st.raf = requestAnimationFrame(tick);
    };
    st.raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(st.raf);
  }, [target, reduced, compact]);

  // Label lengths differ a lot between the 23 languages: when the full row does not fit, use the menu layout.
  // The attribute is set on the DOM directly; removing and re-adding it inside one task never paints.
  useLayoutEffect(() => {
    const nav = bar.current;
    if (!nav) return;
    const fit = () => {
      nav.removeAttribute('data-tight');
      if (nav.scrollWidth > nav.clientWidth + 1) nav.setAttribute('data-tight', '');
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(nav);
    void document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [compact, t]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      menu.current?.focus();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);

  const items = (copy: boolean) =>
    LINKS.map((l) => (
      <a
        key={l.id}
        href={`#${l.id}`}
        data-id={copy ? undefined : l.id}
        className="rw-link"
        tabIndex={copy ? -1 : undefined}
        aria-current={!copy && active === l.id ? 'true' : undefined}
        onMouseEnter={copy ? undefined : () => setHover(l.id)}
        onFocus={copy ? undefined : () => setHover(l.id)}
        onBlur={copy ? undefined : () => setHover('')}
        onClick={(e) => {
          e.preventDefault();
          onGo(l.id);
        }}
      >
        {t(l.key)}
        {'badge' in l && <span className="rw-badge">{t('new')}</span>}
      </a>
    ));

  return (
    <div className="rw-navwrap">
      <nav ref={bar} className="rw-nav" data-compact={compact ? '' : undefined} aria-label={t('label')}>
        <a
          className="rw-brand"
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            onGo('home');
          }}
        >
          <HeaderLogo />
          Ripplewise
        </a>
        <div className="rw-links" ref={row} onMouseLeave={() => setHover('')}>
          {items(false)}
          <div className="rw-links-ink" ref={ink} aria-hidden="true">
            {items(true)}
          </div>
        </div>
        <div className="rw-nav-end">
          <span className="rw-lang rw-wide">
            <LocaleSelect />
          </span>
          <ThemeToggle variant="icon" className="rw-wide" />
          <Link className="rw-login" href="/sign-in">
            <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
              <circle cx="14" cy="14" r="12.5" />
              <path d="M9 14h10M15 10l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {t('logIn')}
          </Link>
          <Link className="rw-start" href="/sign-up">
            {t('startFree')}
          </Link>
          <button
            ref={menu}
            type="button"
            className="rw-menu"
            aria-label={t('menu')}
            aria-expanded={open}
            aria-controls="rw-drop"
            onClick={() => setOpen((o) => !o)}
          >
            <i />
            <i />
          </button>
        </div>
        <div className="rw-drop" id="rw-drop" data-open={open ? '' : undefined} inert={!open}>
          {LINKS.map((l) => (
            <a
              key={l.id}
              href={`#${l.id}`}
              aria-current={active === l.id ? 'true' : undefined}
              onClick={(e) => {
                e.preventDefault();
                setOpen(false);
                onGo(l.id);
              }}
            >
              {t(l.key)}
              {'badge' in l && <span className="rw-badge">{t('new')}</span>}
            </a>
          ))}
          <div className="rw-drop-row">
            <span className="rw-lang">
              <LocaleSelect />
            </span>
            <ThemeToggle variant="icon" />
          </div>
          <div className="rw-drop-row">
            <Link className="rw-drop-btn" href="/sign-in">
              {t('logIn')}
            </Link>
            <Link className="rw-drop-btn" data-primary="" href="/sign-up">
              {t('startFree')}
            </Link>
          </div>
        </div>
      </nav>
    </div>
  );
}
