'use client';
import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { PlipView, useScene, type PlipSize } from '@/three';
import type { Snapshot } from '@/engine';
import { cn, SpeechBubble } from '@/ui';
import { useFmt } from '@/features/common';
import { useBankReady, usePlipLine } from './usePlipLine';

const hourIn = (now: number, timeZone: string) => Number(new Intl.DateTimeFormat('en', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(now));

/**
 * Plip + speech bubble. Pushes the engine mood and the greeting line into the scene store; the bubble text is a
 * polite live region, so screen readers hear every new line (the 3D Plip itself is decorative).
 */
export function PlipCard({ snapshot, size = 'md', className }: { snapshot: Snapshot | null | undefined; size?: PlipSize; className?: string }) {
  const t = useTranslations('Plip');
  const line = usePlipLine();
  const bankReady = useBankReady();
  const { bubble, setBubble, setMood } = useScene();
  const mood = snapshot?.mood;
  const { timeZone } = useFmt();
  const hour = snapshot ? hourIn(snapshot.now, timeZone) : 0;

  useEffect(() => {
    if (mood) setMood(mood);
  }, [mood, setMood]);

  // Greeting once per mood/hour change (not every minute tick), unless an action already set a line.
  useEffect(() => {
    if (!snapshot) return;
    try {
      setBubble(line(snapshot, { type: 'open', hour }));
    } catch {
      setBubble(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-greet only when mood, hour or the locale's bank changes
  }, [mood, hour, bankReady]);

  return (
    <div className={cn('flex items-center gap-4', className)}>
      <PlipView size={size} className={size === 'lg' ? 'size-40 shrink-0 sm:size-48' : 'size-36 shrink-0 sm:size-44 lg:size-52'} />
      <SpeechBubble className="min-w-0 flex-1">
        <span className="sr-only">{t('says')} </span>
        <span role="status" aria-live="polite">
          {bubble ?? t('hello')}
        </span>
      </SpeechBubble>
    </div>
  );
}
