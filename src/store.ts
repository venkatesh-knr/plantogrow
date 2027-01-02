import { create } from 'zustand';
import { DEFAULT_SETTINGS, NEWS, PIPELINE_STAGES, POINTS, listById } from './config';
import { db } from './lib/db';
import { dayAfter, doneOn, dueForHorizon, isRepeating, kindOf, today, tomorrow, uid } from './lib/logic';
import { isLong, lastWorked, rollOver, withWork } from './lib/progress';
import type { Decision, HistoryEvent, Horizon, Item, MissReason, NightChoice, Progress, Settings, Slot, Step, WeekNote } from './types';

export type NewItem = Partial<Omit<Item, 'id' | 'createdAt' | 'updatedAt' | 'status'>> & { title: string };

export type ReviewAction = 'done' | 'tomorrow' | 'backlog' | 'drop';

export interface BackupFile {
  app: 'personal-assist';
  version: 1;
  exportedAt: string;
  items: Item[];
  events: HistoryEvent[];
  settings: Settings;
  progress: Progress;
}

interface State {
  ready: boolean;
  items: Item[];
  events: HistoryEvent[];
  settings: Settings;
  progress: Progress;
  /** last completion, used to trigger a celebration */
  lastWin?: { at: number; big: boolean };

  load: () => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  completeOnboarding: (patch: Partial<Settings>, firstItems: string[]) => Promise<void>;

  addItem: (data: NewItem) => Promise<Item>;
  updateItem: (id: string, patch: Partial<Item>) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  toggleDone: (id: string) => Promise<void>;
  checkIn: (id: string, date?: string) => Promise<void>;
  advanceStage: (id: string) => Promise<void>;

  setSteps: (id: string, steps: Step[]) => Promise<void>;
  toggleStep: (id: string, stepId: string) => Promise<void>;
  /** long tasks: save how far it is. `done`: that was it for the day; `date`: the day it was done on */
  saveProgress: (id: string, patch: Partial<Pick<Item, 'pct' | 'steps' | 'count' | 'extra' | 'nextStep'>>, o?: { note?: string; done?: boolean; date?: string }) => Promise<void>;
  /** a new day has started: bring back long tasks that moved */
  newDay: () => Promise<void>;
  decide: (id: string, d: Decision) => Promise<void>;
  saveWeek: (weekStart: string, patch: WeekNote) => Promise<void>;
  closeWeek: (weekStart: string, goals: string[]) => Promise<void>;

  setPlan: (picks: { id: string; slot?: Slot; nextStep?: string }[]) => Promise<void>;
  reviewItem: (id: string, action: ReviewAction, reason?: MissReason, nextStep?: string) => Promise<void>;
  closeDay: (mit?: string) => Promise<void>;
  logFocus: (minutes: number, itemId?: string) => Promise<void>;
  /** bedtime: give an unfinished item of `day` a place to go */
  settleItem: (id: string, to: NightChoice, day: string) => Promise<void>;

  exportData: () => BackupFile;
  importData: (data: BackupFile) => Promise<void>;
  eraseAll: () => Promise<void>;
}

const now = () => new Date().toISOString();

/** A reminder time needs a day: today if the time is still ahead, else tomorrow */
function dateForReminder(item: Pick<Item, 'listId' | 'remindAt' | 'due' | 'plannedFor' | 'status'>): string | undefined {
  if (!item.remindAt || item.due || item.plannedFor || item.status !== 'open' || isRepeating(item)) return item.due;
  const [h, m] = item.remindAt.split(':').map(Number);
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes() < h * 60 + m ? today() : tomorrow();
}

async function saveKV(key: string, value: unknown) {
  await db.kv.put({ key, value });
}

async function logEvent(e: Omit<HistoryEvent, 'id'>): Promise<HistoryEvent> {
  const id = await db.events.add(e as HistoryEvent);
  return { ...e, id: id as number };
}

export function isBackupFile(x: unknown): x is BackupFile {
  const b = x as BackupFile;
  return !!b && b.app === 'personal-assist' && Array.isArray(b.items) && Array.isArray(b.events) && !!b.settings;
}

