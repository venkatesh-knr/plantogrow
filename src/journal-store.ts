import { create } from 'zustand';
import { db } from './lib/db';
import { dayAfter, uid } from './lib/logic';
import { useStore } from './store';
import type { JournalEntry, NightChoice, Note, NoteLine } from './types';

export interface NightInput {
  day: string;
  items: { text: string; to: NightChoice; itemId?: string }[];
  answers: { id: string; q: string; parts: { label: string; text: string }[]; step?: string }[];
}

interface State {
  loaded: boolean;
  entries: JournalEntry[];
  notes: Note[];
  load: () => Promise<void>;
  saveEntry: (date: string, patch: Partial<Omit<JournalEntry, 'date' | 'createdAt'>>) => Promise<void>;
  deleteEntry: (date: string) => Promise<void>;
  /** Gives every line a place to go and keeps the text in the journal */
  finishNight: (n: NightInput) => Promise<{ tomorrow: number; later: number; letgo: number }>;
  addNote: (n: Partial<Note>) => Promise<Note>;
  updateNote: (id: string, patch: Partial<Note>) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  replaceAll: (d: { entries?: JournalEntry[]; notes?: Note[] }) => Promise<void>;
  clear: () => Promise<void>;
}

const now = () => new Date().toISOString();

export const hasDay = (e?: JournalEntry) => !!e && (e.mood !== undefined || !!(e.text || e.grateful || e.learned || e.tomorrow));
const isEmpty = (e: JournalEntry) => !hasDay(e) && !e.night;

/** A line made into a task follows that task */
export function lineDone(l: NoteLine, items: { id: string; status: string }[]): boolean {
  const it = l.itemId ? items.find((i) => i.id === l.itemId) : undefined;
  return it ? it.status === 'done' : l.done;
}

export const noteTitle = (n: Note) => n.title.trim() || n.text.trim().split('\n')[0]?.slice(0, 60) || n.lines.find((l) => l.text.trim())?.text || 'Untitled note';

const byPinThenTime = (a: Note, b: Note) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt);

export const useJournal = create<State>((set, get) => ({
  loaded: false,
  entries: [],
  notes: [],

  load: async () => {
    const [entries, notes] = await Promise.all([db.journal.orderBy('date').toArray(), db.notes.toArray()]);
    set({ entries, notes: notes.sort(byPinThenTime), loaded: true });
  },

  saveEntry: async (date, patch) => {
    const old = get().entries.find((e) => e.date === date);
    const next: JournalEntry = { ...(old ?? { createdAt: now() }), ...patch, date, updatedAt: now() } as JournalEntry;
    if (isEmpty(next)) return old ? get().deleteEntry(date) : undefined;
    set({ entries: [...get().entries.filter((e) => e.date !== date), next].sort((a, b) => a.date.localeCompare(b.date)) });
    await db.journal.put(next);
  },

  deleteEntry: async (date) => {
    set({ entries: get().entries.filter((e) => e.date !== date) });
    await db.journal.delete(date);
  },

  finishNight: async (n) => {
    const main = useStore.getState();
    const count = { tomorrow: 0, later: 0, letgo: 0 };
    const tm = dayAfter(n.day);
    for (const i of n.items) {
      count[i.to]++;
      if (i.itemId) await main.settleItem(i.itemId, i.to, n.day);
      else if (i.to === 'tomorrow') await main.addItem({ title: i.text, listId: 'do-today', horizon: 'tomorrow', due: tm });
      else if (i.to === 'later') await main.addItem({ title: i.text, listId: 'inbox', horizon: 'undecided' });
    }
    for (const a of n.answers) {
      if (!a.step) continue;
      await main.addItem({ title: a.step, listId: 'do-today', horizon: 'tomorrow', due: tm });
      count.tomorrow++;
    }
    const answers = n.answers
      .map((a) => ({ q: a.q, parts: [...a.parts, ...(a.step ? [{ label: 'A small step for tomorrow', text: a.step }] : [])].filter((p) => p.text.trim()) }))
      .filter((a) => a.parts.length);
    if (n.items.length || answers.length) {
      const old = get().entries.find((e) => e.date === n.day)?.night;
      await get().saveEntry(n.day, {
        night: { items: [...(old?.items ?? []), ...n.items.map(({ text, to }) => ({ text, to }))], answers: [...(old?.answers ?? []), ...answers], at: now() },
      });
    }
    // the bedtime reminder stays quiet once the night is done
    const log = (useStore.getState().settings.nightLog ?? []).filter((l) => l.date !== n.day);
    await main.updateSettings({ nightLog: [...log, { date: n.day }].slice(-30) });
    return count;
  },

  addNote: async (n) => {
    const note: Note = { title: '', text: '', tags: [], pinned: false, lines: [], ...n, id: uid(), createdAt: now(), updatedAt: now() };
    set({ notes: [note, ...get().notes].sort(byPinThenTime) });
    await db.notes.put(note);
    return note;
  },

  updateNote: async (id, patch) => {
    const old = get().notes.find((x) => x.id === id);
    if (!old) return;
    const next = { ...old, ...patch, updatedAt: now() };
    set({ notes: get().notes.map((x) => (x.id === id ? next : x)).sort(byPinThenTime) });
    await db.notes.put(next);
  },

  deleteNote: async (id) => {
    set({ notes: get().notes.filter((x) => x.id !== id) });
    await db.notes.delete(id);
  },

  replaceAll: async ({ entries, notes }) => {
    await db.transaction('rw', db.journal, db.notes, async () => {
      if (entries) {
        await db.journal.clear();
        await db.journal.bulkPut(entries);
      }
      if (notes) {
        await db.notes.clear();
        await db.notes.bulkPut(notes);
      }
    });
    await get().load();
  },

  clear: () => get().replaceAll({ entries: [], notes: [] }),
}));
