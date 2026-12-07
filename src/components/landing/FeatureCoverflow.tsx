'use client';
import { useTranslations } from 'next-intl';
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as RMouseEvent,
  type PointerEvent as RPointerEvent,
  type Ref,
} from 'react';
import { LANDING_FEATURES, type LandingFeature } from '@/config/landing-features';
import { PLANS } from '@/config/plans';
import { locales } from '@/i18n/locales';
import { Arrow } from './Hero';
import { cardPose, loopOffset, springStep } from './motion';

export type CoverflowHandle = { goTo: (i: number) => void; focus: () => void };

/** ICU arguments of a feature's messages: the numbers come from config, never from copy. */
export function featureArgs(id: LandingFeature['id']): Record<string, number> {
  const free = PLANS[0].limits;
  if (id === 'ai') return { count: free.aiPerDay ?? 0 };
  if (id === 'goals') return { count: free.savingsGoals ?? 0 };
  return { count: locales.length };
}

const GLYPHS = ['Aa', 'ع', 'अ', 'あ', '가', 'ก', '中', 'Я', 'ñ', 'ব'];

/** Card / sheet artwork: our Plip renders or a token-coloured illustration (no photos, no hotlinks). */
export function FeatureArt({ feature }: { feature: LandingFeature }) {
  const art = feature.art;
  if ('plip' in art)
    return (
      <div className="rw-art" data-art="plip">
        <span className="rw-art-rings" />
        {/* eslint-disable-next-line @next/next/no-img-element -- pre-rendered 3D Plip, fixed size, no optimizer needed */}
        <img src={`/brand/plip/${art.plip}.webp`} alt="" width={512} height={512} draggable={false} decoding="async" loading="lazy" />
      </div>
    );
  if (art.scene === 'languages')
    return (
      <div className="rw-art" data-art="languages" aria-hidden="true">
        {GLYPHS.map((g, k) => (
          <span key={g} style={{ '--k': k, left: `${8 + (k % 4) * 23 + (Math.floor(k / 4) % 2) * 9}%`, top: `${10 + Math.floor(k / 4) * 28}%` } as CSSProperties}>
            {g}
          </span>
        ))}
      </div>
    );
  if (art.scene === 'safe')
    return (
      <div className="rw-art" data-art="safe" aria-hidden="true">
        <svg viewBox="0 0 200 120">
          <path className="rw-art-track" d="M20 110a80 80 0 0 1 160 0" />
          <path className="rw-art-fill" d="M20 110a80 80 0 0 1 160 0" pathLength={100} />
          <g className="rw-art-needle">
            <line x1="100" y1="110" x2="100" y2="46" />
            <circle cx="100" cy="110" r="7" />
          </g>
        </svg>
      </div>
    );
  return (
    <div className="rw-art" data-art="runout" aria-hidden="true">
      <svg viewBox="0 0 220 130">
        <line className="rw-art-track" x1="12" y1="112" x2="208" y2="112" />
        <polyline className="rw-art-fill" points="14,24 46,36 78,46 110,62 142,74 174,94 196,112" pathLength={100} />
        <circle className="rw-art-dot" cx="196" cy="112" r="7" />
        {[14, 46, 78, 110, 142, 174].map((x) => (
          <line key={x} className="rw-art-tick" x1={x} y1="118" x2={x} y2="124" />
        ))}
      </svg>
    </div>
  );
}