export const useStore = create<State>((set, get) => {
  const putItem = async (item: Item) => {
    await db.items.put(item);
    set({ items: get().items.map((i) => (i.id === item.id ? item : i)) });
  };
  const addPoints = async (n: number) => {
    const progress = { ...get().progress, points: Math.max(0, get().progress.points + n) };
    set({ progress });
    await saveKV('progress', progress);
  };
  const pushEvent = async (e: Omit<HistoryEvent, 'id'>) => {
    const saved = await logEvent(e);
    set({ events: [...get().events, saved] });
  };
  const markDay = async (date: string, patch: Progress['days'][string]) => {
    const days = { ...get().progress.days, [date]: { ...get().progress.days[date], ...patch } };
    const progress = { ...get().progress, days };
    set({ progress });
    await saveKV('progress', progress);
  };
  /** remove the most recent matching event (for undo) */
  const dropEvent = async (itemId: string, type: HistoryEvent['type'], date: string) => {
    const ev = [...get().events].reverse().find((e) => e.itemId === itemId && e.type === type && e.date === date);
    if (!ev?.id) return;
    await db.events.delete(ev.id);
    set({ events: get().events.filter((e) => e.id !== ev.id) });
  };

  /** a long task kept its day, once per day */
  const winDay = async (item: Item, date: string) => {
    if (get().events.some((e) => e.type === 'progress' && e.itemId === item.id && e.date === date)) return;
    await pushEvent({ date, type: 'progress', itemId: item.id, listId: item.listId });
    await addPoints(POINTS.progress);
  };

  return {
    ready: false,
    items: [],
    events: [],
    settings: DEFAULT_SETTINGS,
    progress: { points: 0, days: {} },

    load: async () => {
      const [items, events, s, p] = await Promise.all([
        db.items.toArray(),
        db.events.toArray(),
        db.kv.get('settings'),
        db.kv.get('progress'),
      ]);
      // once: an item dated later that was put in today's Top 3 belongs to its own day's Top 3
      const fixed = await db.kv.get('fix-top3-day');
      if (!fixed) {
        const t = today();
        for (const i of items) {
          if (i.status === 'open' && i.plannedFor && i.due && i.plannedFor >= t && i.due > i.plannedFor) {
            i.plannedFor = i.due;
            await db.items.put(i);
          }
        }
        await db.kv.put({ key: 'fix-top3-day', value: true });
      }
      set({
        items,
        events,
        settings: { ...DEFAULT_SETTINGS, ...((s?.value as Settings) ?? {}) },
        progress: (p?.value as Progress) ?? { points: 0, days: {} },
        ready: true,
      });
      await get().newDay();
    },

    newDay: async () => {
      for (const i of get().items) {
        const r = rollOver(i);
        if (!r) continue;
        await putItem(r.item);
        await winDay(r.item, r.wonOn);
      }
    },

    saveProgress: async (id, patch, o = {}) => {
      const item = get().items.find((i) => i.id === id);
      if (!item || item.status !== 'open') return;
      const t = today();
      const date = o.date ?? t;
      const next = withWork(item, { ...item, ...patch, nextStep: patch.nextStep?.trim() || item.nextStep, updatedAt: now() }, date, o.note);
      if (o.done) {
        next.snoozes = 0;
        if (date === t) next.dayDone = t;
        else if (next.plannedFor && next.plannedFor < t) next.plannedFor = t;
      }
      await putItem(next);
      if (!o.done) return;
      await winDay(next, date);
      const focus = get().items.filter((i) => i.plannedFor === t && i.status !== 'dropped');
      const big = date === t && next.plannedFor === t && focus.every((i) => i.status === 'done' || i.dayDone === t);
      set({ lastWin: { at: Date.now(), big } });
    },

    updateSettings: async (patch) => {
      const settings = { ...get().settings, ...patch };
      set({ settings });
      await saveKV('settings', settings);
    },

    completeOnboarding: async (patch, firstItems) => {
      for (const title of firstItems.map((t) => t.trim()).filter(Boolean)) {
        await get().addItem({ title, listId: 'do-today', horizon: 'today', plannedFor: today() });
      }
      await get().updateSettings({ ...patch, onboarded: true, seenNews: NEWS });
    },

    addItem: async (data) => {
      const listId = data.listId ?? 'inbox';
      const def = listById(listId);
      const horizon: Horizon = data.horizon ?? def.defaultHorizon ?? 'undecided';
      const item: Item = {
        ...data,
        id: uid(),
        listId,
        horizon,
        due: data.due ?? dueForHorizon(horizon),
        status: 'open',
        cadence: data.cadence ?? def.defaultCadence,
        routine: def.kind === 'habit' ? (data.routine ?? 'morning') : data.routine,
        stage: def.kind === 'pipeline' ? (data.stage ?? 0) : data.stage,
        log: isRepeating({ listId }) ? (data.log ?? []) : data.log,
        createdAt: now(),
        updatedAt: now(),
      };
      item.due = dateForReminder(item);
      await db.items.add(item);
      set({ items: [...get().items, item] });
      return item;
    },

    updateItem: async (id, patch) => {
      const old = get().items.find((i) => i.id === id);
      if (!old) return;
      const next: Item = { ...old, ...patch, updatedAt: now() };
      // moving to a list with its own behaviour fills its defaults
      if (patch.listId && patch.listId !== old.listId) {
        const def = listById(patch.listId);
        if (def.kind === 'habit') {
          next.cadence = next.cadence && ['daily', 'weekdays', 'weekends', 'weekly'].includes(next.cadence) ? next.cadence : 'daily';
          next.routine = next.routine ?? 'morning';
          next.log = next.log ?? [];
        }
        if (def.kind === 'recurring') {
          next.cadence = next.cadence && ['weekly', 'monthly', 'quarterly', 'yearly'].includes(next.cadence) ? next.cadence : 'monthly';
          next.log = next.log ?? [];
        }
        if (def.kind === 'pipeline' && next.stage === undefined) next.stage = 0;
      }
      if (patch.horizon && !('due' in patch)) next.due = dueForHorizon(patch.horizon) ?? (['today', 'tomorrow'].includes(old.horizon) ? undefined : old.due);
      if (patch.remindAt) next.due = dateForReminder(next);
      await putItem(withWork(old, next));
    },

    deleteItem: async (id) => {
      await db.items.delete(id);
      set({ items: get().items.filter((i) => i.id !== id) });
    },

    toggleDone: async (id) => {
      const item = get().items.find((i) => i.id === id);
      if (!item) return;
      if (isRepeating(item)) return get().checkIn(id);
      const t = today();
      if (item.status === 'done') {
        await putItem({ ...item, status: 'open', doneAt: undefined, updatedAt: now() });
        await dropEvent(id, 'done', item.doneAt?.slice(0, 10) ?? t);
        await addPoints(-POINTS.done);
        return;
      }
      const done: Item = { ...item, status: 'done', doneAt: now(), updatedAt: now() };
      if (kindOf(item) === 'pipeline') done.stage = PIPELINE_STAGES.length - 1;
      await putItem(done);
      await pushEvent({ date: t, type: 'done', itemId: id, listId: item.listId });
      await addPoints(POINTS.done);
      const focus = get().items.filter((i) => i.plannedFor === t);
      const big = focus.length > 0 && focus.every((i) => i.status === 'done' || i.dayDone === t) && item.plannedFor === t;
      set({ lastWin: { at: Date.now(), big } });
    },

    checkIn: async (id, date = today()) => {
      const item = get().items.find((i) => i.id === id);
      if (!item) return;
      const log = item.log ?? [];
      if (doneOn(item, date)) {
        await putItem({ ...item, log: log.filter((d) => d !== date), updatedAt: now() });
        await dropEvent(id, 'habit', date);
        await addPoints(-POINTS.habit);
        return;
      }
      await putItem({ ...item, log: [...log, date], updatedAt: now() });
      await pushEvent({ date, type: 'habit', itemId: id, listId: item.listId });
      await addPoints(POINTS.habit);
      set({ lastWin: { at: Date.now(), big: false } });
    },

    advanceStage: async (id) => {
      const item = get().items.find((i) => i.id === id);
      if (!item) return;
      const stage = (item.stage ?? 0) + 1;
      if (stage >= PIPELINE_STAGES.length - 1) return get().toggleDone(id);
      await putItem({ ...item, stage, updatedAt: now() });
    },

    setSteps: async (id, steps) => {
      const item = get().items.find((i) => i.id === id);
      if (item) await putItem(withWork(item, { ...item, steps, updatedAt: now() }));
    },

    toggleStep: async (id, stepId) => {
      const item = get().items.find((i) => i.id === id);
      if (!item) return;
      const steps = (item.steps ?? []).map((st) => (st.id === stepId ? { ...st, done: !st.done } : st));
      await putItem(withWork(item, { ...item, steps, updatedAt: now() }));
      if (steps.find((st) => st.id === stepId)?.done) set({ lastWin: { at: Date.now(), big: false } });
    },

    decide: async (id, d) => {
      const item = get().items.find((i) => i.id === id);
      if (!item) return;
      if (d === 'drop') {
        await putItem({ ...item, status: 'dropped', plannedFor: undefined, updatedAt: now() });
        await pushEvent({ date: today(), type: 'dropped', itemId: id, listId: item.listId });
        return;
      }
      await putItem({
        ...item,
        horizon: d === 'week' ? 'week' : 'long',
        due: d === 'later' || (item.due && item.due < today()) ? undefined : item.due,
        plannedFor: undefined,
        snoozes: 0,
        updatedAt: now(),
      });
    },

    saveWeek: async (weekStart, patch) => {
      const weeks = { ...(get().progress.weeks ?? {}) };
      weeks[weekStart] = { ...weeks[weekStart], ...patch };
      const progress = { ...get().progress, weeks };
      set({ progress });
      await saveKV('progress', progress);
    },

    closeWeek: async (weekStart, goals) => {
      for (const id of goals) {
        const item = get().items.find((i) => i.id === id);
        if (item) await putItem({ ...item, horizon: 'week', starred: true, snoozes: 0, updatedAt: now() });
      }
      if (!get().progress.weeks?.[weekStart]?.reviewed) {
        await get().saveWeek(weekStart, { reviewed: true });
        await addPoints(POINTS.review * 2);
      }
    },

    setPlan: async (picks) => {
      const t = today();
      const ids = new Set(picks.map((p) => p.id));
      for (const item of get().items) {
        const pick = picks.find((p) => p.id === item.id);
        if (pick) {
          await putItem({
            ...item,
            plannedFor: t,
            plannedSlot: pick.slot,
            nextStep: pick.nextStep?.trim() ? pick.nextStep.trim() : item.nextStep,
            updatedAt: now(),
          });
        } else if (item.plannedFor === t && !ids.has(item.id) && item.status === 'open') {
          await putItem({ ...item, plannedFor: undefined, plannedSlot: undefined });
        }
      }
      if (!get().progress.days[t]?.planned) {
        await markDay(t, { planned: true });
        await pushEvent({ date: t, type: 'planned' });
        await addPoints(POINTS.plan);
      }
    },

    reviewItem: async (id, action, reason, nextStep) => {
      const item = get().items.find((i) => i.id === id);
      if (!item) return;
      const t = today();
      const step = nextStep?.trim() ? nextStep.trim() : item.nextStep;
      if (action === 'done') {
        await putItem({ ...item, nextStep: step });
        return get().toggleDone(id);
      }
      const date = item.plannedFor && item.plannedFor < t ? item.plannedFor : t;
      if (action === 'drop') {
        await putItem({ ...item, status: 'dropped', plannedFor: undefined, nextStep: step, updatedAt: now() });
        await pushEvent({ date, type: 'missed', itemId: id, listId: item.listId, reason: reason ?? 'not-needed' });
        return;
      }
      const moved: Item = {
        ...item,
        nextStep: step,
        snoozes: (item.snoozes ?? 0) + 1,
        plannedSlot: undefined,
        updatedAt: now(),
      };
      if (action === 'tomorrow') {
        const tm = item.plannedFor && item.plannedFor < t ? t : tomorrow();
        moved.plannedFor = tm;
        // the date of a long task is when it should be finished, so it stays
        if (!isLong(item) || (item.due && item.due <= t)) {
          moved.due = tm;
          moved.horizon = 'tomorrow';
        }
      } else {
        moved.plannedFor = undefined;
        if (moved.due && moved.due <= t) moved.due = undefined;
        if (moved.horizon === 'today' || moved.horizon === 'tomorrow') moved.horizon = 'week';
      }
      await putItem(moved);
      await pushEvent({ date, type: 'missed', itemId: id, listId: item.listId, reason });
    },

    settleItem: async (id, to, day) => {
      const item = get().items.find((i) => i.id === id);
      if (!item || item.status !== 'open' || isRepeating(item)) return;
      const next = dayAfter(day);
      const wasPlanned = !!item.plannedFor && item.plannedFor <= day;
      const long = isLong(item);
      // it moved today: going on tomorrow is the plan, not a miss
      const moved = long && lastWorked(item) === day;
      const patch: Partial<Item> =
        to === 'tomorrow'
          ? { ...(long && !item.due ? {} : { due: next, horizon: 'tomorrow' as const }), plannedFor: wasPlanned || (long && !item.due) ? next : item.plannedFor, plannedSlot: undefined, snoozes: moved ? 0 : (item.snoozes ?? 0) + 1 }
          : to === 'later'
            ? { due: undefined, plannedFor: undefined, plannedSlot: undefined, horizon: ['today', 'tomorrow'].includes(item.horizon) ? 'week' : item.horizon }
            : { status: 'dropped', plannedFor: undefined };
      await putItem({ ...item, ...patch, updatedAt: now() });
      if (moved) await winDay(item, day);
      else if (wasPlanned) await pushEvent({ date: item.plannedFor!, type: 'missed', itemId: id, listId: item.listId });
    },

    logFocus: async (minutes, itemId) => {
      if (minutes < 1) return;
      const item = itemId ? get().items.find((i) => i.id === itemId) : undefined;
      await pushEvent({ date: today(), type: 'focus', itemId: item?.id, listId: item?.listId, minutes: Math.round(minutes), at: new Date().toISOString() });
      await addPoints(POINTS.focus);
    },

    closeDay: async (mit) => {
      const t = today();
      if (mit?.trim()) {
        await get().addItem({ title: mit.trim(), listId: 'do-today', horizon: 'tomorrow', starred: true });
      }
      if (!get().progress.days[t]?.reviewed) {
        await markDay(t, { reviewed: true, mit: mit?.trim() || undefined });
        await pushEvent({ date: t, type: 'reviewed' });
        await addPoints(POINTS.review);
      }
    },

    exportData: () => {
      const { items, events, settings, progress } = get();
      return { app: 'personal-assist', version: 1, exportedAt: now(), items, events, settings, progress };
    },

    importData: async (data) => {
      if (!isBackupFile(data)) throw new Error('This file is not a PlanToGrow backup.');
      await db.transaction('rw', db.items, db.events, db.kv, async () => {
        await db.items.clear();
        await db.events.clear();
        await db.items.bulkPut(data.items);
        await db.events.bulkPut(data.events);
        await db.kv.put({ key: 'settings', value: { ...DEFAULT_SETTINGS, ...data.settings, seenNews: get().settings.seenNews, lastBackupAt: [data.exportedAt, get().settings.lastBackupAt].filter(Boolean).sort().at(-1) } });
        await db.kv.put({ key: 'progress', value: data.progress ?? { points: 0, days: {} } });
      });
      await get().load();
    },

    eraseAll: async () => {
      await db.transaction('rw', db.items, db.events, db.kv, async () => {
        await db.items.clear();
        await db.events.clear();
        await db.kv.clear();
      });
      await get().load();
    },
  };
});
