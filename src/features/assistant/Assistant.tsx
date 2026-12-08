'use client';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { CalendarClock, Divide, SendHorizontal, ShoppingCart, Target, Wallet } from 'lucide-react';
import { canAfford, splitBill, type Snapshot } from '@/engine';
import type { AiEvent } from '@/lib/ai';
import { useAiMessages, useEngineInput, useGoals, useSnapshot } from '@/lib/data';
import { PlipView, useScene } from '@/three';
import { Button, cn, ErrorState, IconButton, LoadingBlock, TextField } from '@/ui';
import { AmountField, useAmount } from '@/features/common';
import { resolveRefs, usePlipLine } from '@/features/plip';
import { ChatError, MAX_MESSAGE, sendChat } from './api';

type Msg = { id: string; role: 'user' | 'assistant'; text: string };
type Tool = 'afford' | 'split' | null;

let seq = 0;
const nextId = () => `local-${++seq}`;

// Replies are typed out piece by piece, pausing a little after punctuation like a person would. Fixed rhythm (no random).
type Typing = { text: string; parts: string[]; n: number };
const typingDelay = (prev: string) => (/[.!?…。！？]$/.test(prev) ? 280 : /[,;:،、，]$/.test(prev) ? 120 : 28);
const pieces = (text: string) => Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (x) => x.segment);

function safeTodayEvent(s: Snapshot): AiEvent {
  const days = Math.ceil(s.cycle.remainingDays);
  const intent = s.safeRemainingToday === 0 ? 'safe.zero' : s.safeRemainingToday < s.safeToday / 3 ? 'safe.low' : 'safe.plenty';
  return { type: 'intent', intent, vars: { amount: { money: s.safeRemainingToday }, days } };
}

function runOutEvent(s: Snapshot): AiEvent {
  const r = s.runOut;
  return r.status === 'insufficient-data'
    ? { type: 'intent', intent: 'runout.insufficientData', vars: { days: r.daysOfData } }
    : r.status === 'lasts'
      ? { type: 'intent', intent: 'runout.lasts', vars: { date: { date: s.cycle.end } } }
      : { type: 'intent', intent: 'runout.runsOut', vars: { date: { date: r.date }, range: { dateRange: [r.earliest, r.latest] }, days: r.daysLeft } };
}

