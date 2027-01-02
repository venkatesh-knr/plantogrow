import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  format,
  isWeekend,
  parseISO,
  startOfWeek,
} from 'date-fns';
import { listById } from '../config';
import type { Cadence, HistoryEvent, Horizon, Item, Routine, Settings } from '../types';

export const fmt = (d: Date) => format(d, 'yyyy-MM-dd');
export const today = (now = new Date()) => fmt(now);
export const tomorrow = (now = new Date()) => fmt(addDays(now, 1));
/** the day after a yyyy-MM-dd date */
export const dayAfter = (d: string) => fmt(addDays(parseISO(d), 1));
/** The day an evening belongs to: until 4 am it is still "tonight" */
export const nightDay = (now = new Date()) => fmt(now.getHours() < 4 ? addDays(now, -1) : now);
/** From 5 pm until 4 am the day is closed on the Tonight page */
export const isEvening = (now = new Date()) => now.getHours() >= 17 || now.getHours() < 4;
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const kindOf = (item: Pick<Item, 'listId'>) => listById(item.listId).kind;
export const isRepeating = (item: Pick<Item, 'listId'>) => {
  const k = kindOf(item);
  return k === 'habit' || k === 'recurring';
};

/** Due date implied by a "When?" choice */
export function dueForHorizon(h: Horizon, now = new Date()): string | undefined {
  if (h === 'today') return today(now);
  if (h === 'tomorrow') return tomorrow(now);
  return undefined;
}

export const doneOn = (item: Item, date: string) => (item.log ?? []).includes(date);

/** Next date a recurring item is due, based on its last log */
export function nextDue(item: Item, now = new Date()): string {
  const log = [...(item.log ?? [])].sort();
  const last = log.at(-1);
  if (!last) return item.due ?? today(now);
  const base = parseISO(last);
  const step: Record<Cadence, (d: Date) => Date> = {
    daily: (d) => addDays(d, 1),
    weekdays: (d) => addDays(d, 1),
    weekends: (d) => addDays(d, 1),
    weekly: (d) => addWeeks(d, 1),
    monthly: (d) => addMonths(d, 1),
    quarterly: (d) => addMonths(d, 3),
    yearly: (d) => addYears(d, 1),
  };
  return fmt(step[item.cadence ?? 'monthly'](base));
}

/** Should this habit / recurring item show for today? */
export function isDueToday(item: Item, now = new Date()): boolean {
  if (item.status !== 'open') return false;
  const t = today(now);
  const kind = kindOf(item);
  if (doneOn(item, t)) return true; // keep showing it, checked
  if (kind === 'habit') {
    const c = item.cadence ?? 'daily';
    if (c === 'daily') return true;
    if (c === 'weekdays') return !isWeekend(now);
    if (c === 'weekends') return isWeekend(now);
    if (c === 'weekly') {
      const weekStart = fmt(startOfWeek(now, { weekStartsOn: 1 }));
      return !(item.log ?? []).some((d) => d >= weekStart);
    }
    return true;
  }
  if (kind === 'recurring') return nextDue(item, now) <= t;
  return false;
}

/** Current streak in days (or weeks for weekly habits) */
export function streak(item: Item, now = new Date()): { n: number; unit: 'day' | 'week' } {
  const log = new Set(item.log ?? []);
  const c = item.cadence ?? 'daily';
  if (c === 'weekly' || kindOf(item) === 'recurring') {
    let n = 0;
    let wk = startOfWeek(now, { weekStartsOn: 1 });
    const hasIn = (start: Date) => {
      for (let i = 0; i < 7; i++) if (log.has(fmt(addDays(start, i)))) return true;
      return false;
    };
    if (!hasIn(wk)) wk = addWeeks(wk, -1);
    while (hasIn(wk) && n < 520) {
      n++;
      wk = addWeeks(wk, -1);
    }
    return { n, unit: 'week' };
  }
  const skip = (d: Date) => (c === 'weekdays' && isWeekend(d)) || (c === 'weekends' && !isWeekend(d));
  let n = 0;
  let d = now;
  if (!log.has(fmt(d))) d = addDays(d, -1); // today not done yet doesn't break the streak
  for (let i = 0; i < 3650; i++) {
    if (skip(d)) {
      d = addDays(d, -1);
      continue;
    }
    if (!log.has(fmt(d))) break;
    n++;
    d = addDays(d, -1);
  }
  return { n, unit: 'day' };
}

/** Which routine is "now" */
export function currentRoutine(hours: Settings['routineHours'], now = new Date()): Routine {
  const h = now.getHours();
  const order: Routine[] = ['morning', 'day', 'evening', 'night'];
  for (const r of order) {
    const [a, b] = hours[r];
    if (h >= a && h < b) return r;
  }
  return 'night';
}

export const isOverdue = (item: Item, now = new Date()) =>
  item.status === 'open' && !isRepeating(item) && !!item.due && item.due < today(now);

/** Open items untouched for N+ days: candidates to decide on */
export const isStale = (item: Item, days: number, now = new Date()) =>
  item.status === 'open' &&
  !isRepeating(item) &&
  item.listId !== 'inbox' &&
  (differenceInCalendarDays(now, parseISO(item.updatedAt)) >= days || (item.snoozes ?? 0) >= 3);

/** Items planned for an earlier day that were not finished */
export const isCarriedOver = (item: Item, now = new Date()) =>
  item.status === 'open' && !!item.plannedFor && item.plannedFor < today(now);

