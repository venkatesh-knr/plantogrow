import { addDays } from 'date-fns';
import type { Item } from '../types';
import { fmt, isRepeating, today } from './logic';

export type Quadrant = 1 | 2 | 3 | 4;

export const QUADRANTS: { id: Quadrant; title: string; hint: string; tone: string }[] = [
  { id: 1, title: 'Do now', hint: 'Urgent and important', tone: 'rose' },
  { id: 2, title: 'Schedule', hint: 'Important, not urgent', tone: 'brand' },
  { id: 3, title: 'Quick or hand off', hint: 'Urgent, not important', tone: 'blue' },
  { id: 4, title: 'Later or let go', hint: 'Neither', tone: 'slate' },
];

/** Urgent: overdue, due within `days` days, or in today's Top 3 */
export function isUrgent(i: Item, days: number, now = new Date()): boolean {
  const t = today(now);
  if (i.plannedFor === t) return true;
  return !!i.due && i.due <= fmt(addDays(now, days));
}

export const quadrantOf = (i: Item, days: number, now = new Date()): Quadrant => {
  const u = isUrgent(i, days, now);
  if (i.starred) return u ? 1 : 2;
  return u ? 3 : 4;
};

/** Items the matrix shows: open, one-off (habits and calls live in Habits) */
export const matrixItems = (items: Item[]) => items.filter((i) => i.status === 'open' && !isRepeating(i));

/** The change that moves an item into a quadrant, keeping Today and Calendar in step */
export function moveTo(i: Item, q: Quadrant, days: number, now = new Date()): Partial<Item> {
  const t = today(now);
  const patch: Partial<Item> = { starred: q === 1 || q === 2 };
  const wantUrgent = q === 1 || q === 3;
  const urgent = isUrgent(i, days, now);
  if (wantUrgent && !urgent) {
    patch.due = t;
    patch.horizon = 'today';
  }
  if (!wantUrgent && urgent) {
    // no longer urgent: take it off today and give it the week
    patch.plannedFor = i.plannedFor === t ? undefined : i.plannedFor;
    patch.due = undefined;
    if (i.horizon === 'today' || i.horizon === 'tomorrow') patch.horizon = 'week';
  }
  return patch;
}

const rank = (i: Item, now: Date) => (i.due ? i.due : '9999') + (i.plannedFor === today(now) ? '0' : '1');
export const sortForMatrix = (list: Item[], now = new Date()) => [...list].sort((a, b) => rank(a, now).localeCompare(rank(b, now)) || a.createdAt.localeCompare(b.createdAt));