export function Assistant() {
  const t = useTranslations('Assistant');
  const tc = useTranslations('Common');
  const locale = useLocale();
  const history = useAiMessages();
  const snapshot = useSnapshot().data;
  const input = useEngineInput().data;
  const goals = useGoals().data;
  const line = usePlipLine();
  const setBubble = useScene((s) => s.setBubble);
  const setMood = useScene((s) => s.setMood);
  const [local, setLocal] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>(null);
  const [typing, setTyping] = useState<Typing | null>(null);
  const amount = useAmount();
  const [people, setPeople] = useState('2');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (snapshot?.mood) setMood(snapshot.mood);
  }, [snapshot?.mood, setMood]);

  const goalNames = useMemo(() => Object.fromEntries((goals ?? []).map((g) => [g.id, g.name])), [goals]);
  const resolve = (s: string) => resolveRefs(s, { goal: goalNames }, () => t('yourGoal'));

  // Stored history + this session's messages; drop local copies once the server has persisted the same text.
  const messages = useMemo(() => {
    const stored: Msg[] = (history.data ?? []).map((m) => ({ id: m.id, role: m.role, text: m.text }));
    const seen = new Set(stored.slice(-20).map((m) => `${m.role}:${m.text}`));
    return [...stored, ...local.filter((m) => !seen.has(`${m.role}:${m.text}`))];
  }, [history.data, local]);

  useEffect(() => {
    if (!typing || typing.n >= typing.parts.length) return;
    const id = window.setTimeout(() => setTyping((x) => x && { ...x, n: x.n + 1 }), typingDelay(typing.parts[typing.n - 1] ?? ''));
    return () => window.clearTimeout(id);
  }, [typing]);
  const typingNow = !!typing && typing.n < typing.parts.length;

  // braces matter: newer browsers return a Promise from scrollIntoView, and React would take it for a cleanup
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: typingNow ? 'auto' : 'smooth' });
  }, [messages.length, waiting, typing?.n, typingNow]);

  const say = (reply: string) => {
    const resolved = resolve(reply);
    setLocal((m) => [...m, { id: nextId(), role: 'assistant', text: resolved }]);
    setTyping(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? null : { text: resolved, parts: pieces(resolved), n: 0 });
    setBubble(resolved);
  };
  const replyLocal = (event: AiEvent) => {
    if (!snapshot) return say(t('notReady'));
    try {
      say(line(snapshot, event));
    } catch {
      say(t('unavailable'));
    }
  };
  const ask = (q: string) => setLocal((m) => [...m, { id: nextId(), role: 'user', text: q }]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const message = text.trim();
    if (!message || waiting) return;
    if (message.length > MAX_MESSAGE) return setNotice(t('tooLong', { max: MAX_MESSAGE }));
    setNotice(null);
    setText('');
    ask(message);
    setWaiting(true);
    try {
      const reply = await sendChat({ message, locale });
      say(reply.text);
    } catch (err) {
      const k = err instanceof ChatError ? err : new ChatError('unavailable');
      if (k.fallback) replyLocal({ type: 'intent', intent: k.kind === 'offline' ? 'error.offline' : 'error.aiUnavailable' });
      else if (k.kind === 'rate-limited') setNotice(k.retryAfter ? t('rateLimitedIn', { seconds: k.retryAfter }) : t('rateLimited'));
      else if (k.kind === 'too-long') setNotice(t('tooLong', { max: MAX_MESSAGE }));
      else setNotice(t('signInAgain'));
    } finally {
      setWaiting(false);
    }
  }

  function runTool(e: FormEvent) {
    e.preventDefault();
    if (!snapshot || !input) return;
    if (tool === 'afford') {
      if (!amount.minor) return;
      ask(t('chips.affordAsk', { amount: amount.fmt.money(amount.minor) }));
      replyLocal({ type: 'afford', result: canAfford(input, amount.minor, Date.now()) });
    } else if (tool === 'split') {
      const n = Math.floor(Number(people));
      if (!amount.minor || !(n >= 2 && n <= 50)) return;
      ask(t('chips.splitAsk', { amount: amount.fmt.money(amount.minor), people: n }));
      replyLocal({ type: 'split', total: amount.minor, shares: splitBill(amount.minor, n) });
    }
    setTool(null);
    amount.setText('');
  }

  const chips = [
    { key: 'afford', icon: ShoppingCart, run: () => setTool('afford') },
    { key: 'safe', icon: Wallet, run: () => snapshot && (ask(t('chips.safe')), replyLocal(safeTodayEvent(snapshot))) },
    { key: 'runout', icon: CalendarClock, run: () => snapshot && (ask(t('chips.runout')), replyLocal(runOutEvent(snapshot))) },
    {
      key: 'goal',
      icon: Target,
      run: () => (ask(t('chips.goal')), goals?.[0] ? replyLocal({ type: 'goal', goalId: goals[0].id }) : say(t('noGoals'))),
    },
    { key: 'split', icon: Divide, run: () => setTool('split') },
  ] as const;

  return (
    <div className="mx-auto flex h-[calc(100dvh-180px-env(safe-area-inset-bottom))] max-w-3xl flex-col lg:h-[calc(100dvh-80px)]">
      <header className="flex items-center gap-3 pb-3">
        <PlipView size="lg" className="size-20 shrink-0 sm:size-28" />
        <div>
          <h1 className="text-2xl font-extrabold tracking-[-0.02em]">{t('title')}</h1>
          <p className="text-ink-2">{t('subtitle')}</p>
        </div>
      </header>

      <div className="glass min-h-0 flex-1 overflow-y-auto rounded-lg p-4" role="log" aria-live="polite" aria-label={t('log')}>
        {history.loading ? (
          <LoadingBlock label={tc('loading')} rows={2} />
        ) : history.error ? (
          <ErrorState title={tc('loadError')} body={history.error.message} />
        ) : !messages.length ? (
          <p className="py-6 text-center text-ink-2">{t('empty')}</p>
        ) : (
          <ul className="grid gap-3">
            {messages.map((m, i) => (
              <li key={m.id} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                <p
                  className={cn(
                    'max-w-[85%] rounded-[18px] px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap',
                    m.role === 'user' ? 'rounded-ee-md bg-aqua/15 text-ink' : 'rounded-es-md border border-violet/35 bg-violet/14',
                  )}
                >
                  <span className="sr-only">{m.role === 'user' ? t('you') : t('plip')}: </span>
                  {m.role === 'assistant' ? <Reply text={resolve(m.text)} typing={i === messages.length - 1 && typingNow ? typing : null} /> : m.text}
                </p>
              </li>
            ))}
          </ul>
        )}
        {waiting && (
          <p className="mt-3 inline-flex items-center gap-1 rounded-[18px] border border-violet/35 bg-violet/14 px-4 py-3" role="status">
            <span className="sr-only">{t('typing')}</span>
            {[0, 1, 2].map((i) => (
              <span key={i} className="size-2 rounded-full bg-violet motion-safe:animate-bounce" style={{ animationDelay: `${i * 120}ms` }} aria-hidden />
            ))}
          </p>
        )}
        <div ref={endRef} />
      </div>

      <div className="flex gap-2 overflow-x-auto py-3" role="toolbar" aria-label={t('quick')}>
        {chips.map(({ key, icon: Icon, run }) => (
          <button
            key={key}
            type="button"
            onClick={run}
            disabled={!snapshot || waiting}
            aria-pressed={tool === key || undefined}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-line bg-glass px-4 text-sm font-semibold text-ink-2 transition-colors duration-200 hover:border-highlight hover:text-ink disabled:opacity-50 aria-pressed:border-aqua aria-pressed:text-ink"
          >
            <Icon className="size-4" strokeWidth={1.75} aria-hidden />
            {t(`chips.${key}Label`)}
          </button>
        ))}
      </div>

      {tool && (
        <form onSubmit={runTool} className="glass mb-3 grid gap-3 rounded-lg p-4 sm:grid-cols-[1fr_auto_auto] sm:items-end" aria-label={t(`chips.${tool}Label`)}>
          <AmountField label={tool === 'afford' ? t('chips.affordAmount') : t('chips.splitTotal')} amount={amount} autoFocus />
          {tool === 'split' && (
            <TextField label={t('chips.people')} type="number" inputMode="numeric" min={2} max={50} value={people} onChange={(e) => setPeople(e.target.value)} className="w-24" />
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setTool(null)}>
              {tc('cancel')}
            </Button>
            <Button type="submit">{t('chips.run')}</Button>
          </div>
        </form>
      )}

      {notice && (
        <p role="alert" className="mb-2 rounded-sm bg-caution-tint px-3 py-2 text-sm">
          {notice}
        </p>
      )}

      <form onSubmit={submit} className="flex items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">{t('inputLabel')}</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            rows={1}
            maxLength={MAX_MESSAGE}
            placeholder={t('placeholder')}
            className="block max-h-36 min-h-12 w-full resize-none rounded-md border border-line bg-abyss/60 px-4 py-3 text-base text-ink placeholder:text-muted [field-sizing:content] hover:border-highlight focus-visible:border-aqua"
          />
        </label>
        <IconButton type="submit" label={t('send')} disabled={!text.trim() || waiting} className="size-12 bg-[image:var(--rw-gradient-primary)] text-on-primary hover:text-on-primary disabled:opacity-50">
          <SendHorizontal className="size-5 rtl:-scale-x-100" strokeWidth={2} />
        </IconButton>
      </form>
    </div>
  );
}

/** Screen readers get the whole reply at once; the eye sees it being typed, with a blinking caret. */
function Reply({ text, typing }: { text: string; typing: Typing | null }) {
  const live = typing?.text === text;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {live ? typing.parts.slice(0, typing.n).join('') : text}
        {live && <span className="ms-0.5 inline-block h-[1.05em] w-[2px] translate-y-[3px] animate-pulse rounded-full bg-violet" />}
      </span>
    </>
  );
}
