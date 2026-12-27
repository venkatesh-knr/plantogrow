import Dexie from 'dexie';
import { addDays, parseISO } from 'date-fns';
import { beforeEach, describe, expect, it } from 'vitest';
import { lineDone, useJournal } from './journal-store';
import { eraseEverything, makeBackup, restoreBackup } from './lib/backup';
import { PADatabase, db } from './lib/db';
import { useLock, isLocked } from './lib/lock';
import { fmt, nightDay, today, tomorrow } from './lib/logic';
import { buildSchedule } from './lib/native';
import { addAsk, pickQuestion, unfinishedOn } from './lib/night';
import { useStore } from './store';
import type { NightAsk } from './types';

const s = () => useStore.getState();
const j = () => useJournal.getState();

beforeEach(async () => {
  await Promise.all([db.items.clear(), db.events.clear(), db.kv.clear(), db.journal.clear(), db.notes.clear()]);
  await s().load();
  await j().load();
  await useLock.getState().load();
  useLock.setState({ unlocked: false });
  await s().updateSettings({ onboarded: true });
});

describe('journal', () => {
  it('keeps one entry per day and drops an entry that is emptied', async () => {
    await j().saveEntry('2026-12-24', { mood: 0 });
    await j().saveEntry('2026-12-24', { text: 'Cards until late' });
    expect(j().entries).toHaveLength(1);
    expect(j().entries[0]).toMatchObject({ mood: 0, text: 'Cards until late' });
    await j().saveEntry('2026-12-24', { mood: undefined, text: '' });
    expect(j().entries).toHaveLength(0);
    expect(await db.journal.count()).toBe(0);
  });

  it('opens a phone that has data from the version before journals', async () => {
    const old = new Dexie('old-phone');
    old.version(1).stores({ items: 'id, listId, status, due, plannedFor, updatedAt', events: '++id, date, type, itemId', kv: 'key' });
    await old.table('items').put({ id: 'a', title: 'Kept' });
    old.close();
    const up = new PADatabase('old-phone');
    expect((await up.items.toArray())[0].title).toBe('Kept');
    expect(await up.journal.count()).toBe(0);
    up.close();
  });

  it('counts the hours after midnight as the evening before', () => {
    expect(nightDay(new Date('2026-12-28T00:30:00'))).toBe('2026-12-27');
    expect(nightDay(new Date('2026-12-28T04:00:00'))).toBe('2026-12-28');
  });
});

describe('clear your mind', () => {
  it('gives every line a place to go', async () => {
    const t = today();
    const a = await s().addItem({ title: 'Electrician', listId: 'do-today', due: t, plannedFor: t });
    const b = await s().addItem({ title: 'Old idea', listId: 'do-today', due: t });
    expect(unfinishedOn(s().items, t).map((i) => i.title)).toEqual(['Electrician', 'Old idea']);
    const r = await j().finishNight({
      day: t,
      items: [
        { text: a.title, to: 'tomorrow', itemId: a.id },
        { text: b.title, to: 'letgo', itemId: b.id },
        { text: 'Tax papers', to: 'later' },
        { text: 'A thought', to: 'letgo' },
      ],
      questionId: 'regret',
      question: 'Q',
      parts: [{ label: 'What happened', text: 'Short with a colleague' }],
      action: 'Say sorry',
      actionTomorrow: true,
    });
    expect(r).toEqual({ tomorrow: 2, later: 1, letgo: 2 });
    const by = (x: string) => s().items.find((i) => i.title === x);
    expect(by('Electrician')).toMatchObject({ due: tomorrow(), plannedFor: tomorrow(), status: 'open' });
    expect(by('Old idea')!.status).toBe('dropped');
    expect(by('Tax papers')!.listId).toBe('inbox');
    expect(by('A thought')).toBeUndefined();
    expect(by('Say sorry')!.due).toBe(tomorrow());
    expect(j().entries[0].night!.items).toHaveLength(4);
    expect(s().settings.nightLog).toEqual([{ date: t, id: 'regret', skipped: false }]);
    // a second round the same night adds to it
    await j().finishNight({ day: t, items: [{ text: 'More', to: 'letgo' }], questionId: 'free', question: 'F', parts: [] });
    expect(j().entries[0].night!.items).toHaveLength(5);
    expect(j().entries[0].night!.answers).toHaveLength(1);
  });

  it('changes the question every night and asks about regrets at most twice in 7 nights', () => {
    let log: NightAsk[] = [];
    const ids: string[] = [];
    for (let k = 0; k < 60; k++) {
      const date = fmt(addDays(parseISO('2026-01-01'), k));
      // only two other questions left on: the regret question would come up often
      const q = pickQuestion({ nightLog: log, nightOff: ['carrying', 'unsaid', 'better', 'wait', 'free'] }, date);
      ids.push(q.id);
      log = addAsk(log, { date, id: q.id, skipped: false });
    }
    for (let k = 0; k + 7 <= ids.length; k++) expect(ids.slice(k, k + 7).filter((x) => x === 'regret').length).toBeLessThanOrEqual(2);
    log = [];
    const all: string[] = [];
    for (let k = 0; k < 7; k++) {
      const date = fmt(addDays(parseISO('2026-01-01'), k));
      const q = pickQuestion({ nightLog: log }, date);
      all.push(q.id);
      log = addAsk(log, { date, id: q.id, skipped: false });
    }
    expect(new Set(all).size).toBe(7);
  });

  it('schedules a silent reminder that stops for the night once done', async () => {
    const now = new Date();
    now.setHours(12, 0, 0, 0);
    await s().updateSettings({ nightReminder: true, nightTime: '22:15' });
    const n = () => buildSchedule(now).filter((x) => x.title === 'Clear your mind');
    expect(n()).toHaveLength(14);
    expect(n()[0].extra.alert).toBe('quiet');
    await s().updateSettings({ nightLog: [{ date: fmt(now), id: 'free', skipped: true }] });
    expect(n()).toHaveLength(13);
    await s().updateSettings({ nightLog: [], nightTime: '00:30' });
    expect(fmt(n()[0].schedule!.at!)).toBe(fmt(addDays(now, 1)));
  });
});

