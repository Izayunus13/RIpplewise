'use client';
import { useSyncExternalStore } from 'react';

// "Background animation" (PROMPT §19.4): stored next to the theme choice — localStorage here, mirrored to the
// profile by the shell's ThemeSync. Default on; the flow field itself goes static under prefers-reduced-motion.
const KEY = 'rw-bg-motion';
const EVENT = 'rw-bg-motion';

const read = () => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
};
const subscribe = (cb: () => void) => {
  window.addEventListener('storage', cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener('storage', cb);
    window.removeEventListener(EVENT, cb);
  };
};

export function setBackgroundMotion(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // private mode: the setting lasts for this page only
  }
  window.dispatchEvent(new Event(EVENT));
}

/** The user's background-animation setting (true on the server and during hydration). */
export const useBackgroundMotion = () => useSyncExternalStore(subscribe, read, () => true);
