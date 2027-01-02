import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import { addDays } from 'date-fns';
import { useStore } from '../store';
import type { AlertMode } from '../types';
import { habitDueOn } from './calendar';
import { fmt, isDueToday, kindOf, nextDue } from './logic';

/**
 * Android app only: reminders are scheduled on the phone itself, so they
 * arrive even when the app is closed. Nothing is sent to any server.
 */
export const isNative = () => Capacitor.isNativePlatform();

export const NIGHT_TIME = '22:15';
const DAYS_AHEAD = 14;
const CHANNEL = 'reminders';
/** Created by the app's own Android code (AlarmPlugin): alarm sound + long vibration */
const LOUD_CHANNEL = 'ptg_loud_v2';

/**
 * The app's own Android code (AlarmPlugin.java) schedules and shows every reminder:
 * notify = normal notification, loud = alarm sound ~30 s, alarm = rings until stopped.
 */
interface NativeReminder {
  id: number;
  at: number;
  title: string;
  body: string;
  route: string;
  mode: AlertMode | 'quiet';
  itemId?: string;
  keep?: boolean;
}
interface AlarmPlugin {
  schedule(o: { alarms: NativeReminder[] }): Promise<void>;
  cancelAll(): Promise<void>;
  cancel(o: { ids: number[] }): Promise<void>;
  replaceAll(o: { alarms: NativeReminder[] }): Promise<void>;
  status(): Promise<{ count: number; next?: number }>;
  history(): Promise<{ items: { title: string; mode: AlertMode; at: number; fired: number }[] }>;
  canUseFullScreen(): Promise<{ value: boolean }>;
  openFullScreenSettings(): Promise<void>;
  setSecure(o: { on: boolean }): Promise<void>;
  consumeRoute(): Promise<{ route?: string; done?: string[] }>;
}
const Alarm = registerPlugin<AlarmPlugin>('Alarm');

const channelFor = (mode: AlertMode | 'quiet') => (mode === 'loud' ? LOUD_CHANNEL : CHANNEL);
const ALERT_LABEL: Record<AlertMode, string> = { notify: 'notification', loud: 'loud reminder', alarm: 'alarm' };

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


/** Everything that should ring in the next two weeks, given the current data */
export function buildSchedule(now = new Date()): LocalNotificationSchema[] {
  const { items, settings, progress } = useStore.getState();
  if (!settings.onboarded) return [];
  const out: LocalNotificationSchema[] = [];
  const push = (key: string, when: Date, title: string, body: string, route: string, alert: AlertMode | 'quiet' = 'notify', itemId?: string) => {
    if (when.getTime() <= now.getTime() + 5_000) return;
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
    if (settings.nightReminder && !settings.nightLog?.some((n) => n.date === ds)) {
      const time = settings.nightTime ?? NIGHT_TIME;
      // a time after midnight belongs to the evening before
      push(`night:${ds}`, at(time < '04:00' ? fmt(addDays(day, 1)) : ds, time), 'Tonight', 'A line about today, and put down what is still open. 3 minutes.', '#/journal/night', 'quiet');
    }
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
    // the item's own date wins; "planned for" is used when there is no date, or the date has passed
    const t0 = fmt(now);
    const d = i.due && i.due >= t0 ? i.due : i.plannedFor && i.plannedFor >= t0 ? i.plannedFor : undefined;
    if (d && d >= fmt(now) && d <= last) push(`item:${i.id}:${d}`, at(d, i.remindAt), 'Reminder', i.title, '#/', i.alert, i.id);
  }
  return out.sort((a, b) => a.schedule!.at!.getTime() - b.schedule!.at!.getTime()).slice(0, MAX);
}

let syncing = false;
let alarmCount = 0;