export type Bucket = 'inbox' | 'overdue' | 'today' | 'tomorrow' | 'week' | 'month' | 'long' | 'undecided';

export const BUCKET_LABEL: Record<Bucket, string> = {
  inbox: 'Inbox',
  overdue: 'Overdue',
  today: 'Today',
  tomorrow: 'Tomorrow',
  week: 'This week',
  month: 'This month',
  long: 'Long term',
  undecided: 'Not decided',
};

/** Where an item sits in the "By time" view */
export function bucketOf(item: Item, now = new Date()): Bucket | null {
  if (item.status !== 'open' || isRepeating(item)) return null;
  if (item.listId === 'inbox') return 'inbox';
  const t = today(now);
  if (item.due) {
    if (item.due < t) return 'overdue';
    if (item.due === t) return 'today';
    if (item.due === tomorrow(now)) return 'tomorrow';
    // within 7 / 31 days counts as this week / month, also across a week or month boundary
    if (item.due <= fmt(endOfWeek(now, { weekStartsOn: 1 })) || item.due <= fmt(addDays(now, 7))) return 'week';
    if (item.due <= fmt(endOfMonth(now)) || item.due <= fmt(addDays(now, 31))) return 'month';
    return 'long';
  }
  if (item.horizon === 'today' || item.horizon === 'tomorrow') return 'week'; // date was cleared
  return item.horizon;
}

/** Things due today that are not in the Top 3 */
export const isDueToday2 = (item: Item, now = new Date()) =>
  item.status === 'open' && !isRepeating(item) && item.listId !== 'inbox' && !!item.due && item.due <= today(now);

/** Score used to suggest what to plan for today */
export function suggestionScore(item: Item, now = new Date()): number {
  if (item.status !== 'open' || isRepeating(item) || item.listId === 'inbox') return -1;
  let s = 0;
  const t = today(now);
  if (item.due && item.due < t) s += 50;
  if (item.due === t) s += 40;
  if (kindOf(item) === 'today') s += 30;
  if (item.starred) s += 25;
  if (item.horizon === 'week') s += 12;
  if (item.horizon === 'month') s += 6;
  if (item.horizon === 'long' || item.horizon === 'undecided') s -= 10;
  s += Math.min(20, (item.snoozes ?? 0) * 5);
  s += Math.min(10, differenceInCalendarDays(now, parseISO(item.createdAt)));
  return s;
}

export interface Rate {
  done: number;
  missed: number;
  rate: number; // 0..1
}

/** Follow-through: planned items finished vs. missed between two dates (inclusive) */
export function followThrough(events: HistoryEvent[], from: string, to: string): Rate {
  let done = 0;
  let missed = 0;
  for (const e of events) {
    if (e.date < from || e.date > to) continue;
    if (e.type === 'done') done++;
    // a long task that moved on its day was kept, unless it was also finished that day
    if (e.type === 'progress' && !events.some((x) => x.type === 'done' && x.itemId === e.itemId && x.date === e.date)) done++;
    if (e.type === 'missed') missed++;
  }
  const total = done + missed;
  return { done, missed, rate: total ? done / total : 0 };
}

/** Days in a row (ending today or yesterday) with at least one completion */
export function activeStreak(events: HistoryEvent[], now = new Date()): number {
  const days = new Set(events.filter((e) => e.type === 'done' || e.type === 'habit' || e.type === 'progress').map((e) => e.date));
  let d = now;
  if (!days.has(fmt(d))) d = addDays(d, -1);
  let n = 0;
  while (days.has(fmt(d))) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export const levelFor = (points: number) => {
  const level = Math.floor(points / 100) + 1;
  return { level, progress: (points % 100) / 100, toNext: 100 - (points % 100) };
};

export const greeting = (now = new Date()) => {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

/** "Mon, 21 Dec" / "Tomorrow" / "Today" */
export function niceDate(d: string, now = new Date()): string {
  if (d === today(now)) return 'Today';
  if (d === tomorrow(now)) return 'Tomorrow';
  if (d === fmt(addDays(now, -1))) return 'Yesterday';
  return format(parseISO(d), 'EEE, d MMM');
}

export const time12 = (hhmm?: string) => {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const ap = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 || 12;
  return m ? `${h12}:${String(m).padStart(2, '0')} ${ap}` : `${h12} ${ap}`;
};

export const hourLabel = (h: number) => (h === 24 ? '12 am' : time12(`${String(h).padStart(2, '0')}:00`));

export const weekStart = (now = new Date()) => fmt(startOfWeek(now, { weekStartsOn: 1 }));

/** "2 of 4" for an item's steps, or null when it has none */
export function stepProgress(item: Item): { done: number; total: number; next?: string } | null {
  const steps = item.steps ?? [];
  if (!steps.length) return null;
  return { done: steps.filter((s) => s.done).length, total: steps.length, next: steps.find((s) => !s.done)?.title };
}

/** Why an item needs a decision, in plain words */
export function staleReasons(item: Item, days: number, now = new Date()): string[] {
  const r: string[] = [];
  if ((item.snoozes ?? 0) >= 3) r.push(`Moved ${item.snoozes} times`);
  const idle = differenceInCalendarDays(now, parseISO(item.updatedAt));
  if (idle >= days) r.push(`No change for ${idle} days`);
  const age = differenceInCalendarDays(now, parseISO(item.createdAt));
  if (age >= days && !r.some((x) => x.startsWith('No change'))) r.push(`Added ${age} days ago`);
  if (!item.nextStep && !(item.steps ?? []).length) r.push('No first step yet');
  return r;
}
