import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import { addDays, isWeekend, startOfWeek } from 'date-fns';
import { useStore } from '../store';
import type { AlertMode, Item } from '../types';
import { fmt, isDueToday, kindOf, nextDue } from './logic';

/**
 * Android app only: reminders are scheduled on the phone itself, so they
 * arrive even when the app is closed. Nothing is sent to any server.
 */
export const isNative = () => Capacitor.isNativePlatform();

const DAYS_AHEAD = 14;
const CHANNEL = 'reminders';
/** Created by the app's own Android code (AlarmPlugin): alarm sound + long vibration */
const LOUD_CHANNEL = 'ptg_loud';
const SNOOZE_MIN = 10;

/** Our small Android plugin for "Alarm" reminders: rings until stopped, full screen */
interface AlarmPlugin {
  schedule(o: { alarms: { id: number; at: number; title: string; body: string; route: string; keep?: boolean }[] }): Promise<void>;
  cancelAll(): Promise<void>;
  canUseFullScreen(): Promise<{ value: boolean }>;
  openFullScreenSettings(): Promise<void>;
  consumeRoute(): Promise<{ route?: string }>;
}
const Alarm = registerPlugin<AlarmPlugin>('Alarm');

const channelFor = (mode: AlertMode) => (mode === 'loud' ? LOUD_CHANNEL : CHANNEL);

/** A high-importance channel so reminders pop up with sound and vibration */
async function ensureChannel() {
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL,
      name: 'Reminders',
      description: 'Plan my day, evening review, items and habits',
      importance: 5,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: '#0B7D63',
    });
  } catch {
    /* Android 7 and older have no channels */
  }
}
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
  const push = (key: string, when: Date, title: string, body: string, route: string, alert: AlertMode = 'notify', itemId?: string) => {
    if (when.getTime() <= now.getTime() + 30_000) return;
    out.push({
      id: idOf(key),
      title,
      body,
      schedule: { at: when, allowWhileIdle: true },
      smallIcon: 'ic_stat_notify',
      iconColor: '#0B7D63',
      channelId: channelFor(alert),
      actionTypeId: itemId ? 'item' : 'plain',
      extra: { route, alert, itemId },
    });
  };

  for (let k = 0; k < DAYS_AHEAD; k++) {
    const day = addDays(now, k);
    const ds = fmt(day);
    if (!progress.days[ds]?.planned) push(`plan:${ds}`, at(ds, settings.planTime), 'Plan your day', 'Pick your top 3 for today. 2 minutes.', '#/plan', settings.planAlert);
    if (!progress.days[ds]?.reviewed) push(`review:${ds}`, at(ds, settings.reviewTime), 'Evening review', 'How did today go? 1 minute.', '#/review', settings.reviewAlert);
    for (const h of items) {
      if (kindOf(h) !== 'habit' || h.status !== 'open' || !h.remindAt) continue;
      if (!habitDueOn(h, day) || (h.log ?? []).includes(ds)) continue;
      push(`habit:${h.id}:${ds}`, at(ds, h.remindAt), h.title, h.stackAfter ? `Right ${h.stackAfter}` : 'Keep the streak going', '#/habits', h.alert, h.id);
    }
  }
  const last = fmt(addDays(now, DAYS_AHEAD));
  for (const i of items) {
    if (i.status !== 'open' || !i.remindAt) continue;
    const kind = kindOf(i);
    if (kind === 'habit') continue;
    if (kind === 'recurring') {
      const d = isDueToday(i, now) ? fmt(now) : nextDue(i, now);
      if (d <= last) push(`talk:${i.id}:${d}`, at(d, i.remindAt), `Time to talk to ${i.title}`, 'Keep in touch', '#/list/talk-regular', i.alert, i.id);
      continue;
    }
    const d = i.plannedFor && i.plannedFor >= fmt(now) ? i.plannedFor : i.due;
    if (d && d >= fmt(now) && d <= last) push(`item:${i.id}:${d}`, at(d, i.remindAt), 'Reminder', i.title, '#/', i.alert, i.id);
  }
  return out.sort((a, b) => a.schedule!.at!.getTime() - b.schedule!.at!.getTime()).slice(0, MAX);
}

let syncing = false;
let alarmCount = 0;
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
    // keep snoozed and test reminders; everything else is rebuilt below
    const stale = pending.notifications.filter((n) => !n.extra?.keep);
    if (stale.length) await LocalNotifications.cancel({ notifications: stale.map((n) => ({ id: n.id })) });
    await Alarm.cancelAll().catch(() => undefined);
    alarmCount = 0;
    if (!settings.notifications) return;
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;
    await ensureChannel();
    const list = buildSchedule();
    const alarms = list.filter((n) => n.extra?.alert === 'alarm');
    const notes = list.filter((n) => n.extra?.alert !== 'alarm');
    if (notes.length) await LocalNotifications.schedule({ notifications: notes });
    if (alarms.length) {
      await Alarm.schedule({
        alarms: alarms.map((n) => ({ id: n.id, at: n.schedule!.at!.getTime(), title: n.title, body: n.body, route: n.extra?.route ?? '#/' })),
      });
      alarmCount = alarms.length;
    }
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