describe('notes', () => {
  it('a line made into a task follows the task', async () => {
    const item = await s().addItem({ title: 'Fix tap', listId: 'inbox' });
    const n = await j().addNote({ title: 'House', lines: [{ id: 'l', text: 'Fix tap', done: false, itemId: item.id }] });
    expect(lineDone(n.lines[0], s().items)).toBe(false);
    await s().toggleDone(item.id);
    expect(lineDone(n.lines[0], s().items)).toBe(true);
    await s().deleteItem(item.id);
    expect(lineDone(n.lines[0], s().items)).toBe(false);
  });
});

describe('lock and backup', () => {
  it('opens with the right PIN only and slows down guessing', async () => {
    const l = () => useLock.getState();
    await l().setPin('4821');
    l().lock();
    expect(isLocked(l())).toBe(true);
    expect(JSON.stringify(await db.kv.toArray())).not.toContain('4821');
    for (let k = 0; k < 5; k++) expect(await l().tryPin('0000')).toBe(false);
    expect(l().config!.waitUntil).toBeGreaterThan(Date.now());
    expect(await l().tryPin('4821')).toBe(false); // still waiting
    useLock.setState({ config: { ...l().config!, waitUntil: 0 } });
    expect(await l().tryPin('4821')).toBe(true);
    expect(isLocked(l())).toBe(false);
  });

  it('encrypts the journal in a backup and restores it with the password', async () => {
    await useLock.getState().setPin('4821');
    await j().saveEntry('2026-12-24', { text: 'secret words நன்றி' });
    await j().addNote({ title: 'Meter day' });
    const file = JSON.parse(JSON.stringify(await makeBackup({ mode: 'sealed', password: 'long password' })));
    expect(JSON.stringify(file)).not.toContain('secret words');
    expect(JSON.stringify(file)).not.toContain(useLock.getState().config!.hash);
    await j().clear();
    await s().addItem({ title: 'Stays when the password is wrong', listId: 'inbox' });
    await expect(restoreBackup(file, 'wrong password')).rejects.toThrow();
    expect(s().items).toHaveLength(1);
    await restoreBackup(file, 'long password');
    expect(j().entries[0].text).toBe('secret words நன்றி');
    expect(j().notes[0].title).toBe('Meter day');
  });

  it('an older backup leaves the journal and notes alone; erase removes everything', async () => {
    await j().saveEntry('2026-12-24', { text: 'Keep me' });
    const old = s().exportData();
    await restoreBackup(old);
    expect(j().entries).toHaveLength(1);
    await useLock.getState().setPin('1111');
    await eraseEverything();
    expect(j().entries).toHaveLength(0);
    expect(useLock.getState().config).toBeNull();
  });
});
