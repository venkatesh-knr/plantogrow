import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { useStore } from '../store';
import { moveTo, quadrantOf } from './matrix';
import { focusMinutesOn, useFocus } from './focus';
import { today } from './logic';

const s = () => useStore.getState();
const now = new Date('2026-12-18T09:00:00');

beforeEach(async () => {
  await db.items.clear();
  await db.events.clear();
  await db.kv.clear();
  await s().load();
});

describe('matrix', () => {
  it('sorts by star and how soon it is due', async () => {
    const a = await s().addItem({ title: 'A', listId: 'do-long', starred: true, due: '2026-12-19' });
    const b = await s().addItem({ title: 'B', listId: 'do-long', starred: true, due: '2026-12-30' });
    const c = await s().addItem({ title: 'C', listId: 'do-long', due: '2026-12-17' });
    const d = await s().addItem({ title: 'D', listId: 'do-long' });
    expect([a, b, c, d].map((i) => quadrantOf(i, 2, now))).toEqual([1, 2, 3, 4]);
    expect(quadrantOf(b, 14, now)).toBe(1);
  });

  it('moves items by changing star and date', async () => {
    const i = await s().addItem({ title: 'Tablet', listId: 'buy-later', starred: true });
    expect(quadrantOf(i, 2, now)).toBe(2);
    const toDo = { ...i, ...moveTo(i, 1, 2, now) };
    expect(toDo.due).toBe('2026-12-18');
    expect(quadrantOf(toDo, 2, now)).toBe(1);
    const toLater = { ...toDo, ...moveTo(toDo, 4, 2, now) };
    expect(toLater.starred).toBe(false);
    expect(toLater.due).toBeUndefined();
    expect(quadrantOf(toLater, 2, now)).toBe(4);
  });
});

describe('focus', () => {
  it('records a finished session in the history', async () => {
    const it1 = await s().addItem({ title: 'Watch session', listId: 'do-today' });
    useFocus.getState().setItem(it1.id);
    useFocus.getState().start();
    useFocus.setState({ startedAt: Date.now() - 26 * 60_000 });
    await useFocus.getState().tick();
    expect(useFocus.getState().phase).toBe('done');
    expect(focusMinutesOn(s().events, today())).toBe(25);
    expect(s().events.at(-1)!.itemId).toBe(it1.id);
  });

  it('finishing early counts the minutes focused, pauses excluded', async () => {
    useFocus.getState().reset();
    useFocus.getState().start();
    useFocus.setState({ startedAt: Date.now() - 12 * 60_000, pausedMs: 2 * 60_000 });
    await useFocus.getState().finish();
    expect(useFocus.getState().lastMinutes).toBe(10);
  });
});
