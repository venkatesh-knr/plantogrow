import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { useStore } from '../store';
import { buildSchedule } from './native';
import { fmt } from './logic';

const s = () => useStore.getState();

beforeEach(async () => {
  await db.items.clear();
  await db.events.clear();
  await db.kv.clear();
  await s().load();
  await s().updateSettings({ onboarded: true, planTime: '08:00', reviewTime: '21:00' });
});

describe('Android reminder schedule', () => {
  it('schedules plan and review reminders for the next two weeks, skipping done days', async () => {
    const now = new Date('2026-12-18T07:00:00');
    const list = buildSchedule(now);
    const plans = list.filter((n) => n.title === 'Plan your day');
    expect(plans).toHaveLength(14);
    expect(plans[0].schedule!.at!.getHours()).toBe(8);
    const reviews = list.filter((n) => n.title === 'Evening review');
    expect(reviews).toHaveLength(14);
  });

  it('skips today\'s plan reminder once the day is planned, and past times', async () => {
    const now = new Date('2026-12-18T09:00:00');
    const list = buildSchedule(now);
    expect(list.filter((n) => n.title === 'Plan your day')[0].schedule!.at!.getDate()).toBe(19);
  });

  it('reminds habits on their days and items on their date', async () => {
    const now = new Date('2026-12-18T07:00:00'); // Friday
    await s().addItem({ title: 'Walk', listId: 'do-habit', cadence: 'weekdays', remindAt: '18:00' });
    await s().addItem({ title: 'Pay insurance', listId: 'do-long', due: '2026-12-21', remindAt: '10:00' });
    const list = buildSchedule(now);
    const walks = list.filter((n) => n.title === 'Walk').map((n) => fmt(n.schedule!.at!));
    expect(walks).not.toContain('2026-12-19'); // Saturday
    expect(walks).toContain('2026-12-21'); // Monday
    const pay = list.find((n) => n.body === 'Pay insurance');
    expect(pay?.schedule?.at?.toString()).toContain('Dec 21 2026 10:00');
    expect(new Set(list.map((n) => n.id)).size).toBe(list.length);
  });

  it('carries each reminder level and uses the loud channel for loud ones', async () => {
    await s().updateSettings({ planAlert: 'alarm', reviewAlert: 'loud' });
    const it1 = await s().addItem({ title: 'Call bank', listId: 'do-today', due: '2026-12-19', remindAt: '10:00', alert: 'loud' });
    const list = buildSchedule(new Date('2026-12-18T07:00:00'));
    const plan = list.find((n) => n.title === 'Plan your day')!;
    expect(plan.extra.alert).toBe('alarm');
    const review = list.find((n) => n.title === 'Evening review')!;
    expect(review.channelId).toBe('ptg_loud_v2');
    const item = list.find((n) => n.body === 'Call bank')!;
    expect(item.extra).toMatchObject({ alert: 'loud', itemId: it1.id });
    expect(item.actionTypeId).toBe('item');
    expect(plan.actionTypeId).toBe('plain');
  });

  it('defaults to a normal notification', async () => {
    const list = buildSchedule(new Date('2026-12-18T07:00:00'));
    expect(list.every((n) => n.extra.alert === 'notify' && n.channelId === 'reminders')).toBe(true);
  });

  it('reminds on the item\'s own date even if it was put in today\'s Top 3', async () => {
    await s().addItem({ title: 'CMC Vellore', listId: 'travel-short', due: '2026-12-19', remindAt: '05:00', plannedFor: '2026-12-18' });
    const list = buildSchedule(new Date('2026-12-18T07:00:00'));
    const r = list.find((n) => n.body === 'CMC Vellore')!;
    expect(r.schedule!.at!.getDate()).toBe(19);
    expect(r.schedule!.at!.getHours()).toBe(5);
  });
});
