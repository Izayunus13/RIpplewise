// Ripplewise AI intent catalog + deterministic selection (engine result → intent + vars).
// The AI never computes: every number here comes from the engine Snapshot or the event.
import type { AffordResult, Instant, Money, Mood, Snapshot, Trigger } from '@/engine/types';

// intent → placeholders it may use. String vars arrive PRE-FORMATTED ({amount}, {date}, {category}, {goal}, …);
// {days}, {people}, {percent} are numbers (plural/number args).
export const INTENTS = {
  'greeting.morning': ['amount'],
  'greeting.afternoon': ['amount'],
  'greeting.evening': ['amount'],
  'greeting.night': ['amount'],
  'greeting.return': ['days'],
  'checkin.daily': [],
  'checkin.nothingLogged': [],
  'expense.logged': ['amount', 'category', 'left'],
  'expense.loggedLarge': ['amount', 'category', 'left'],
  'expense.loggedOneTime': ['amount', 'category'],
  'expense.firstEver': ['amount'],
  'income.logged': ['amount'],
  'safe.plenty': ['amount', 'days'],
  'safe.low': ['amount', 'days'],
  'safe.zero': ['days'],
  'runout.lasts': ['date'],
  'runout.runsOut': ['date', 'range', 'days'],
  'runout.insufficientData': ['days'],
  'category.50': ['category', 'left'],
  'category.80': ['category', 'left'],
  'category.100': ['category', 'over'],
  'income.80': ['left', 'days'],
  'income.over': ['over'],
  'pace.warning': ['date', 'days'],
  'pace.urgent': ['date', 'days'],
  'goal.created': ['goal', 'target'],
  'goal.onTrack': ['goal', 'perDay', 'date'],
  'goal.tight': ['goal', 'perDay', 'date'],
  'goal.notRealistic': ['goal', 'perDay', 'date'],
  'goal.done': ['goal'],
  'goal.noDeadline': ['goal', 'date'],
  'goal.milestone25': ['goal', 'left'],
  'goal.milestone50': ['goal', 'left'],
  'goal.milestone75': ['goal', 'left'],
  'goal.milestone100': ['goal'],
  'goal.atRisk': ['goal', 'date', 'perDay'],
  'goal.contribution': ['goal', 'amount', 'percent'],
  'recurring.dueTomorrow': ['name', 'amount'],
  'recurring.autoLogged': ['name', 'amount'],
  'afford.yes': ['amount', 'left'],
  'afford.tight': ['amount', 'left'],
  'afford.no': ['amount', 'short'],
  'split.result': ['total', 'people', 'each'],
  'summary.weekly': ['spent', 'category', 'amount'],
  'summary.weeklyBetter': ['percent', 'spent'],
  'summary.weeklyWorse': ['percent', 'spent'],
  'summary.monthly': ['spent', 'saved', 'category'],
  'tip.general': [],
  'tip.food': [],
  'tip.transport': [],
  'tip.subscriptions': [],
  'tip.impulse': [],
  'encourage.streak': ['days'],
  'encourage.general': [],
  'encourage.underBudget': ['category'],
  'error.offline': [],
  'error.aiUnavailable': [],
  'error.invalidAmount': [],
  'error.notUnderstood': [],
  'onboarding.welcome': [],
  'onboarding.language': [],
  'onboarding.currency': [],
  'onboarding.income': [],
  'onboarding.budgets': [],
  'onboarding.goal': [],
  'onboarding.done': [],
  'notifications.ask': [],
  'notifications.enabled': [],
  'notifications.denied': [],
  'quietHours.set': ['start', 'end'],
  'reminder.daily': [],
} as const satisfies Record<string, readonly string[]>;

export type IntentId = keyof typeof INTENTS;
export const INTENT_IDS = Object.keys(INTENTS) as IntentId[];

export type BankMood = 'calm' | 'caution' | 'alert';
export const BANK_MOODS: readonly BankMood[] = ['calm', 'caution', 'alert'];

// Intents that can be sent as push notifications; each needs a `titles` entry in every bank.
export const PUSH_INTENTS = [
  'category.50', 'category.80', 'category.100', 'income.80', 'income.over', 'pace.warning', 'pace.urgent',
  'goal.atRisk', 'goal.milestone25', 'goal.milestone50', 'goal.milestone75', 'goal.milestone100',
  'recurring.dueTomorrow', 'recurring.autoLogged', 'reminder.daily',
] as const satisfies readonly IntentId[];

// Built-in category keys (DECISIONS D9); labels live in each bank so Node (Functions) can name them too.
export const BUILT_IN_CATEGORIES = [
  'food', 'transport', 'shopping', 'bills', 'entertainment', 'health', 'education', 'personal', 'social', 'other',
] as const;

