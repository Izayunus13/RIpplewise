import { z } from 'zod';
import { BUILT_IN_CATEGORIES } from './intents';

const lines = z.array(z.string().min(1));

export const BankSchema = z.object({
  version: z.number().int().positive(),
  locale: z.string().min(2),
  needsReview: z.boolean(),
  labels: z.object({
    goal: z.string().min(1), // used when the UI gives no goal name
    recurring: z.string().min(1),
    categories: z.object(Object.fromEntries(BUILT_IN_CATEGORIES.map((k) => [k, z.string().min(1)])) as Record<(typeof BUILT_IN_CATEGORIES)[number], z.ZodString>),
  }),
  titles: z.record(z.string(), z.string().min(1)), // push titles, keyed by PUSH_INTENTS
  intents: z.record(z.string(), z.object({ calm: lines, caution: lines, alert: lines })),
});

export type Bank = z.infer<typeof BankSchema>;

// C1 (DECISIONS.md): full set for the source language and Indonesian, 2 variants elsewhere.
export const requiredVariants = (locale: string) => (locale === 'en' || locale === 'id' ? 6 : 2);
