'use client';
import { useSyncExternalStore, type ReactNode } from 'react';
import { ThemeProvider as NextThemesProvider } from 'next-themes';

const noop = () => () => {};
/** false on the server and during hydration, true afterwards (no effect, no extra state). */
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

/** next-themes, configured per §18.10: `.dark` class on <html>, default = OS setting, stored in localStorage. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  // Suppress CSS transitions only while the stored theme is first applied; later switches animate (switchTheme.ts).
  const hydrated = useHydrated();
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange={!hydrated}>
      {children}
    </NextThemesProvider>
  );
}