export type VarValue =
  | string
  | number
  | { money: Money }
  | { date: Instant }
  | { dateRange: [Instant, Instant] }
  | { category: string }
  | { goal: string }
  | { recurring: string };

export interface Selection {
  intent: IntentId;
  vars: Record<string, VarValue>;
}

export type AiEvent =
  | { type: 'open'; hour: number; daysAway?: number } // dashboard / Plip bubble
  | { type: 'expense'; amount: Money; categoryId: string; oneTime?: boolean; first?: boolean }
  | { type: 'income'; amount: Money }
  | { type: 'trigger'; trigger: Trigger }
  | { type: 'goal'; goalId: string; created?: boolean; target?: Money }
  | { type: 'contribution'; goalId: string; amount: Money }
  | { type: 'afford'; result: AffordResult }
  | { type: 'split'; total: Money; shares: Money[] }
  | { type: 'summary'; period: 'week'; spent: Money; topCategoryId?: string; topAmount?: Money; changePct?: number }
  | { type: 'summary'; period: 'month'; spent: Money; saved: Money; topCategoryId?: string }
  | { type: 'streak'; days: number }
  | { type: 'intent'; intent: IntentId; vars?: Record<string, VarValue> };

const DAY = 86_400_000;
const MOOD: Record<Mood, BankMood> = { calm: 'calm', celebrating: 'calm', worried: 'caution', alarmed: 'alert' };

export const selectMood = (s: Snapshot): BankMood => MOOD[s.mood];

const money = (v: Money) => ({ money: v });
const pick = (intent: IntentId, vars: Record<string, VarValue> = {}): Selection => ({ intent, vars });
const fallback = pick('encourage.general');

function greeting(hour: number, s: Snapshot): Selection {
  const intent: IntentId =
    hour >= 5 && hour < 12 ? 'greeting.morning' : hour < 17 && hour >= 12 ? 'greeting.afternoon' : hour >= 17 && hour < 22 ? 'greeting.evening' : 'greeting.night';
  return pick(intent, { amount: money(s.safeRemainingToday) });
}

function runsOut(s: Snapshot): Selection | null {
  if (s.runOut.status !== 'runs-out') return null;
  const { date, earliest, latest, daysLeft } = s.runOut;
  return daysLeft < 3
    ? pick('pace.urgent', { date: { date }, days: daysLeft })
    : pick('runout.runsOut', { date: { date }, range: { dateRange: [earliest, latest] }, days: daysLeft });
}

function goalSelection(s: Snapshot, goalId: string, target?: Money, created?: boolean): Selection {
  const g = s.goals.find((x) => x.goalId === goalId);
  const goal = { goal: goalId };
  if (created && target !== undefined) return pick('goal.created', { goal, target: money(target) });
  if (!g) return fallback;
  const date = g.projectedDate;
  switch (g.feasibility) {
    case 'done':
      return pick('goal.done', { goal });
    case 'not-realistic': {
      const d = g.suggestion?.deadline ?? date;
      return d === undefined ? fallback : pick('goal.notRealistic', { goal, perDay: money(g.suggestion?.perDay ?? g.perDay), date: { date: d } });
    }
    case 'no-deadline':
      return date === undefined ? fallback : pick('goal.noDeadline', { goal, date: { date } });
    default:
      return date === undefined
        ? fallback
        : pick(g.feasibility === 'tight' ? 'goal.tight' : 'goal.onTrack', { goal, perDay: money(g.perDay), date: { date } });
  }
}

/**
 * Trigger → intent. Amounts come from trigger.vars (the numbers when it fired, see engine snapshot.ts);
 * the snapshot only fills what vars lack (days to payday, goal remaining). Without one, those intents
 * fall back to a generic line; daily-reminder, recurring-due, category, over-income and urgent pace need none.
 */