/** Curved 3D coverflow on a spring. Drag, flick, arrow keys or the round buttons; it loops both ways (mirrored in RTL). */
export function FeatureCoverflow({
  ref,
  reduced,
  rtl,
  hidden,
  paused,
  onOpen,
  onGo,
}: {
  ref: Ref<CoverflowHandle>;
  reduced: boolean;
  rtl: boolean;
  hidden: number;
  paused: boolean;
  onOpen: (i: number, el: HTMLElement) => void;
  onGo: (id: string) => void;
}) {
  const t = useTranslations('Landing.features');
  const features = LANDING_FEATURES;
  const n = features.length;
  const dir = rtl ? -1 : 1; // RTL: the next card sits on the left, drag and autoplay run the other way
  const stage = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const m = useRef({ pos: 0, v: 0, target: 0, k: 1, gap1: 330, gap2: 236, raf: 0, last: 0, drag: false, sx: 0, sp: 0, moved: 0, vx: 0, lx: 0, lt: 0, hover: false, visible: true });
  const [active, setActive] = useState(0);
  const [h, setH] = useState(560);
  const title = (i: number) => t.markup(`items.${features[i].id}.title`, { ...featureArgs(features[i].id), em: (c) => c });
  const badge = (i: number) => t(`badge.${features[i].badge}`);

  const paint = useCallback(() => {
    const st = m.current;
    for (let i = 0; i < n; i++) {
      const el = cards.current[i];
      if (!el) continue;
      const d = loopOffset(i, st.pos, n);
      const p = cardPose(d, st.gap1, st.gap2);
      el.style.transform = `translate3d(${(p.x * dir).toFixed(2)}px,0,${p.z.toFixed(1)}px) rotateY(${(p.rotate * dir).toFixed(2)}deg) scale(${(p.scale * st.k).toFixed(4)})`;
      el.style.opacity = String(p.opacity);
      el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
      el.style.pointerEvents = p.opacity < 0.5 ? 'none' : '';
      if (Math.abs(d) < 0.5) el.setAttribute('data-center', '');
      else el.removeAttribute('data-center');
    }
  }, [n, dir]);

  const run = useCallback(() => {
    const st = m.current;
    cancelAnimationFrame(st.raf);
    st.last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - st.last) / 1000);
      st.last = now;
      if (!st.drag) {
        if (reduced) {
          st.pos = st.target;
          st.v = 0;
        } else [st.pos, st.v] = springStep(st.pos, st.v, st.target, dt, 120, 21);
      }
      paint();
      if (st.drag || Math.abs(st.pos - st.target) > 0.0005 || Math.abs(st.v) > 0.0005) st.raf = requestAnimationFrame(tick);
      else {
        st.pos = st.target;
        paint();
      }
    };
    st.raf = requestAnimationFrame(tick);
  }, [paint, reduced]);

  const go = useCallback(
    (target: number) => {
      m.current.target = target;
      setActive(((Math.round(target) % n) + n) % n);
      run();
    },
    [n, run],
  );
  const step = useCallback((d: number) => go(Math.round(m.current.target) + d), [go]);
  const goTo = useCallback(
    (i: number) => {
      const r = Math.round(m.current.target);
      go(r + Math.round(loopOffset(i, r, n)));
    },
    [go, n],
  );

  useImperativeHandle(ref, () => ({ goTo, focus: () => stage.current?.focus({ preventScroll: true }) }), [goTo]);

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => {
      const W = el.clientWidth;
      const st = m.current;
      const cw = W < 760 ? Math.min(330, W * 0.66) : Math.max(250, Math.min(372, W * 0.258));
      st.k = cw / 372;
      st.gap1 = W < 760 ? cw * 0.74 : cw * 0.875;
      st.gap2 = W < 760 ? cw * 0.56 : cw * 0.7;
      setH(Math.round(488 * st.k + 24));
      paint();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [paint]);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => (m.current.visible = es[0]?.isIntersecting ?? true));
    io.observe(el);
    const timer = window.setInterval(() => {
      const st = m.current;
      if (reduced || paused || st.hover || st.drag || !st.visible || document.hidden) return;
      step(1);
    }, 4800);
    return () => {
      window.clearInterval(timer);
      io.disconnect();
    };
  }, [reduced, paused, step]);

  useEffect(() => {
    const st = m.current;
    return () => cancelAnimationFrame(st.raf);
  }, []);

  const down = (e: RPointerEvent) => {
    if (e.button !== 0) return;
    const st = m.current;
    st.drag = true;
    st.sx = e.clientX;
    st.sp = st.pos;
    st.moved = 0;
    st.vx = 0;
    st.lx = e.clientX;
    st.lt = performance.now();
    run();
  };
  const move = (e: RPointerEvent) => {
    const st = m.current;
    if (!st.drag) return;
    const dx = e.clientX - st.sx;
    st.moved = Math.max(st.moved, Math.abs(dx));
    if (st.moved > 6) {
      stage.current?.setAttribute('data-drag', '');
      if (!stage.current?.hasPointerCapture(e.pointerId)) stage.current?.setPointerCapture(e.pointerId);
    }
    st.pos = st.sp - (dir * dx) / st.gap1;
    const now = performance.now();
    const dt = Math.max(1, now - st.lt);
    st.vx = 0.8 * ((dir * (e.clientX - st.lx)) / dt) + 0.2 * st.vx;
    st.lx = e.clientX;
    st.lt = now;
  };
  const up = () => {
    const st = m.current;
    if (!st.drag) return;
    st.drag = false;
    stage.current?.removeAttribute('data-drag');
    if (st.moved > 6) {
      st.v = (-st.vx * 1000) / st.gap1;
      go(Math.round(st.pos - st.vx * 0.35));
      window.setTimeout(() => (st.moved = 0), 0);
    } else run();
  };
  const clickCard = (i: number, e: RMouseEvent) => {
    if (m.current.moved > 6) return;
    const card = cards.current[i];
    if (i === active && card && Math.abs(m.current.pos - m.current.target) < 0.05) onOpen(i, card);
    else goTo(i);
    e.stopPropagation();
  };

  return (
    <section className="rw-features" id="features" data-spy="features" data-formation="features" data-flow="features">
      <span className="rw-pill" data-rv="">
        {t('pill')}
      </span>
      <h2 className="rw-h2" data-rv="" style={{ '--rd': '90ms' } as CSSProperties}>
        {t.rich('title', { em: (c) => <span className="rw-serif">{c}</span> })}
      </h2>
      <div data-rv="" style={{ '--rd': '180ms' } as CSSProperties}>
        <div
          className="rw-stage"
          ref={stage}
          style={{ height: h }}
          tabIndex={0}
          role="region"
          aria-roledescription={t('carouselRole')}
          aria-label={t('carousel')}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onMouseEnter={() => (m.current.hover = true)}
          onMouseLeave={() => (m.current.hover = false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') step(dir);
            else if (e.key === 'ArrowLeft') step(-dir);
            else if (e.key === 'Enter' && e.target === stage.current) {
              const c = cards.current[active];
              if (c) onOpen(active, c);
            } else return;
            e.preventDefault();
          }}
        >
          {features.map((f, i) => {
            const args = featureArgs(f.id);
            return (
              <div
                key={f.id}
                ref={(el) => {
                  cards.current[i] = el;
                }}
                className="rw-card"
                data-hide={hidden === i ? '' : undefined}
                role="group"
                aria-roledescription={t('slideRole')}
                aria-label={t('slideLabel', { n: i + 1, total: n, title: title(i) })}
                aria-hidden={i !== active ? 'true' : undefined}
                onClick={(e) => clickCard(i, e)}
              >
                <FeatureArt feature={f} />
                <div className="rw-card-body">
                  <div className="rw-card-head">
                    <h3>{title(i)}</h3>
                    <span className="rw-plan">{badge(i)}</span>
                  </div>
                  <p>{t(`items.${f.id}.desc`, args)}</p>
                  <div className="rw-chips">
                    <span>{t(`items.${f.id}.chip1`, args)}</span>
                    <span>{t(`items.${f.id}.chip2`, args)}</span>
                  </div>
                  <button type="button" className="rw-explore" tabIndex={i === active ? 0 : -1} aria-label={t('exploreLabel', { title: title(i) })}>
                    {t('explore')}
                    <Arrow flip={rtl} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <span className="rw-sr" aria-live="polite">
          {t('live', { title: title(active), badge: badge(active) })}
        </span>
      </div>
      <div className="rw-ctrl" data-rv="">
        <button type="button" className="rw-arrow" data-soft="" aria-label={t('prev')} onClick={() => step(-1)}>
          <Arrow flip={!rtl} />
        </button>
        <a
          className="rw-more"
          href="#pricing"
          onClick={(e) => {
            e.preventDefault();
            onGo('pricing');
          }}
        >
          {t('seeAll')}
        </a>
        <button type="button" className="rw-arrow" aria-label={t('next')} onClick={() => step(1)}>
          <Arrow flip={rtl} />
        </button>
      </div>
    </section>
  );
}
