'use client';
import { useEffect, useRef } from 'react';
import { useTheme } from 'next-themes';
import { saveProfile, useProfile } from '@/lib/data';
import { setBackgroundMotion, useBackgroundMotion, type ThemeChoice } from '@/features/theme';

/**
 * Keeps users/{uid}.theme and the local next-themes choice in step (§18.10), and likewise .backgroundMotion (§19.4). On the first profile snapshot of a
 * session the stored theme wins (so it follows the user to a new device); after that, local changes are saved.
 */
export function ThemeSync() {
  const { theme, setTheme } = useTheme();
  const profile = useProfile();
  const remote = profile.data?.theme;
  const loaded = !!profile.data;
  const synced = useRef(false);

  useEffect(() => {
    if (!loaded || !theme) return;
    if (!synced.current) {
      synced.current = true;
      if (remote && remote !== theme) return setTheme(remote);
    }
    if (remote !== theme) saveProfile({ theme: theme as ThemeChoice }).catch(() => {}); // retried on the next change
  }, [loaded, remote, theme, setTheme]);

  const motion = useBackgroundMotion();
  const remoteMotion = profile.data?.backgroundMotion;
  const motionSynced = useRef(false);
  useEffect(() => {
    if (!loaded) return;
    if (!motionSynced.current) {
      motionSynced.current = true;
      if (remoteMotion !== undefined && remoteMotion !== motion) return setBackgroundMotion(remoteMotion);
    }
    if (remoteMotion !== motion) saveProfile({ backgroundMotion: motion }).catch(() => {}); // retried on the next change
  }, [loaded, remoteMotion, motion]);

  return null;
}
