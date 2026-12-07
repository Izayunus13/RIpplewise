export type ThemeChoice = 'light' | 'dark' | 'system';

/**
 * Applies a theme with the §18.10 motion: a circular reveal from `origin` (View Transitions API), a 300 ms color
 * cross-fade where that API is missing, and an instant swap under prefers-reduced-motion.
 * The class is set here synchronously because next-themes applies it in an effect, after the snapshot is taken.
 */
export function switchTheme(next: ThemeChoice, setTheme: (t: string) => void, origin?: Element | null) {
  const root = document.documentElement;
  const dark = next === 'dark' || (next === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const apply = () => {
    root.classList.toggle('dark', dark);
    root.classList.toggle('light', !dark);
    root.style.colorScheme = dark ? 'dark' : 'light';
    setTheme(next);
  };
  if (root.classList.contains('dark') === dark || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();

  if (!('startViewTransition' in document)) {
    root.dataset.themeSwitch = 'fade';
    apply();
    setTimeout(() => delete root.dataset.themeSwitch, 320);
    return;
  }

  root.dataset.themeSwitch = 'reveal';
  const vt = document.startViewTransition(apply);
  vt.ready
    .then(() => {
      const r = origin?.getBoundingClientRect();
      const x = r ? r.left + r.width / 2 : innerWidth / 2;
      const y = r ? r.top + r.height / 2 : 0;
      const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
        { duration: 520, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    })
    .catch(() => {}); // skipped transition (e.g. tab hidden): the theme is still applied
  vt.finished.finally(() => delete root.dataset.themeSwitch);
}
