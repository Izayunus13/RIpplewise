"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/** How the field behaves inside one page section (matched via `data-flow`). */
export type FlowMood = {
  /** Force multiplier (1 = original component). */
  speed: number;
  /** Spatial frequency of the field. Smaller = wider, calmer swirls. */
  frequency: number;
  /** Angle multiplier. Higher = more curl. */
  swirl: number;
  /** Fade per frame at 60 fps (0–1). Lower = longer trails. */
  trail: number;
  /** Overall particle opacity (0–1). */
  opacity: number;
};

export const FLOW_MOODS: Record<string, FlowMood> = {
  hero: { speed: 0.8, frequency: 0.004, swirl: 1, trail: 0.08, opacity: 1 },
  features: { speed: 1, frequency: 0.006, swirl: 1.25, trail: 0.1, opacity: 0.9 },
  philosophy: { speed: 0.45, frequency: 0.003, swirl: 0.8, trail: 0.06, opacity: 0.8 },
  bento: { speed: 0.9, frequency: 0.005, swirl: 1.1, trail: 0.1, opacity: 0.85 },
  pricing: { speed: 0.6, frequency: 0.0035, swirl: 0.9, trail: 0.12, opacity: 0.7 },
  facts: { speed: 0.7, frequency: 0.0045, swirl: 1, trail: 0.1, opacity: 0.85 },
  footer: { speed: 0.4, frequency: 0.003, swirl: 0.7, trail: 0.08, opacity: 0.9 },
  app: { speed: 0.35, frequency: 0.003, swirl: 0.7, trail: 0.1, opacity: 0.35 },
};

type FlowFieldBackgroundProps = {
  className?: string;
  /** Mood per `data-flow` key. Pass a stable (module-level) object. */
  moods?: Record<string, FlowMood>;
  /** Mood used before any section is detected. */
  initialMood?: string;
  /** Particles per 10,000 px² of viewport. */
  density?: number;
  /** Hard cap on the number of particles. */
  maxParticles?: number;
  /** Pointer repulsion + tap ripples. */
  interactive?: boolean;
  /** Turn the animation off (user setting). */
  enabled?: boolean;
};

type Particle = { x: number; y: number; vx: number; vy: number; age: number; life: number; c: number };
type Ripple = { x: number; y: number; r: number; strength: number };

const MOOD_KEYS: (keyof FlowMood)[] = ["speed", "frequency", "swirl", "trail", "opacity"];

function readTheme() {
  const s = getComputedStyle(document.documentElement);
  const colors = [1, 2, 3]
    .map((i) => s.getPropertyValue(`--flow-particle-${i}`).trim())
    .filter(Boolean);
  const intensity = parseFloat(s.getPropertyValue("--flow-intensity")) || 1;
  return { colors: colors.length ? colors : ["#1d4ed8", "#3b82f6", "#60a5fa"], intensity };
}

