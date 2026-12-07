// Firestore document schemas (app-side shape: instants as epoch ms). Pure: shared by the client, the Next server and Cloud Functions.
// Mirrors firestore.rules — change both together.
import { z } from 'zod';

export const MAX_MONEY = 1e13 - 1;
const money = z.number().int().min(1).max(MAX_MONEY); // > 0
const money0 = z.number().int().min(0).max(MAX_MONEY); // ≥ 0
const instant = z.number().int().nonnegative();
const id = z.string().min(1).max(128);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const CATEGORY_KEYS = ['food', 'transport', 'shopping', 'bills', 'entertainment', 'health', 'education', 'personal', 'social', 'other'] as const;
export const ONBOARDING_STEPS = ['language', 'currency', 'income', 'categories', 'goal', 'notifications', 'done'] as const;

export const ProfileSchema = z.object({
  locale: z.string().min(2).max(10),
  currency: z.string().regex(/^[A-Z]{3}$/),
  timezone: z.string().min(1).max(64),
  timezoneSource: z.enum(['auto', 'manual']),
  payDay: z.number().int().min(1).max(31),
  income: money0,
  notify: z.object({ enabled: z.boolean(), dailyTime: hhmm, quietStart: hhmm, quietEnd: hhmm }),
  onboarding: z.object({ step: z.enum(ONBOARDING_STEPS), done: z.boolean() }),
  theme: z.enum(['light', 'dark', 'system']).optional(), // §18.10, mirrors next-themes' stored choice
  backgroundMotion: z.boolean().optional(), // §19.4, mirrors the local background-animation setting
  nextTickAt: instant.optional(), // server-only
  updatedAt: instant.optional(),
});
// Onboarding writes the profile step by step, so a stored profile may be partial.
export const PartialProfileSchema = ProfileSchema.partial();

export const TransactionSchema = z.object({
  kind: z.enum(['expense', 'income']),
  amount: money,
  categoryId: id,
  note: z.string().max(280).optional(),
  occurredAt: instant,
  oneTime: z.boolean(),
  source: z.enum(['manual', 'recurring']),
  recurringId: id.optional(),
  createdAt: instant,
});

export const CategorySchema = z
  .object({
    key: z.enum(CATEGORY_KEYS).optional(),
    name: z.string().min(1).max(40).optional(),
    icon: z.string().min(1).max(40),
    color: z.string().min(1).max(16),
    archived: z.boolean(),
    order: z.number().int().min(0).max(999),
  })
  .refine((c) => c.key !== undefined || c.name !== undefined, 'category needs a built-in key or a custom name');

// planArchived (goals, recurring, budgets): server-only, set when the item is over the plan limit (§16.5); read-only then.
const planArchived = z.boolean().optional();

export const BudgetSchema = z.object({ amount: money, planArchived }); // 0 = no budget = doc deleted

export const RecurringRuleSchema = z.discriminatedUnion('freq', [
  z.object({ freq: z.literal('monthly'), day: z.number().int().min(1).max(31) }),
  z.object({ freq: z.literal('weekly'), weekday: z.number().int().min(0).max(6) }),
  z.object({ freq: z.literal('yearly'), month: z.number().int().min(1).max(12), day: z.number().int().min(1).max(31) }),
]);

export const RecurringSchema = z.object({
  name: z.string().min(1).max(60),
  amount: money,
  categoryId: id,
  rule: RecurringRuleSchema,
  nextDueAt: instant,
  active: z.boolean(),
  createdAt: instant,
  planArchived,
});

export const MILESTONES = [25, 50, 75, 100] as const;

export const GoalSchema = z.object({
  name: z.string().min(1).max(60),
  icon: z.string().min(1).max(40),
  target: money,
  saved: money0,
  startingAmount: money0,
  deadline: instant.optional(),
  priority: z.number().int().min(1).max(5),
  auto: z.object({ amount: money }).optional(),
  milestonesHit: z.array(z.union([z.literal(25), z.literal(50), z.literal(75), z.literal(100)])).max(4), // server-managed after create
  completedAt: instant.optional(),
  createdAt: instant,
  planArchived,
});

export const ContributionSchema = z.object({
  goalId: id,
  amount: money,
  at: instant,
  source: z.enum(['manual', 'auto']),
});

export const AlertSchema = z.object({
  trigger: z.string().max(32),
  level: z.enum(['info', 'caution', 'alert', 'urgent', 'reminder']),
  cycleId: z.string().max(16),
  vars: z.record(z.string(), z.union([z.number(), z.string()])),
  createdAt: instant,
  readAt: instant.optional(),
  pushedAt: instant.optional(),
});

export const AiMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  intent: z.string().max(64).optional(),
  mood: z.enum(['calm', 'worried', 'alarmed', 'celebrating']).optional(),
  text: z.string().max(4000),
  locale: z.string().max(10),
  createdAt: instant,
});

export type Profile = z.infer<typeof ProfileSchema>;
export type PartialProfile = z.infer<typeof PartialProfileSchema>;
export type Transaction = z.infer<typeof TransactionSchema> & { id: string };
export type Category = z.infer<typeof CategorySchema> & { id: string };
export type Budget = z.infer<typeof BudgetSchema> & { categoryId: string };
export type RecurringRule = z.infer<typeof RecurringRuleSchema>;
export type Recurring = z.infer<typeof RecurringSchema> & { id: string };
export type Goal = z.infer<typeof GoalSchema> & { id: string };
export type Contribution = z.infer<typeof ContributionSchema> & { id: string };
export type Alert = z.infer<typeof AlertSchema> & { id: string };
export type AiMessage = z.infer<typeof AiMessageSchema> & { id: string };

/** Firestore Timestamp (client or Admin SDK, duck-typed) → epoch ms, recursively. */
export function normalize(value: unknown): unknown {
  if (value && typeof value === 'object') {
    if (typeof (value as { toMillis?: unknown }).toMillis === 'function') return (value as { toMillis(): number }).toMillis();
    if (Array.isArray(value)) return value.map(normalize);
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normalize(v)]));
  }
  return value;
}

/** Validate a raw Firestore doc at the boundary; throws ZodError with the doc path for context. */
export function parseDoc<T>(schema: z.ZodType<T>, data: unknown, path: string): T {
  const r = schema.safeParse(normalize(data));
  if (!r.success) throw new Error(`Invalid document at ${path}: ${r.error.message}`);
  return r.data;
}

/** Instant fields per collection, converted back to Timestamps on write. */
export const TIMESTAMP_FIELDS = {
  profile: ['nextTickAt', 'updatedAt'],
  transactions: ['occurredAt', 'createdAt'],
  recurring: ['nextDueAt', 'createdAt'],
  goals: ['deadline', 'completedAt', 'createdAt'],
  goalContributions: ['at'],
  alerts: ['createdAt', 'readAt', 'pushedAt'],
  aiMessages: ['createdAt'],
} as const;