export interface ReminderStatus {
  permission: 'granted' | 'denied' | 'prompt' | 'unknown';
  enabled: boolean;
  exact: boolean | null;
  /** Android 14+: may alarms show full screen over the lock screen */
  fullScreen: boolean | null;
  pending: number;
  alarms: number;
  next?: Date;
}

/** What's working, for the "Reminder check" in Settings */
export async function reminderStatus(): Promise<ReminderStatus> {
  const enabled = useStore.getState().settings.notifications;
  if (!isNative()) return { permission: 'unknown', enabled, exact: null, fullScreen: null, pending: 0, alarms: 0 };
  const [perm, pend, exact, fullScreen] = await Promise.all([
    LocalNotifications.checkPermissions().catch(() => ({ display: 'prompt' as const })),
    LocalNotifications.getPending().catch(() => ({ notifications: [] })),
    exactAlarmsAllowed(),
    fullScreenAllowed(),
  ]);
  const times = pend.notifications.map((n) => (n.schedule?.at ? new Date(n.schedule.at).getTime() : Infinity)).filter((t) => t !== Infinity);
  const display = perm.display === 'granted' ? 'granted' : perm.display === 'denied' ? 'denied' : 'prompt';
  return { permission: display, enabled, exact, fullScreen, pending: pend.notifications.length, alarms: alarmCount, next: times.length ? new Date(Math.min(...times)) : undefined };
}

/** Rings in 10 seconds, so you can check sound, pop-up and battery settings */
export async function sendTestReminder(mode: AlertMode = 'notify'): Promise<boolean> {
  if (!isNative()) {
    if ('Notification' in window && Notification.permission === 'granted') {
      setTimeout(() => new Notification('Test reminder', { body: 'Reminders work on this device.' }), 10_000);
      return true;
    }
    return false;
  }
  const perm = await LocalNotifications.checkPermissions();
  if (perm.display !== 'granted' && (await LocalNotifications.requestPermissions()).display !== 'granted') return false;
  await ensureChannel();
  if (mode === 'alarm') {
    await Alarm.schedule({
      alarms: [{ id: 999_002, at: Date.now() + 10_000, title: 'Test alarm', body: 'Alarms work on this phone. Tap Stop to end it.', route: '#/settings', keep: true }],
    });
    return true;
  }
  await LocalNotifications.schedule({
    notifications: [
      {
        id: mode === 'loud' ? 999_003 : 999_001,
        title: mode === 'loud' ? 'Test loud reminder' : 'Test reminder',
        body: 'Reminders work on this phone. You can close the app and still get them.',
        schedule: { at: new Date(Date.now() + 10_000), allowWhileIdle: true },
        smallIcon: 'ic_stat_notify',
        iconColor: '#0B7D63',
        channelId: channelFor(mode),
        actionTypeId: 'plain',
        extra: { route: '#/settings', alert: mode, keep: true },
      },
    ],
  });
  return true;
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

/** Android 14+: alarms show full screen only with "Full-screen notifications" access */
export async function fullScreenAllowed(): Promise<boolean | null> {
  if (!isNative()) return null;
  try {
    return (await Alarm.canUseFullScreen()).value;
  } catch {
    return null;
  }
}
export async function openFullScreenSetting() {
  try {
    await Alarm.openFullScreenSettings();
  } catch {
    /* nothing to open */
  }
}

/** Snooze or Done from the notification's buttons */
async function onAction(actionId: string, n: LocalNotificationSchema) {
  const extra = (n.extra ?? {}) as { route?: string; alert?: AlertMode; itemId?: string };
  if (actionId === 'snooze') {
    await LocalNotifications.schedule({
      notifications: [
        {
          ...n,
          id: (n.id + 7919) & 0x3fffffff,
          schedule: { at: new Date(Date.now() + SNOOZE_MIN * 60_000), allowWhileIdle: true },
          smallIcon: 'ic_stat_notify',
          iconColor: '#0B7D63',
          channelId: channelFor(extra.alert ?? 'notify'),
          extra: { ...extra, keep: true },
        },
      ],
    });
    return;
  }
  if (actionId === 'done' && extra.itemId) {
    const item = useStore.getState().items.find((i) => i.id === extra.itemId);
    if (item && item.status === 'open') await useStore.getState().toggleDone(item.id);
    return;
  }
  if (typeof extra.route === 'string') window.location.hash = extra.route;
}

/** Opened from an alarm's "Open PlanToGrow" button */
async function takeAlarmRoute() {
  try {
    const { route } = await Alarm.consumeRoute();
    if (route) window.location.hash = route;
  } catch {
    /* plugin missing (older build) */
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
  subs.push(
    App.addListener('resume', () => {
      void takeAlarmRoute();
      void syncReminders();
    }),
  );
  subs.push(LocalNotifications.addListener('localNotificationActionPerformed', (a) => void onAction(a.actionId, a.notification)));
  void LocalNotifications.registerActionTypes({
    types: [
      { id: 'item', actions: [{ id: 'done', title: 'Done' }, { id: 'snooze', title: `Snooze ${SNOOZE_MIN} min` }] },
      { id: 'plain', actions: [{ id: 'snooze', title: `Snooze ${SNOOZE_MIN} min` }] },
    ],
  }).catch(() => undefined);
  void takeAlarmRoute();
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
