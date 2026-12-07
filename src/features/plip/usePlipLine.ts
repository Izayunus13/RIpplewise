'use client';
import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { cachedBank, loadBank, pickLine, type AiEvent } from '@/lib/ai';
import type { Snapshot } from '@/engine';
import { useCategories, useGoals, useRecurring } from '@/lib/data';
import { useCategoryLabel, useFmt } from '@/features/common';
import { resolveRefs } from './refs';

// Variant ids shown this session, so pickLine doesn't repeat itself.
const history: string[] = [];

/** True once the active locale's template bank is loaded (until then pickLine answers in English). */
export function useBankReady() {
  const locale = useLocale();
  const [ready, setReady] = useState(() => !!cachedBank(locale));
  useEffect(() => {
    let live = true;
    loadBank(locale)
      .then(() => live && setReady(true))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [locale]);
  return ready;
}

/** Template-bank line for an event (instant, offline, no LLM), with the user's own names swapped in. */
export function usePlipLine() {
  const locale = useLocale();
  const t = useTranslations('Plip');
  const { timeZone } = useFmt();
  const goals = useGoals().data;
  const recurring = useRecurring().data;
  const categories = useCategories().data;
  const catLabel = useCategoryLabel();

  return useCallback(
    (snapshot: Snapshot, event: AiEvent) => {
      const r = pickLine({ locale, snapshot, event, history, timezone: timeZone });
      history.push(r.variant);
      if (history.length > 10) history.shift();
      return resolveRefs(
        r.text,
        {
          goal: Object.fromEntries((goals ?? []).map((g) => [g.id, g.name])),
          recurring: Object.fromEntries((recurring ?? []).map((x) => [x.id, x.name])),
          category: Object.fromEntries((categories ?? []).map((c) => [c.id, catLabel(c)])),
        },
        (kind) => t(`ref.${kind === 'goal' ? 'goal' : kind === 'recurring' ? 'recurring' : 'category'}`),
      );
    },
    [locale, timeZone, goals, recurring, categories, catLabel, t],
  );
}
