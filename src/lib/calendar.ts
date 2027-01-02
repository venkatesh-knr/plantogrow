import { addDays, format, endOfMonth, endOfWeek, isWeekend, parseISO, startOfMonth, startOfWeek } from 'date-fns';
import { MISS_REASONS, listLabel } from '../config';
import type { AlertMode, HistoryEvent, Item, MissReason, Progress, Settings } from '../types';
import { doneOn, fmt, kindOf, nextDue, today } from './logic';
import { isLong, pctOf, wonDay } from './progress';

/** Is this habit due on that day? (weekly habits are shown on Mondays until done that week) */
export function habitDueOn(h: Item, day: Date): boolean {
  const c = h.cadence ?? 'daily';
  if (c === 'weekdays') return !isWeekend(day);
  if (c === 'weekends') return isWeekend(day);
  if (c === 'weekly') {
    const ws = fmt(startOfWeek(day, { weekStartsOn: 1 }));
    return !(h.log ?? []).some((d) => d >= ws && d < fmt(day)) && day.getDay() === 1;
  }
  return true;
}

export type EntryKind = 'item' | 'habit' | 'talk' | 'plan' | 'review';

export interface DayEntry {
  key: string;
  kind: EntryKind;
  title: string;
  sub: string;
  time?: string;
  alert?: AlertMode;
  done: boolean;
  item?: Item;
}

interface Data {
  items: Item[];
  settings: Settings;
  progress: Progress;
}

const created = (i: Item) => i.createdAt.slice(0, 10);

/** Everything on a day from today on: items, habits, calls, and the plan / review reminders */
export function entriesOn(date: string, { items, settings, progress }: Data, now = new Date()): DayEntry[] {
  const out: DayEntry[] = [];
  const day = parseISO(date);
  const t = today(now);
  if (settings.onboarded) {
    out.push({ key: 'plan', kind: 'plan', title: 'Plan my day', sub: 'Daily reminder', time: settings.planTime, alert: settings.planAlert, done: !!progress.days[date]?.planned });
    out.push({ key: 'review', kind: 'review', title: 'Evening review', sub: 'Daily reminder', time: settings.reviewTime, alert: settings.reviewAlert, done: !!progress.days[date]?.reviewed });
  }
  for (const i of items) {
    if (i.status === 'dropped') continue;
    const kind = kindOf(i);
    if (kind === 'habit') {
      if (i.status !== 'open' || created(i) > date || !habitDueOn(i, day)) continue;
      out.push({ key: i.id, kind: 'habit', title: i.title, sub: `Habit · ${cap(i.routine ?? 'morning')} routine`, time: i.remindAt, alert: i.alert, done: doneOn(i, date), item: i });
      continue;
    }
    if (kind === 'recurring') {
      if (i.status !== 'open') continue;
      const due = doneOn(i, date) || (date >= t && nextDueFrom(i, date, now) === date);
      if (!due) continue;
      out.push({ key: i.id, kind: 'talk', title: i.title, sub: `${listLabel(i.listId)} · ${i.cadence ?? 'monthly'}`, time: i.remindAt, alert: i.alert, done: doneOn(i, date), item: i });
      continue;
    }
    // a long task is on the day it is worked on, and on the day it should be finished
    if (i.status === 'open' && isLong(i) && i.plannedFor && i.plannedFor >= t && i.plannedFor !== i.due && i.plannedFor === date) {
      out.push({ key: `${i.id}:work`, kind: 'item', title: i.title, sub: `${listLabel(i.listId)} · ${pctOf(i)}% done`, time: i.due ? undefined : i.remindAt, alert: i.alert, done: wonDay(i, date), item: i });
      continue;
    }
    const when =
      i.status === 'done'
        ? (i.doneAt?.slice(0, 10) ?? i.plannedFor ?? i.due)
        : i.due && i.due >= t
          ? i.due // its own date wins
          : (i.plannedFor ?? i.due);
    if (when !== date) continue;
    out.push({
      key: i.id,
      kind: 'item',
      title: i.title,
      sub: `${listLabel(i.listId)}${i.status === 'open' && isLong(i) ? ` · ${pctOf(i)}% done` : ''}${i.snoozes ? ` · moved ${i.snoozes}×` : ''}`,
      time: i.remindAt,
      alert: i.alert,
      done: i.status === 'done' || wonDay(i, date),
      item: i,
    });
  }
  return out.sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'));
}

