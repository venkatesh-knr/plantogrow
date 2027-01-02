import { useEffect } from 'react';
import { useStore } from '../store';
import { useUI } from '../ui-store';
import { isDueToday, isRepeating, today } from './logic';
import { NIGHT_TIME, isNative } from './native';

/**
 * Reminders while the app is open (or installed and running in the background
 * on some phones). True push reminders when the app is closed need a server,
 * which is out of scope for this private, no-server version.
 */
const KEY = 'pa-notified';

function loadSent(): Set<string> {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as { day: string; keys: string[] }) : null;
    return new Set(v && v.day === today() ? v.keys : []);
  } catch {
    return new Set();
  }
}
function saveSent(s: Set<string>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ day: today(), keys: [...s] }));
  } catch {
    /* storage may be blocked; reminders still work for this session */
  }
}

const hhmm = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function useReminders() {
  const say = useUI((s) => s.say);
  useEffect(() => {
    if (isNative()) return; // the Android app schedules real reminders instead (lib/native.ts)
    const check = () => {
      const { items, settings, progress, ready } = useStore.getState();
      if (!ready || !settings.onboarded) return;
      const now = hhmm();
      const t = today();
      const sent = loadSent();
      const fire = (key: string, title: string, body: string) => {
        if (sent.has(key)) return;
        sent.add(key);
        saveSent(sent);
        if (settings.notifications && 'Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(title, { body, icon: './icon-192.png', tag: key });
          } catch {
            say(`${title}: ${body}`);
          }
        } else {
          say(`${title}: ${body}`);
        }
      };
      if (now >= settings.planTime && !progress.days[t]?.planned) fire('plan', 'Plan your day', 'Pick your top 3 for today. 2 minutes.');
      if (now >= settings.reviewTime && !progress.days[t]?.reviewed) fire('review', 'Evening review', 'How did today go? 1 minute.');
      const night = settings.nightTime ?? NIGHT_TIME;
      if (settings.nightReminder && night >= '04:00' && now >= night && !settings.nightLog?.some((n) => n.date === t))
        fire('night', 'Tonight', 'A line about today, and put down what is still open. 3 minutes.');
      for (const i of items) {
        if (!i.remindAt || i.status !== 'open' || now < i.remindAt) continue;
        const due = isRepeating(i) ? isDueToday(i) && !(i.log ?? []).includes(t) : i.due === t || i.plannedFor === t;
        if (due) fire(`item:${i.id}`, 'Reminder', i.title);
      }
    };
    check();
    const timer = setInterval(check, 30_000);
    const onVis = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [say]);
}
