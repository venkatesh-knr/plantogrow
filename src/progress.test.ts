import { addDays } from 'date-fns';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './lib/db';
import { makeBackup, restoreBackup } from './lib/backup';
import { useLock } from './lib/lock';
import { entriesOn } from './lib/calendar';
import { fmt, followThrough, isCarriedOver, today, tomorrow } from './lib/logic';
import { unfinishedOn } from './lib/night';
import { gainOn, inProgress, isLong, pctOf, rollOver, trackOf, trackText } from './lib/progress';
import { useJournal } from './journal-store';
import { useStore } from './store';

const s = () => useStore.getState();
const get = (id: string) => s().items.find((i) => i.id === id)!;
const day = (n: number) => fmt(addDays(new Date(), n));

beforeEach(async () => {
  await Promise.all([db.items.clear(), db.events.clear(), db.kv.clear(), db.journal.clear(), db.notes.clear()]);
  await s().load();
  await useJournal.getState().load();
  await useLock.getState().load();
});

describe('progress on long tasks', () => {
  it('small tasks have no bar; steps and book pages give one by themselves', async () => {
    const a = await s().addItem({ title: 'Milk', listId: 'buy-today' });
    expect(isLong(a)).toBe(false);
    await s().setSteps(a.id, [
      { id: '1', title: 'Dates', done: true },
      { id: '2', title: 'Train', done: false },
      { id: '3', title: 'Hotel', done: false },
    ]);
    expect(trackOf(get(a.id))).toBe('steps');
    expect(pctOf(get(a.id))).toBe(33);
    await s().toggleStep(a.id, '2');
    expect(get(a.id).work).toEqual([{ date: today(), from: 33, to: 67, notes: ['Train'] }]);
    await s().toggleStep(a.id, '2');
    expect(get(a.id).work).toEqual([]);
    await s().updateItem(a.id, { track: 'off' });
    expect(isLong(get(a.id))).toBe(false);
  });

  it('counts pages from the book fields, and 199 of 200 is not finished', async () => {
    const readList = (await import('./config')).LISTS.find((l) => l.area === 'read' && l.kind !== 'habit')!;
    const b = await s().addItem({ title: 'Atomic Habits', listId: readList.id, extra: { pages: 200, page: 199 } });
    expect(pctOf(b)).toBe(99);
    expect(trackText(b)).toBe('199 of 200 pages');
    await s().updateItem(b.id, { extra: { pages: 200, page: 200 } });
    expect(pctOf(get(b.id))).toBe(100);
  });

  it('"done for today" wins the day once, keeps the finish date, and comes back the next day', async () => {
    const a = await s().addItem({ title: 'Project', listId: 'do-today', track: 'percent', pct: 35, due: day(11), horizon: 'month', plannedFor: today() });
    await s().saveProgress(a.id, { pct: 45 }, { note: 'Login screen', done: true });
    await s().saveProgress(a.id, { pct: 50 }, { done: true });
    const i = get(a.id);
    expect(gainOn(i, today())).toBe(15);
    expect(i.work![0].notes).toEqual(['Login screen']);
    expect(s().events.filter((e) => e.type === 'progress')).toHaveLength(1);
    expect(followThrough(s().events, today(), today()).rate).toBe(1);
    expect(s().lastWin?.big).toBe(true);
    expect(unfinishedOn(s().items, today())).toHaveLength(0);
    const on = (d: string) => entriesOn(d, s()).filter((e) => e.item?.id === a.id);
    expect(on(today())).toMatchObject([{ done: true }]);
    expect(on(day(11))).toMatchObject([{ done: false }]);
    const r = rollOver(i, tomorrow())!;
    expect(r.item.plannedFor).toBe(tomorrow());
    expect(r.item.due).toBe(day(11));
    expect(r.item.dayDone).toBeUndefined();
  });

  it('a new day brings back what moved, and leaves what did not for the review', async () => {
    const y = day(-1);
    const moved = await s().addItem({ title: 'Moved', listId: 'do-today', horizon: 'today', due: y, track: 'percent', pct: 20, plannedFor: y, work: [{ date: y, from: 10, to: 20, notes: [] }] });
    const still = await s().addItem({ title: 'Still', listId: 'do-today', horizon: 'month', track: 'percent', plannedFor: y });
    await s().load();
    expect(get(moved.id).plannedFor).toBe(today());
    expect(get(moved.id).due).toBe(today());
    expect(s().events.filter((e) => e.type === 'progress' && e.date === y)).toHaveLength(1);
    expect(isCarriedOver(get(still.id))).toBe(true);
    await s().load();
    expect(s().events).toHaveLength(1);
  });

  it('the review keeps the finish date of a long task and resets "moved" once it goes forward', async () => {
    const a = await s().addItem({ title: 'Paint', listId: 'do-today', track: 'percent', due: day(9), horizon: 'month', plannedFor: today() });
    await s().reviewItem(a.id, 'tomorrow');
    expect(get(a.id)).toMatchObject({ plannedFor: tomorrow(), due: day(9), snoozes: 1 });
    await s().saveProgress(a.id, { pct: 10 }, {});
    expect(get(a.id).snoozes).toBe(0);
  });

  it('work saved for an earlier day is noted on that day and continues today', async () => {
    const y = day(-1);
    const a = await s().addItem({ title: 'Paint', listId: 'do-today', horizon: 'month', track: 'percent', plannedFor: y });
    await s().saveProgress(a.id, { pct: 30 }, { done: true, date: y });
    expect(get(a.id)).toMatchObject({ plannedFor: today(), work: [{ date: y, from: 0, to: 30 }] });
    expect(get(a.id).dayDone).toBeUndefined();
  });

  it('bedtime "tomorrow" does not move the finish date or count as a miss when it moved today', async () => {
    const a = await s().addItem({ title: 'Paint', listId: 'do-today', horizon: 'month', track: 'percent', plannedFor: today() });
    await s().saveProgress(a.id, { pct: 30 }, {});
    await s().settleItem(a.id, 'tomorrow', today());
    expect(get(a.id)).toMatchObject({ plannedFor: tomorrow(), due: undefined, snoozes: 0 });
    expect(s().events.filter((e) => e.type === 'missed')).toHaveLength(0);
  });

  it('lists quiet tasks first', async () => {
    const mk = (title: string, pct: number, ago: number) => s().addItem({ title, listId: 'do-today', track: 'percent', pct, work: [{ date: day(-ago), from: 0, to: pct, notes: [] }] });
    await mk('b', 50, 1);
    await mk('a', 20, 2);
    await mk('quiet', 80, 12);
    expect(inProgress(s().items).map((i) => i.title)).toEqual(['quiet', 'a', 'b']);
  });
});

describe('lock notes too', () => {
  it('locked notes leave the phone only encrypted, and come back with the password', async () => {
    await useLock.getState().setPin('1234');
    await useJournal.getState().addNote({ title: 'Secret plan' });
    await useLock.getState().setNotes(true);
    await useLock.getState().setPin('4321');
    expect(useLock.getState().config?.notes).toBe(true);
    const out = await makeBackup({ mode: 'leave-out' });
    expect(out.notes).toBeUndefined();
    const file = await makeBackup({ mode: 'sealed', password: 'long password' });
    expect(JSON.stringify(file)).not.toContain('Secret plan');
    await useJournal.getState().replaceAll({ notes: [] });
    await expect(restoreBackup(file, 'wrong password')).rejects.toThrow();
    await restoreBackup(file, 'long password');
    expect(useJournal.getState().notes[0].title).toBe('Secret plan');
  }, 20_000);
});
