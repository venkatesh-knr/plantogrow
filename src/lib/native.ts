import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import { addDays, isWeekend, startOfWeek } from 'date-fns';
import { useStore } from '../store';
import type { Item } from '../types';
import { fmt, isDueToday, kindOf, nextDue } from './logic';

/**
 * Android app only: reminders are scheduled on the phone itself, so they
 * arrive even when the app is closed. Nothing is sent to any server.
 */
export const isNative = () => Capacitor.isNativePlatform();

const DAYS_AHEAD = 14;
const MAX = 220;

const at = (date: string, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(`${date}T00:00:00`);
  d.setHours(h, m, 0, 0);
  return d;
};

/** stable positive 31-bit id from a string */
const idOf = (key: string) => {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 1) || 1;
};

function habitDueOn(h: Item, day: Date): boolean {
  const c = h.cadence ?? 'daily';
  if (c === 'weekdays') return !isWeekend(day);
  if (c === 'weekends') return isWeekend(day);
  if (c === 'weekly') {
    const ws = fmt(startOfWeek(day, { weekStartsOn: 1 }));
    return !(h.log ?? []).some((d) => d >= ws && d < fmt(day)) && day.getDay() === 1; // remind on Mondays
  }
  return true;
}

/** Everything that should ring in the next two weeks, given the current data */
export function buildSchedule(now = new Date()): LocalNotificationSchema[] {
  const { items, settings, progress } = useStore.getState();
  if (!settings.onboarded) return [];
  const out: LocalNotificationSchema[] = [];
  const push = (key: string, when: Date, title: string, body: string, route: string) => {
    if (when.getTime() <= now.getTime() + 30_000) return;
    out.push({
      id: idOf(key),
      title,
      body,
      schedule: { at: when, allowWhileIdle: true },
      smallIcon: 'ic_stat_notify',
      iconColor: '#0B7D63',
      extra: { route },
    });
  };

  for (let k = 0; k < DAYS_AHEAD; k++) {
    const day = addDays(now, k);
    const ds = fmt(day);
    if (!progress.days[ds]?.planned) push(`plan:${ds}`, at(ds, settings.planTime), 'Plan your day', 'Pick your top 3 for today. 2 minutes.', '#/plan');
    if (!progress.days[ds]?.reviewed) push(`review:${ds}`, at(ds, settings.reviewTime), 'Evening review', 'How did today go? 1 minute.', '#/review');
    for (const h of items) {
      if (kindOf(h) !== 'habit' || h.status !== 'open' || !h.remindAt) continue;
      if (!habitDueOn(h, day) || (h.log ?? []).includes(ds)) continue;
      push(`habit:${h.id}:${ds}`, at(ds, h.remindAt), h.title, h.stackAfter ? `Right ${h.stackAfter}` : 'Keep the streak going', '#/habits');
    }
  }
  const last = fmt(addDays(now, DAYS_AHEAD));
  for (const i of items) {
    if (i.status !== 'open' || !i.remindAt) continue;
    const kind = kindOf(i);
    if (kind === 'habit') continue;
    if (kind === 'recurring') {
      const d = isDueToday(i, now) ? fmt(now) : nextDue(i, now);
      if (d <= last) push(`talk:${i.id}:${d}`, at(d, i.remindAt), `Time to talk to ${i.title}`, 'Keep in touch', '#/list/talk-regular');
      continue;
    }
    const d = i.plannedFor && i.plannedFor >= fmt(now) ? i.plannedFor : i.due;
    if (d && d >= fmt(now) && d <= last) push(`item:${i.id}:${d}`, at(d, i.remindAt), 'Reminder', i.title, '#/');
  }
  return out.sort((a, b) => a.schedule!.at!.getTime() - b.schedule!.at!.getTime()).slice(0, MAX);
}

let syncing = false;
let again = false;

/** Replace every pending reminder with a fresh schedule */
export async function syncReminders() {
  if (!isNative()) return;
  if (syncing) {
    again = true;
    return;
  }
  syncing = true;
  try {
    const { settings } = useStore.getState();
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    if (!settings.notifications) return;
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;
    const list = buildSchedule();
    if (list.length) await LocalNotifications.schedule({ notifications: list });
  } catch (e) {
    console.warn('Could not schedule reminders', e);
  } finally {
    syncing = false;
    if (again) {
      again = false;
      void syncReminders();
    }
  }
}

/** Ask for notification permission (Android 13+ shows a prompt) */
export async function requestNotifications(): Promise<boolean> {
  if (isNative()) {
    const p = await LocalNotifications.requestPermissions();
    return p.display === 'granted';
  }
  if (!('Notification' in window)) return false;
  return (await Notification.requestPermission()) === 'granted';
}

/** Android 12+: reminders ring on the minute only with the "Alarms & reminders" permission */
export async function exactAlarmsAllowed(): Promise<boolean | null> {
  if (!isNative()) return null;
  try {
    return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted';
  } catch {
    return null;
  }
}
export async function openExactAlarmSetting() {
  try {
    await LocalNotifications.changeExactNotificationSetting();
  } catch {
    /* older Android: nothing to change */
  }
}

/** Save a file: download on the web, share sheet (Drive, Files, WhatsApp…) on Android */
export async function saveFile(name: string, text: string, type: string) {
  if (isNative()) {
    const res = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, url: res.uri, dialogTitle: 'Save your PlanToGrow file' });
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Wire up Android: back button, tapping a reminder, keeping the schedule fresh */
export function initNative(handlers: { back: () => boolean }) {
  if (!isNative()) return () => undefined;
  const subs: Promise<{ remove: () => Promise<void> }>[] = [];
  subs.push(
    App.addListener('backButton', () => {
      if (handlers.back()) return; // closed a sheet
      const h = window.location.hash;
      if (h && h !== '#/' && h !== '#') window.history.back();
      else App.minimizeApp();
    }),
  );
  subs.push(App.addListener('resume', () => void syncReminders()));
  subs.push(
    LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
      const route = a.notification.extra?.route;
      if (typeof route === 'string') window.location.hash = route;
    }),
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const unsub = useStore.subscribe((s, prev) => {
    if (s.items === prev.items && s.settings === prev.settings && s.progress === prev.progress) return;
    clearTimeout(timer);
    timer = setTimeout(() => void syncReminders(), 1500);
  });
  void syncReminders();
  return () => {
    unsub();
    clearTimeout(timer);
    subs.forEach((p) => p.then((s) => s.remove()));
  };
}
