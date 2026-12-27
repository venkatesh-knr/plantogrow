import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { useStore } from '../store';
import { addDays } from 'date-fns';
import { dayMark, entriesOn, monthGrid, pastDay } from './calendar';
import { fmt } from './logic';

const s = () => useStore.getState();
const data = () => ({ items: s().items, settings: s().settings, progress: s().progress, events: s().events });

beforeEach(async () => {
  await db.items.clear();
  await db.events.clear();
  await db.kv.clear();
  await s().load();
  await s().updateSettings({ onboarded: true, planTime: '07:30', reviewTime: '21:00', planAlert: 'alarm' });
});

describe('calendar', () => {
  it('builds Monday-first month grids', () => {
    const g = monthGrid(new Date('2026-12-10T12:00:00'));
    expect(g[0].getDay()).toBe(1);
    expect(g.length % 7).toBe(0);
    expect(g.some((d) => d.getDate() === 31 && d.getMonth() === 11)).toBe(true);
  });

  it('lists items, habits and daily reminders on a future day, sorted by time', async () => {
    const now = new Date();
    now.setHours(9, 0, 0, 0);
    const tm = fmt(addDays(now, 1));
    await s().addItem({ title: 'Weekly groceries', listId: 'buy-today', due: tm, remindAt: '10:00', alert: 'loud' });
    await s().addItem({ title: 'Morning walk', listId: 'do-habit', remindAt: '06:30', cadence: 'daily' });
    const e = entriesOn(tm, data(), now);
    expect(e.map((x) => x.title)).toEqual(['Morning walk', 'Plan my day', 'Weekly groceries', 'Evening review']);
    expect(e.find((x) => x.title === 'Plan my day')!.alert).toBe('alarm');
    expect(e.find((x) => x.title === 'Weekly groceries')!.alert).toBe('loud');
    expect(dayMark(tm, data(), now).count).toBe(2);
  });

  it('summarises a past day from the history', async () => {
    const a = await s().addItem({ title: 'Pay bill', listId: 'do-today' });
    const b = await s().addItem({ title: 'Call Ravi', listId: 'do-today' });
    await s().toggleDone(a.id);
    await s().reviewItem(b.id, 'tomorrow', 'forgot');
    const d = s().events[0].date;
    const p = pastDay(d, s().events, s().items, s().progress);
    expect(p.done.map((x) => x.title)).toEqual(['Pay bill']);
    expect(p.missed[0].title).toBe('Call Ravi');
    expect(p.missed[0].sub).toContain('forgot');
    expect(p.rate).toBe(0.5);
  });
});
