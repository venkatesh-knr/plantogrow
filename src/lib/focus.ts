import { addDays, startOfWeek } from 'date-fns';
import { create } from 'zustand';
import { useStore } from '../store';
import type { HistoryEvent } from '../types';
import { fmt, today } from './logic';
import { cancelFocusEnd, scheduleFocusEnd } from './native';

export type FocusMode = 'pomo' | 'stopwatch';
export type FocusPhase = 'idle' | 'focus' | 'break' | 'done';

export const FOCUS_CHOICES = [15, 25, 45, 60];
export const BREAK_MIN = 5;

interface Session {
  mode: FocusMode;
  phase: FocusPhase;
  itemId?: string;
  minutes: number;
  /** when the current focus or break started (ms) */
  startedAt?: number;
  /** set while paused */
  pausedAt?: number;
  /** total paused time in the current phase (ms) */
  pausedMs: number;
  /** focus sessions finished since the screen was opened */
  round: number;
  /** minutes of the session that just finished (for the "done" screen) */
  lastMinutes?: number;
}

interface FocusState extends Session {
  setItem: (id?: string) => void;
  setMode: (m: FocusMode) => void;
  setMinutes: (n: number) => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  /** pomo: finish now (counts what was done); stopwatch: stop and save */
  finish: () => Promise<void>;
  startBreak: () => void;
  reset: () => void;
  /** called every second: completes a pomo or a break that has run out */
  tick: () => Promise<void>;
}

const KEY = 'ptg-focus';
const initial: Session = { mode: 'pomo', phase: 'idle', minutes: 25, pausedMs: 0, round: 0 };

function restore(): Session {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...initial, ...JSON.parse(raw) };
  } catch {
    /* storage blocked */
  }
  return initial;
}

/** Elapsed time of the current phase, without pauses */
export const elapsedMs = (s: Pick<Session, 'startedAt' | 'pausedAt' | 'pausedMs'>, now = Date.now()) =>
  s.startedAt ? Math.max(0, (s.pausedAt ?? now) - s.startedAt - s.pausedMs) : 0;

export const phaseLengthMs = (s: Pick<Session, 'phase' | 'minutes'>) => (s.phase === 'break' ? BREAK_MIN : s.minutes) * 60_000;

const alertMode = () => useStore.getState().settings.focusAlert ?? 'loud';
const itemTitle = (id?: string) => (id ? useStore.getState().items.find((i) => i.id === id)?.title : undefined);

export const useFocus = create<FocusState>((set, get) => {
  const save = () => {
    const { mode, phase, itemId, minutes, startedAt, pausedAt, pausedMs, round, lastMinutes } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ mode, phase, itemId, minutes, startedAt, pausedAt, pausedMs, round, lastMinutes }));
    } catch {
      /* storage blocked */
    }
  };
  const update = (p: Partial<Session>) => {
    set(p);
    save();
  };
  /** (re)arm the phone alarm for the end of the running pomo or break */
  const arm = () => {
    const s = get();
    if (s.mode !== 'pomo' || !s.startedAt || s.pausedAt || (s.phase !== 'focus' && s.phase !== 'break')) return void cancelFocusEnd();
    const end = Date.now() + (phaseLengthMs(s) - elapsedMs(s));
    const title = s.phase === 'break' ? 'Break over' : `${s.minutes} minutes done`;
    const body = s.phase === 'break' ? 'Ready for the next focus session?' : (itemTitle(s.itemId) ?? 'Focus session finished');
    void scheduleFocusEnd(end, title, body, alertMode());
  };
  const complete = async (minutes: number) => {
    const s = get();
    await useStore.getState().logFocus(minutes, s.itemId);
    void cancelFocusEnd();
    update({ phase: 'done', startedAt: undefined, pausedAt: undefined, pausedMs: 0, round: s.round + 1, lastMinutes: Math.round(minutes) });
  };

  return {
    ...restore(),
    setItem: (itemId) => update({ itemId }),
    setMode: (mode) => {
      if (get().phase === 'focus' || get().phase === 'break') return;
      update({ mode, phase: 'idle' });
    },
    setMinutes: (minutes) => {
      if (get().phase === 'focus') return;
      update({ minutes });
    },
    start: () => {
      update({ phase: 'focus', startedAt: Date.now(), pausedAt: undefined, pausedMs: 0 });
      arm();
    },
    pause: () => {
      if (!get().startedAt || get().pausedAt) return;
      update({ pausedAt: Date.now() });
      void cancelFocusEnd();
    },
    resume: () => {
      const s = get();
      if (!s.pausedAt) return;
      update({ pausedMs: s.pausedMs + (Date.now() - s.pausedAt), pausedAt: undefined });
      arm();
    },
    finish: async () => {
      const s = get();
      if (s.phase === 'break') return get().reset();
      if (s.phase !== 'focus') return;
      const mins = elapsedMs(s) / 60_000;
      if (mins < 1) return get().reset();
      await complete(mins);
    },
    startBreak: () => {
      update({ phase: 'break', startedAt: Date.now(), pausedAt: undefined, pausedMs: 0 });
      arm();
    },
    reset: () => {
      void cancelFocusEnd();
      update({ phase: 'idle', startedAt: undefined, pausedAt: undefined, pausedMs: 0 });
    },
    tick: async () => {
      const s = get();
      if (s.mode !== 'pomo' || !s.startedAt || s.pausedAt) return;
      if (elapsedMs(s) < phaseLengthMs(s)) return;
      if (s.phase === 'focus') await complete(s.minutes);
      else if (s.phase === 'break') update({ phase: 'idle', startedAt: undefined, pausedMs: 0 });
    },
  };
});

/** Minutes focused per day of the week containing `now` (Mon..Sun) */
export function focusWeek(events: HistoryEvent[], now = new Date()): { date: string; minutes: number }[] {
  const start = startOfWeek(now, { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, k) => {
    const date = fmt(addDays(start, k));
    return { date, minutes: focusMinutesOn(events, date) };
  });
}

export const focusMinutesOn = (events: HistoryEvent[], date: string) =>
  events.reduce((n, e) => (e.type === 'focus' && e.date === date ? n + (e.minutes ?? 0) : n), 0);

export const todaysSessions = (events: HistoryEvent[]) => events.filter((e) => e.type === 'focus' && e.date === today()).reverse();

export const fmtMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);