export default function FlowFieldBackground({
  className,
  moods = FLOW_MOODS,
  initialMood = "hero",
  density = 3.5,
  maxParticles = 900,
  interactive = true,
  enabled = true,
}: FlowFieldBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lowPower = (navigator.hardwareConcurrency ?? 8) <= 4;
    const fallback = moods[initialMood] ?? Object.values(moods)[0] ?? FLOW_MOODS.hero;
    const cur: FlowMood = { ...fallback };
    let target: FlowMood = { ...fallback };
    let currentKey = initialMood;
    let theme = readTheme();
    let width = 0;
    let height = 0;
    let time = 0;
    let raf = 0;
    let last = performance.now();
    const particles: Particle[] = [];
    const ripples: Ripple[] = [];
    const pointer = { x: -9999, y: -9999 };

    const newParticle = (): Particle => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: 0,
      vy: 0,
      age: 0,
      life: 100 + Math.random() * 200,
      c: Math.floor(Math.random() * 3),
    });

    const addRipple = (x: number, y: number, strength: number) => {
      if (ripples.length >= 3) ripples.shift();
      ripples.push({ x, y, r: 0, strength });
    };

    // One simulation + draw step. dt in seconds; everything is frame-rate independent.
    const step = (dt: number) => {
      const f = Math.min(dt * 60, 3);
      const ease = 1 - Math.exp(-dt * 2.5); // moods glide over ~1 s
      for (const k of MOOD_KEYS) cur[k] += (target[k] - cur[k]) * ease;
      time += dt;

      const friction = Math.pow(0.95, f);
      const freq = cur.frequency;
      for (const p of particles) {
        // Time-varying flow field, so the motion never settles: a seamless loop.
        const angle =
          (Math.cos(p.x * freq + time * 0.25) + Math.sin(p.y * freq - time * 0.18)) * Math.PI * cur.swirl;
        p.vx += Math.cos(angle) * 0.2 * cur.speed * f;
        p.vy += Math.sin(angle) * 0.2 * cur.speed * f;

        if (interactive) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 22500) {
            const d = Math.sqrt(d2) || 1;
            const force = (150 - d) / 150;
            p.vx += (dx / d) * force * 1.2 * f;
            p.vy += (dy / d) * force * 1.2 * f;
          }
        }

        for (const r of ripples) {
          const rx = p.x - r.x;
          const ry = p.y - r.y;
          const d = Math.sqrt(rx * rx + ry * ry) || 1;
          const band = Math.abs(d - r.r);
          if (band < 40) {
            const push = (1 - band / 40) * r.strength * f;
            p.vx += (rx / d) * push;
            p.vy += (ry / d) * push;
          }
        }

        p.x += p.vx * f;
        p.y += p.vy * f;
        p.vx *= friction;
        p.vy *= friction;
        p.age += f;
        if (p.age > p.life) Object.assign(p, newParticle());
        if (p.x < 0) p.x += width;
        else if (p.x > width) p.x -= width;
        if (p.y < 0) p.y += height;
        else if (p.y > height) p.y -= height;
      }

      const maxR = Math.hypot(width, height);
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.r += 420 * dt;
        r.strength *= Math.pow(0.97, f);
        if (r.r > maxR || r.strength < 0.02) ripples.splice(i, 1);
      }

      // Fade trails to transparent; the themed background lives in CSS,
      // so switching light/dark cross-fades instead of flashing.
      ctx.globalCompositeOperation = "destination-out";
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(0,0,0,${1 - Math.pow(1 - cur.trail, f)})`;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";

      const { colors, intensity } = theme;
      const alphaScale = cur.opacity * intensity;
      for (let ci = 0; ci < colors.length; ci++) {
        ctx.fillStyle = colors[ci];
        for (const p of particles) {
          if (p.c % colors.length !== ci) continue;
          ctx.globalAlpha = Math.max(0, (1 - Math.abs(p.age / p.life - 0.5) * 2) * alphaScale);
          ctx.fillRect(p.x, p.y, 1.6, 1.6);
        }
      }
      ctx.globalAlpha = 1;
    };

    const paintStatic = () => {
      for (let i = 0; i < 120; i++) step(1 / 60);
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); // reset, never accumulate
      const count = Math.min(
        maxParticles,
        Math.round(((width * height) / 10000) * density * (lowPower ? 0.6 : 1)),
      );
      // Keep existing particles so mobile URL-bar resizes don't "reset" the field.
      if (particles.length > count) particles.length = count;
      while (particles.length < count) particles.push(newParticle());
      if (reduced) paintStatic();
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      step(dt);
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (reduced || raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    // Section moods: the section crossing the middle of the viewport wins.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const key = (e.target as HTMLElement).dataset.flow ?? "";
          const mood = moods[key];
          if (!mood || key === currentKey) continue;
          currentKey = key;
          target = { ...mood };
          if (!reduced) addRipple(width / 2, height / 2, 2.2);
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    let scanQueued = 0;
    const scan = () => {
      scanQueued = 0;
      io.disconnect();
      document.querySelectorAll<HTMLElement>("[data-flow]").forEach((el) => io.observe(el));
    };
    const dom = new MutationObserver(() => {
      if (!scanQueued) scanQueued = requestAnimationFrame(scan);
    });
    dom.observe(document.body, { childList: true, subtree: true });

    // Theme switches (next-themes toggles the class on <html>).
    const themeObserver = new MutationObserver(() => {
      theme = readTheme();
      if (reduced) {
        ctx.clearRect(0, 0, width, height);
        paintStatic();
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme"],
    });

    const onMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };
    const onLeave = () => {
      pointer.x = -9999;
      pointer.y = -9999;
    };
    const onDown = (e: PointerEvent) => addRipple(e.clientX, e.clientY, 1.4);
    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") onLeave();
    };
    if (interactive && !reduced) {
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("pointerdown", onDown, { passive: true });
      window.addEventListener("pointerup", onUp, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
    }

    resize();
    scan();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    start();

    return () => {
      stop();
      if (scanQueued) cancelAnimationFrame(scanQueued);
      io.disconnect();
      dom.disconnect();
      themeObserver.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [enabled, moods, initialMood, density, maxParticles, interactive]);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-0 -z-10 bg-[var(--flow-bg)] transition-colors duration-500",
        className,
      )}
    >
      {enabled && <canvas ref={canvasRef} className="block h-full w-full" />}
    </div>
  );
}
