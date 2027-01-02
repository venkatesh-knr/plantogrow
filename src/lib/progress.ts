import { differenceInCalendarDays, parseISO } from 'date-fns';
import { listById } from '../config';
import type { Item, TrackKind, WorkDay } from '../types';
import { isRepeating, today } from './logic';

/** Tasks that take more than a day: how far they are, and what was done on which day */

const readList = (i: Pick<Item, 'listId'>) => listById(i.listId).area === 'read';
const num = (v: unknown) => Math.max(0, Number(v) || 0);

export interface Count {
  done: number;
  total: number;
  unit: string;
}

/** Books keep their pages in the list's own fields, so both places show the same number */
export function countOf(i: Item): Count {
  if (readList(i)) return { done: num(i.extra?.page), total: num(i.extra?.pages), unit: 'pages' };
  return { done: num(i.count?.done), total: num(i.count?.total), unit: i.count?.unit ?? '' };
}

export function countPatch(i: Item, c: Count): Partial<Item> {
  if (!readList(i)) return { count: c };
  const extra = { ...(i.extra ?? {}), page: c.done, pages: c.total };
  return { extra };
}

/** How a task is tracked. Tasks with steps, and books with pages, get a bar by themselves. */
export function trackOf(i: Item): TrackKind | undefined {
  if (isRepeating(i) || i.track === 'off') return undefined;
  if (i.track) return i.track;
  if (i.steps?.length) return 'steps';
  if (readList(i) && num(i.extra?.pages)) return 'count';
  return undefined;
}
export const isLong = (i: Item) => !!trackOf(i);

/** 0 to 100. Only really finished parts give 100: 199 of 200 pages is 99. */
export function pctOf(i: Item): number {
  const share = (done: number, total: number) => (!total ? 0 : done >= total ? 100 : Math.min(99, Math.round((done / total) * 100)));
  switch (trackOf(i)) {
    case 'percent':
      return Math.min(100, Math.round(num(i.pct)));
    case 'steps':
      return share((i.steps ?? []).filter((s) => s.done).length, i.steps?.length ?? 0);
    case 'count': {
      const c = countOf(i);
      return share(c.done, c.total);
    }
    default:
      return 0;
  }
}

const amount = (i: Item) => {
  const k = trackOf(i);
  return k === 'steps' ? (i.steps ?? []).filter((s) => s.done).length : k === 'count' ? countOf(i).done : pctOf(i);
};

/** "3 of 6 steps", "190 of 320 pages"; nothing for a plain percentage */
export function trackText(i: Item): string {
  const k = trackOf(i);
  if (k === 'steps') return `${(i.steps ?? []).filter((s) => s.done).length} of ${i.steps?.length ?? 0} steps`;
  if (k === 'count') {
    const c = countOf(i);
    return c.total ? `${c.done} of ${c.total}${c.unit ? ` ${c.unit}` : ''}` : '';
  }
  return '';
}

export const lastWorked = (i: Item) => i.work?.at(-1)?.date;
export const workOn = (i: Item, date: string) => i.work?.find((w) => w.date === date);
export const gainOn = (i: Item, date: string) => {
  const w = workOn(i, date);
  return w ? Math.max(0, w.to - w.from) : 0;
};

export const QUIET_DAYS = 10;
/** Days since it last moved (or since it was added) */
export const quietFor = (i: Item, now = new Date()) => differenceInCalendarDays(now, parseISO(lastWorked(i) ?? i.createdAt));

/** Counted for its day: it moved, even though it is not finished */
export const wonDay = (i: Item, date: string) => i.status === 'open' && isLong(i) && i.dayDone === date;

/**
 * Notes the progress between two versions of a task on its day.
 * Going up is a day worked. Going down corrects the day's entry and is never a day worked.
 */
export function withWork(old: Item, next: Item, date = today(), note?: string): Item {
  const k = trackOf(next);
  if (!k || trackOf(old) !== k) return next;
  const a = amount(old);
  const b = amount(next);
  const text = note?.trim();
  if (a === b && !text) return next;
  const was = new Set((old.steps ?? []).filter((s) => s.done).map((s) => s.id));
  const ticked = k === 'steps' ? (next.steps ?? []).filter((s) => s.done && !was.has(s.id)).map((s) => s.title) : [];
  const unticked = k === 'steps' ? (next.steps ?? []).filter((s) => !s.done && was.has(s.id)).map((s) => s.title) : [];

  const work = [...(next.work ?? [])];
  const at = work.findIndex((w) => w.date === date);
  const entry: WorkDay | undefined = at >= 0 ? work[at] : undefined;
  if (b > a || text) {
    const e: WorkDay = {
      date,
      from: entry?.from ?? pctOf(old),
      to: pctOf(next),
      notes: [...(entry?.notes ?? []).filter((n) => !unticked.includes(n)), ...ticked, ...(text ? [text] : [])],
    };
    if (entry) work[at] = e;
    else work.push(e);
    work.sort((x, y) => x.date.localeCompare(y.date));
    return { ...next, work: work.slice(-120), snoozes: 0 };
  }
  if (!entry) return next;
  const e = { ...entry, to: pctOf(next), notes: entry.notes.filter((n) => !unticked.includes(n)) };
  if (e.to <= e.from && !e.notes.length) work.splice(at, 1);
  else work[at] = e;
  return { ...next, work };
}

/** A new day: long tasks that moved on their day come back in today's Top 3 instead of counting as missed */
export function rollOver(i: Item, t = today()): { item: Item; wonOn: string } | null {
  if (i.status !== 'open' || !i.plannedFor || i.plannedFor >= t || !isLong(i)) return null;
  const day = i.plannedFor;
  if (i.dayDone !== day && !((lastWorked(i) ?? '') >= day)) return null;
  const item: Item = { ...i, plannedFor: t, plannedSlot: undefined, dayDone: undefined };
  // "Today" was only when to work on it; a date the person picked stays as the finish date
  if (i.due && i.due === day && (i.horizon === 'today' || i.horizon === 'tomorrow')) item.due = t;
  return { item, wonOn: day };
}

/** Quiet ones first, then the least done */
export function inProgress(items: Item[], now = new Date()): Item[] {
  const q = (i: Item) => (quietFor(i, now) >= QUIET_DAYS ? quietFor(i, now) : 0);
  return items.filter((i) => i.status === 'open' && isLong(i)).sort((a, b) => q(b) - q(a) || pctOf(a) - pctOf(b));
}