/** When a recurring item is next due, looking from a given day (repeats forward from its next due date) */
function nextDueFrom(i: Item, date: string, now: Date): string {
  let d = nextDue(i, now);
  if (d < today(now)) d = today(now); // overdue calls show today
  if (d >= date) return d;
  // step forward by cadence until we reach the date
  const step = (x: string) => {
    const base = parseISO(x);
    const c = i.cadence ?? 'monthly';
    if (c === 'weekly') return fmt(addDays(base, 7));
    if (c === 'daily' || c === 'weekdays' || c === 'weekends') return fmt(addDays(base, 1));
    const m = c === 'quarterly' ? 3 : c === 'yearly' ? 12 : 1;
    const n = new Date(base);
    n.setMonth(n.getMonth() + m);
    return fmt(n);
  };
  for (let k = 0; k < 400 && d < date; k++) d = step(d);
  return d;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export interface PastDay {
  done: { key: string; title: string; sub: string }[];
  missed: { key: string; title: string; sub: string; reason?: MissReason }[];
  planned: boolean;
  reviewed: boolean;
  rate: number | null;
}

/** What happened on a past day, from the history kept by the app */
export function pastDay(date: string, events: HistoryEvent[], items: Item[], progress: Progress): PastDay {
  const byId = new Map(items.map((i) => [i.id, i]));
  const done: PastDay['done'] = [];
  const missed: PastDay['missed'] = [];
  const seen = new Set<string>();
  for (const e of events) {
    if (e.date !== date || !e.itemId) continue;
    const i = byId.get(e.itemId);
    const title = i?.title ?? 'Deleted item';
    const list = listLabel(e.listId ?? i?.listId ?? 'inbox');
    if (e.type === 'done' || e.type === 'habit' || e.type === 'progress') {
      const k = `d:${e.itemId}`;
      if (seen.has(k)) continue;
      seen.add(k);
      done.push({ key: k, title, sub: e.type === 'habit' ? `Habit · ${list}` : e.type === 'progress' ? `Moved forward · ${list}` : list });
    } else if (e.type === 'missed') {
      const k = `m:${e.itemId}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const reason = MISS_REASONS.find((r) => r.id === e.reason)?.label;
      let now = '';
      if (i?.status === 'done') now = ' → done later';
      else if (i?.status === 'dropped') now = ' → let go';
      else if (i?.plannedFor || i?.due) now = ` → moved to ${format(parseISO((i.plannedFor ?? i.due)!), 'EEE, d MMM')}`;
      missed.push({ key: k, title, sub: `${list}${reason ? ` · ${reason.toLowerCase()}` : ''}${now}`, reason: e.reason });
    }
  }
  const total = done.length + missed.length;
  return {
    done,
    missed,
    planned: !!progress.days[date]?.planned,
    reviewed: !!progress.days[date]?.reviewed,
    rate: total ? done.length / total : null,
  };
}

/** Monday-first weeks covering a month */
export function monthGrid(month: Date): Date[] {
  const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
  const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
  const days: Date[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  return days;
}

export interface DayMark {
  /** past days: share done (null = nothing recorded) */
  rate: number | null;
  /** today and later: things on that day (not counting the daily plan / review) */
  count: number;
}

export function dayMark(date: string, data: Data & { events: HistoryEvent[] }, now = new Date()): DayMark {
  const t = today(now);
  if (date < t) return { rate: pastDay(date, data.events, data.items, data.progress).rate, count: 0 };
  return { rate: null, count: entriesOn(date, data, now).filter((e) => e.kind !== 'plan' && e.kind !== 'review').length };
}

/** Colour band for a follow-through share */
export const rateTone = (r: number) => (r >= 0.8 ? 'good' : r >= 0.5 ? 'ok' : 'low');
