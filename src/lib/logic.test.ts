import { describe, expect, it } from 'vitest';
import type { HistoryEvent, Item } from '../types';
import { activeStreak, bucketOf, currentRoutine, followThrough, isDueToday, isStale, levelFor, nextDue, streak, suggestionScore } from './logic';
import { DEFAULT_SETTINGS } from '../config';

const at = (d: string, h = 10) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00`);
const base = (p: Partial<Item>): Item => ({
  id: 'x',
  listId: 'do-long',
  title: 't',
  horizon: 'undecided',
  status: 'open',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-17T00:00:00.000Z',
  ...p,
});

describe('bucketOf (By time view)', () => {
  const now = at('2026-12-18'); // Friday
  it('puts unsorted items in the inbox', () => expect(bucketOf(base({ listId: 'inbox' }), now)).toBe('inbox'));
  it('flags past due dates as overdue', () => expect(bucketOf(base({ due: '2026-12-15' }), now)).toBe('overdue'));
  it('groups by due date', () => {
    expect(bucketOf(base({ due: '2026-12-18' }), now)).toBe('today');
    expect(bucketOf(base({ due: '2026-12-19' }), now)).toBe('tomorrow');
    expect(bucketOf(base({ due: '2026-12-20' }), now)).toBe('week');
    expect(bucketOf(base({ due: '2026-12-28' }), now)).toBe('month');
    expect(bucketOf(base({ due: '2027-02-01' }), now)).toBe('long');
  });
  it('a long-term item without a date is never overdue', () => expect(bucketOf(base({ horizon: 'long' }), now)).toBe('long'));
  it('skips done and repeating items', () => {
    expect(bucketOf(base({ status: 'done' }), now)).toBeNull();
    expect(bucketOf(base({ listId: 'do-habit' }), now)).toBeNull();
  });
});

describe('habits', () => {
  const now = at('2026-12-18'); // Friday
  it('daily habits are due every day, weekend ones only on weekends', () => {
    expect(isDueToday(base({ listId: 'do-habit', cadence: 'daily' }), now)).toBe(true);
    expect(isDueToday(base({ listId: 'do-habit', cadence: 'weekends' }), now)).toBe(false);
    expect(isDueToday(base({ listId: 'do-habit', cadence: 'weekends' }), at('2026-12-19'))).toBe(true);
  });
  it('weekly habit is done once checked this week', () => {
    expect(isDueToday(base({ listId: 'do-habit', cadence: 'weekly', log: ['2026-12-15'] }), now)).toBe(false);
    expect(isDueToday(base({ listId: 'do-habit', cadence: 'weekly', log: ['2026-12-10'] }), now)).toBe(true);
  });
  it('counts a daily streak and does not break it before today is checked', () => {
    const h = base({ listId: 'do-habit', cadence: 'daily', log: ['2026-12-15', '2026-12-16', '2026-12-17'] });
    expect(streak(h, now)).toEqual({ n: 3, unit: 'day' });
    expect(streak({ ...h, log: [...h.log!, '2026-12-18'] }, now).n).toBe(4);
  });
  it('weekday streaks skip weekends', () => {
    const h = base({ listId: 'do-habit', cadence: 'weekdays', log: ['2026-12-11', '2026-12-14'] });
    expect(streak(h, at('2026-12-14')).n).toBe(2);
  });
  it('finds the routine for the current hour', () => {
    expect(currentRoutine(DEFAULT_SETTINGS.routineHours, at('2026-12-18', 6))).toBe('morning');
    expect(currentRoutine(DEFAULT_SETTINGS.routineHours, at('2026-12-18', 13))).toBe('day');
    expect(currentRoutine(DEFAULT_SETTINGS.routineHours, at('2026-12-18', 19))).toBe('evening');
    expect(currentRoutine(DEFAULT_SETTINGS.routineHours, at('2026-12-18', 23))).toBe('night');
    expect(currentRoutine(DEFAULT_SETTINGS.routineHours, at('2026-12-18', 2))).toBe('night');
  });
});

describe('keep in touch', () => {
  it('monthly contact is due a month after the last talk', () => {
    const p = base({ listId: 'talk-regular', cadence: 'monthly', log: ['2026-11-10'] });
    expect(nextDue(p)).toBe('2026-12-10');
    expect(isDueToday(p, at('2026-12-18'))).toBe(true);
    expect(isDueToday({ ...p, log: ['2026-12-01'] }, at('2026-12-18'))).toBe(false);
  });
});

describe('planning and stats', () => {
  const now = at('2026-12-18');
  it('suggests overdue and starred items before long-term ones', () => {
    const overdue = suggestionScore(base({ due: '2026-12-10' }), now);
    const star = suggestionScore(base({ starred: true, horizon: 'week' }), now);
    const later = suggestionScore(base({ horizon: 'long' }), now);
    expect(overdue).toBeGreaterThan(star);
    expect(star).toBeGreaterThan(later);
  });
  it('marks old or often-moved items as needing a decision', () => {
    expect(isStale(base({ updatedAt: '2026-11-20T00:00:00Z' }), 14, now)).toBe(true);
    expect(isStale(base({ snoozes: 3 }), 14, now)).toBe(true);
    expect(isStale(base({}), 14, now)).toBe(false);
  });
  it('computes follow-through and streaks from history', () => {
    const ev: HistoryEvent[] = [
      { date: '2026-12-16', type: 'done' },
      { date: '2026-12-17', type: 'done' },
      { date: '2026-12-17', type: 'missed' },
      { date: '2026-12-18', type: 'habit' },
    ];
    expect(followThrough(ev, '2026-12-14', '2026-12-20').rate).toBeCloseTo(2 / 3);
    expect(activeStreak(ev, now)).toBe(3);
  });
  it('levels up every 100 points', () => expect(levelFor(320)).toEqual({ level: 4, progress: 0.2, toNext: 80 }));
});