const toNative = (n: LocalNotificationSchema): NativeReminder => ({
  id: n.id,
  at: n.schedule!.at!.getTime(),
  title: n.title,
  body: n.body,
  route: n.extra?.route ?? '#/',
  mode: n.extra?.alert ?? 'notify',
  itemId: n.extra?.itemId,
});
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
    // reminders from older versions of the app were set through the notifications plugin
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    const perm = await LocalNotifications.checkPermissions();
    if (!settings.notifications || perm.display !== 'granted') {
      await Alarm.replaceAll({ alarms: [] });
      alarmCount = 0;
      return;
    }
    await ensureChannel();
    const list = buildSchedule();
    // only what changed is touched, so a reminder due in the next minute is never lost
    await Alarm.replaceAll({ alarms: list.map(toNative) });
    alarmCount = list.filter((n) => n.extra?.alert === 'alarm').length;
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
  const [perm, st, exact, fullScreen] = await Promise.all([
    LocalNotifications.checkPermissions().catch(() => ({ display: 'prompt' as const })),
    Alarm.status().catch(() => ({ count: 0, next: undefined })),
    exactAlarmsAllowed(),
    fullScreenAllowed(),
  ]);
  const display = perm.display === 'granted' ? 'granted' : perm.display === 'denied' ? 'denied' : 'prompt';
  return { permission: display, enabled, exact, fullScreen, pending: st.count, alarms: alarmCount, next: st.next ? new Date(st.next) : undefined };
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
  const label = ALERT_LABEL[mode];
  await Alarm.schedule({
    alarms: [
      {
        id: 999_001 + ['notify', 'loud', 'alarm'].indexOf(mode),
        at: Date.now() + 10_000,
        title: `Test ${label}`,
        body: { notify: 'Reminders work on this phone.', loud: 'Loud reminders work on this phone.', alarm: 'Alarms work on this phone. Tap Stop to end it.' }[mode],
        route: '#/settings/reminders',
        mode,
        keep: true,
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

export interface FiredReminder {
  title: string;
  mode: AlertMode;
  /** when it was due (0 if unknown) */
  at?: Date;
  fired: Date;
}

/** The last reminders that rang on this phone, newest first */
export async function reminderHistory(): Promise<FiredReminder[]> {
  if (!isNative()) return [];
  try {
    const { items } = await Alarm.history();
    return items
      .map((i) => ({ title: i.title, mode: i.mode, at: i.at ? new Date(i.at) : undefined, fired: new Date(i.fired) }))
      .reverse();
  } catch {
    return [];
  }
}

/** Hide the screen from recent apps and screenshots (used for a locked journal) */
export async function setSecureScreen(on: boolean) {
  if (!isNative()) return;
  try {
    await Alarm.setSecure({ on });
  } catch {
    /* older build */
  }
}

const FOCUS_ID = 999_200;

/** Ring when a focus session or break ends, even with the screen off (Android) */
export async function scheduleFocusEnd(at: number, title: string, body: string, mode: AlertMode) {
  if (!isNative()) return;
  try {
    await Alarm.schedule({ alarms: [{ id: FOCUS_ID, at, title, body, route: '#/focus', mode, keep: true }] });
  } catch {
    /* older build */
  }
}
export async function cancelFocusEnd() {
  if (!isNative()) return;
  try {
    await Alarm.cancel({ ids: [FOCUS_ID] });
  } catch {
    /* older build */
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

/** Opened from a reminder, or items marked Done from a notification's button */
async function takeAlarmRoute() {
  try {
    const { route, done } = await Alarm.consumeRoute();
    const st = useStore.getState();
    for (const id of new Set(done ?? [])) {
      const item = st.items.find((i) => i.id === id);
      if (!item || item.status !== 'open') continue;
      const repeating = kindOf(item) === 'habit' || kindOf(item) === 'recurring';
      if (repeating && (item.log ?? []).includes(fmt(new Date()))) continue; // already checked in today
      await st.toggleDone(id);
    }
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
  subs.push(
    LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
      const route = a.notification.extra?.route;
      if (typeof route === 'string') window.location.hash = route;
    }),
  );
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
