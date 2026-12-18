import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './lib/db';
import { stepProgress, today, tomorrow, weekStart } from './lib/logic';
import { useStore } from './store';

const s = () => useStore.getState();

beforeEach(async () => {
  await db.items.clear();
  await db.events.clear();
  await db.kv.clear();
  await s().load();
});

describe('store', () => {
  it('saves captured items to the inbox when no list is chosen, and persists them', async () => {
    await s().addItem({ title: 'Plan a family vacation' });
    expect(s().items[0].listId).toBe('inbox');
    await s().load();
    expect(s().items).toHaveLength(1);
  });

  it('applies list defaults: today lists are due today, habits get a routine', async () => {
    const a = await s().addItem({ title: 'Milk', listId: 'buy-today' });
    const h = await s().addItem({ title: 'Meditate', listId: 'do-habit', routine: 'night' });
    expect(a.due).toBe(today());
    expect(h.routine).toBe('night');
    expect(h.cadence).toBe('daily');
  });

  it('completing gives points, logs history and can be undone', async () => {
    const a = await s().addItem({ title: 'Call Amma', listId: 'talk-today' });
    await s().toggleDone(a.id);
    expect(s().progress.points).toBe(10);
    expect(s().events.filter((e) => e.type === 'done')).toHaveLength(1);
    await s().toggleDone(a.id);
    expect(s().progress.points).toBe(0);
    expect(s().events.filter((e) => e.type === 'done')).toHaveLength(0);
  });

  it('plans the day and records the plan once', async () => {
    const a = await s().addItem({ title: 'A', listId: 'do-long' });
    const b = await s().addItem({ title: 'B', listId: 'do-long' });
    await s().setPlan([{ id: a.id, nextStep: 'open file', slot: 'morning' }, { id: b.id }]);
    expect(s().items.filter((i) => i.plannedFor === today())).toHaveLength(2);
    expect(s().items.find((i) => i.id === a.id)!.nextStep).toBe('open file');
    const pts = s().progress.points;
    await s().setPlan([{ id: a.id }]);
    expect(s().items.find((i) => i.id === b.id)!.plannedFor).toBeUndefined();
    expect(s().progress.points).toBe(pts);
  });

  it('evening review moves an item to tomorrow with the reason recorded', async () => {
    const a = await s().addItem({ title: 'Budget review', listId: 'work-today' });
    await s().setPlan([{ id: a.id }]);
    await s().reviewItem(a.id, 'tomorrow', 'too-big', 'List cost heads');
    const moved = s().items.find((i) => i.id === a.id)!;
    expect(moved.plannedFor).toBe(tomorrow());
    expect(moved.nextStep).toBe('List cost heads');
    expect(moved.snoozes).toBe(1);
    expect(s().events.find((e) => e.type === 'missed')!.reason).toBe('too-big');
  });

  it('habit check-ins toggle', async () => {
    const h = await s().addItem({ title: 'Walk', listId: 'do-habit' });
    await s().checkIn(h.id);
    expect(s().items[0].log).toEqual([today()]);
    await s().checkIn(h.id);
    expect(s().items[0].log).toEqual([]);
  });

  it('buy-later items move through the stages and finish as bought', async () => {
    const d = await s().addItem({ title: 'Desk', listId: 'buy-later' });
    await s().advanceStage(d.id);
    await s().advanceStage(d.id);
    expect(s().items[0].stage).toBe(2);
    await s().advanceStage(d.id);
    expect(s().items[0].status).toBe('done');
  });

  it('backup and restore round-trip', async () => {
    await s().addItem({ title: 'Keep me', listId: 'do-long' });
    await s().updateSettings({ name: 'Venkat', onboarded: true });
    const file = JSON.parse(JSON.stringify(s().exportData()));
    await s().eraseAll();
    expect(s().items).toHaveLength(0);
    await s().importData(file);
    expect(s().items[0].title).toBe('Keep me');
    expect(s().settings.name).toBe('Venkat');
  });

  it('rejects files that are not backups', async () => {
    await expect(s().importData({ foo: 1 } as never)).rejects.toThrow();
  });

  it('steps can be added and ticked, and show progress', async () => {
    const a = await s().addItem({ title: 'Plan trip', listId: 'travel-short' });
    await s().setSteps(a.id, [
      { id: '1', title: 'Pick dates', done: false },
      { id: '2', title: 'Book train', done: false },
    ]);
    await s().toggleStep(a.id, '1');
    expect(stepProgress(s().items[0])).toEqual({ done: 1, total: 2, next: 'Book train' });
  });

  it('decisions move stale items or let them go', async () => {
    const a = await s().addItem({ title: 'Learn Python', listId: 'study-short' });
    await s().updateItem(a.id, { snoozes: 4 });
    await s().decide(a.id, 'later');
    expect(s().items[0].horizon).toBe('long');
    expect(s().items[0].snoozes).toBe(0);
    await s().decide(a.id, 'drop');
    expect(s().items[0].status).toBe('dropped');
    expect(s().events.some((e) => e.type === 'dropped')).toBe(true);
  });

  it('weekly review saves reflections, stars goals and gives points once', async () => {
    const a = await s().addItem({ title: 'Goal', listId: 'do-long' });
    const ws = weekStart();
    await s().saveWeek(ws, { worked: 'Planning at night' });
    await s().closeWeek(ws, [a.id]);
    await s().closeWeek(ws, []);
    expect(s().progress.weeks?.[ws]).toMatchObject({ worked: 'Planning at night', reviewed: true });
    expect(s().items[0]).toMatchObject({ horizon: 'week', starred: true });
    expect(s().progress.points).toBe(30);
  });

  it('moves an item dated later out of today\'s Top 3 into its own day, once', async () => {
    const t = today();
    const tm = tomorrow();
    await db.items.put({ id: 'x1', listId: 'travel-short', title: 'Trip', horizon: 'tomorrow', due: tm, plannedFor: t, status: 'open', createdAt: t, updatedAt: t });
    await db.kv.delete('fix-top3-day');
    await s().load();
    expect(s().items.find((i) => i.id === 'x1')!.plannedFor).toBe(tm);
  });
});