export function selectTrigger(t: Trigger, s?: Snapshot): Selection {
  const id = t.subjectId ?? '';
  const v = (k: string) => Number(t.vars[k]); // NaN when absent
  const ok = (...xs: number[]) => xs.every(Number.isFinite);
  const daysToPayday = s ? Math.ceil(s.cycle.remainingDays) : NaN;
  switch (t.kind) {
    case 'category': {
      const [spent, budget] = [v('spent'), v('budget')];
      if (!ok(spent, budget)) return fallback;
      const category = { category: id };
      if (t.level === 'alert') return pick('category.100', { category, over: money(Math.max(0, spent - budget)) });
      return pick(t.level === 'caution' ? 'category.80' : 'category.50', { category, left: money(Math.max(0, budget - spent)) });
    }
    case 'income-80': {
      const left = v('income') - v('spent');
      return ok(left, daysToPayday) ? pick('income.80', { left: money(Math.max(0, left)), days: daysToPayday }) : fallback;
    }
    case 'over-income':
      return ok(v('over')) ? pick('income.over', { over: money(v('over')) }) : fallback;
    case 'pace': {
      const date = v('date');
      if (!ok(date)) return fallback;
      if (t.level === 'urgent') return ok(v('daysLeft')) ? pick('pace.urgent', { date: { date }, days: v('daysLeft') }) : fallback;
      return s ? pick('pace.warning', { date: { date }, days: Math.max(1, Math.round((s.cycle.end - date) / DAY)) }) : fallback;
    }
    case 'goal-at-risk': {
      const date = Number.isFinite(v('projectedDate')) ? v('projectedDate') : s?.goals.find((x) => x.goalId === id)?.suggestion?.deadline;
      return date !== undefined && ok(v('perDay')) ? pick('goal.atRisk', { goal: { goal: id }, date: { date }, perDay: money(v('perDay')) }) : fallback;
    }
    case 'milestone': {
      const g = s?.goals.find((x) => x.goalId === id);
      const raw = ok(v('milestone')) ? v('milestone') : Math.floor((g?.progress ?? 0) * 4) * 25;
      const m = raw >= 100 ? 100 : raw >= 75 ? 75 : raw >= 50 ? 50 : 25;
      const goal = { goal: id };
      if (m === 100) return pick('goal.milestone100', { goal });
      return g ? pick(`goal.milestone${m}` as IntentId, { goal, left: money(g.remaining) }) : fallback;
    }
    case 'recurring-due':
      return ok(v('amount')) ? pick('recurring.dueTomorrow', { name: { recurring: id }, amount: money(v('amount')) }) : fallback; // minor units
    case 'daily-reminder':
      return pick('reminder.daily');
  }
}

export function selectIntent(s: Snapshot, e: AiEvent): Selection {
  switch (e.type) {
    case 'open': {
      if ((e.daysAway ?? 0) >= 3) return pick('greeting.return', { days: e.daysAway ?? 3 });
      if (s.balance < 0) return pick('income.over', { over: money(-s.balance) });
      const r = runsOut(s);
      if (r) return r;
      const cat = s.triggers.find((t) => t.kind === 'category' && t.level === 'alert');
      if (cat) return selectTrigger(cat, s);
      if (s.runOut.status === 'insufficient-data') return pick('runout.insufficientData', { days: s.runOut.daysOfData });
      if (s.safeRemainingToday === 0) return pick('safe.zero', { days: Math.ceil(s.cycle.remainingDays) });
      return greeting(e.hour, s);
    }
    case 'expense': {
      const vars = { amount: money(e.amount), category: { category: e.categoryId } };
      if (e.first) return pick('expense.firstEver', { amount: vars.amount });
      if (e.oneTime) return pick('expense.loggedOneTime', vars);
      const large = e.amount > Math.max(s.safeToday, 2 * s.rate.blended);
      return pick(large ? 'expense.loggedLarge' : 'expense.logged', { ...vars, left: money(s.safeRemainingToday) });
    }
    case 'income':
      return pick('income.logged', { amount: money(e.amount) });
    case 'trigger':
      return selectTrigger(e.trigger, s);
    case 'goal':
      return goalSelection(s, e.goalId, e.target, e.created);
    case 'contribution': {
      const g = s.goals.find((x) => x.goalId === e.goalId);
      return pick('goal.contribution', { goal: { goal: e.goalId }, amount: money(e.amount), percent: Math.round((g?.progress ?? 0) * 100) });
    }
    case 'afford': {
      const r = e.result;
      if (!r.ok) return pick('afford.no', { amount: money(r.amount), short: money(r.shortfall) });
      const tight = r.safeRemainingAfter < 0.2 * s.safeToday;
      return pick(tight ? 'afford.tight' : 'afford.yes', { amount: money(r.amount), left: money(r.safeRemainingAfter) });
    }
    case 'split':
      return pick('split.result', { total: money(e.total), people: e.shares.length, each: money(Math.max(0, ...e.shares)) });
    case 'summary': {
      if (e.period === 'month') {
        return e.topCategoryId
          ? pick('summary.monthly', { spent: money(e.spent), saved: money(e.saved), category: { category: e.topCategoryId } })
          : fallback;
      }
      if (e.changePct !== undefined && Math.abs(e.changePct) >= 5) {
        return pick(e.changePct < 0 ? 'summary.weeklyBetter' : 'summary.weeklyWorse', { percent: Math.round(Math.abs(e.changePct)), spent: money(e.spent) });
      }
      return e.topCategoryId
        ? pick('summary.weekly', { spent: money(e.spent), category: { category: e.topCategoryId }, amount: money(e.topAmount ?? 0) })
        : fallback;
    }
    case 'streak':
      return pick('encourage.streak', { days: e.days });
    case 'intent':
      return pick(e.intent, e.vars);
  }
}
