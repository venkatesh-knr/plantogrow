import { formatDistanceToNow, parseISO } from 'date-fns';
import { ChevronLeft, Lock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, Card, Overline, Toggle, cx } from '../components/ui';
import { AREAS, ROUTINES, listLabel } from '../config';
import { hourLabel } from '../lib/logic';
import { exactAlarmsAllowed, isNative, openExactAlarmSetting, requestNotifications, saveFile, syncReminders } from '../lib/native';
import { href } from '../lib/router';
import { isBackupFile, useStore } from '../store';
import type { AreaId, Routine } from '../types';
import { useUI } from '../ui-store';

const csvCell = (v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function Settings() {
  const { settings, updateSettings, exportData, importData, eraseAll, items } = useStore();
  const say = useUI((s) => s.say);
  const fileRef = useRef<HTMLInputElement>(null);
  const [eraseStep, setEraseStep] = useState(0);
  const [pending, setPending] = useState<{ name: string; count: number; data: unknown } | null>(null);

  const backup = () => {
    const data = exportData();
    void saveFile(`plantogrow-backup-${data.exportedAt.slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json');
    updateSettings({ lastBackupAt: new Date().toISOString() });
    say('Backup downloaded');
  };

  const csv = () => {
    const head = ['title', 'list', 'status', 'when', 'due', 'important', 'first_step', 'note', 'link', 'created', 'done'];
    const rows = items.map((i) =>
      [i.title, listLabel(i.listId), i.status, i.horizon, i.due, i.starred ? 'yes' : '', i.nextStep, i.note, i.link, i.createdAt, i.doneAt].map(csvCell).join(','),
    );
    void saveFile('plantogrow-lists.csv', [head.join(','), ...rows].join('\n'), 'text/csv');
  };

  const pick = async (f?: File) => {
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!isBackupFile(data)) throw new Error();
      setPending({ name: f.name, count: data.items.length, data });
    } catch {
      say("That file isn't a PlanToGrow backup.");
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const [exact, setExact] = useState<boolean | null>(null);
  useEffect(() => {
    exactAlarmsAllowed().then(setExact);
    const on = () => document.visibilityState === 'visible' && exactAlarmsAllowed().then(setExact);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  const notifyToggle = async (v: boolean) => {
    if (v) {
      const ok = await requestNotifications();
      await updateSettings({ notifications: ok });
      if (!ok) say(isNative() ? 'Notifications are off for PlanToGrow in Android settings.' : 'Notifications are blocked in your browser settings.');
    } else await updateSettings({ notifications: false });
    void syncReminders();
  };

  const setHours = (r: Routine, idx: 0 | 1, v: number) => {
    const cur = settings.routineHours[r];
    const next: [number, number] = idx === 0 ? [v, cur[1]] : [cur[0], v];
    updateSettings({ routineHours: { ...settings.routineHours, [r]: next } });
  };

  const row = 'flex min-h-13 items-center justify-between gap-3 border-t border-slate-100 first:border-0 text-[15px]';
  const sel = 'h-10 rounded-lg border border-line bg-white px-2 text-sm';

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-5 pb-32 pt-6">
      <div className="flex items-center gap-3">
        <a href={href({ name: 'today' })} aria-label="Back to Today" className="grid h-10 w-10 place-items-center rounded-xl bg-white">
          <ChevronLeft size={20} />
        </a>
        <h1 className="font-display text-[26px] font-semibold">Settings</h1>
      </div>

      <Overline>You and your day</Overline>
      <Card className="flex flex-col px-4">
        <label className={row}>
          <span>Your name</span>
          <input className={cx(sel, 'w-40')} value={settings.name} onChange={(e) => updateSettings({ name: e.target.value })} />
        </label>
        <label className={row}>
          <span>Plan my day reminder</span>
          <input type="time" className={sel} value={settings.planTime} onChange={(e) => updateSettings({ planTime: e.target.value })} />
        </label>
        <label className={row}>
          <span>Evening review reminder</span>
          <input type="time" className={sel} value={settings.reviewTime} onChange={(e) => updateSettings({ reviewTime: e.target.value })} />
        </label>
        <div className={row}>
          <span>Notifications</span>
          <Toggle on={settings.notifications} onChange={notifyToggle} label="Notifications" />
        </div>
        <label className={row}>
          <span>Top items per day</span>
          <select className={sel} value={settings.focusLimit} onChange={(e) => updateSettings({ focusLimit: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className={row}>
          <span>Item needs a decision after</span>
          <select className={sel} value={settings.staleDays} onChange={(e) => updateSettings({ staleDays: Number(e.target.value) })}>
            {[7, 14, 21, 30, 60].map((n) => (
              <option key={n} value={n}>
                {n} days
              </option>
            ))}
          </select>
        </label>
      </Card>
      {isNative() && settings.notifications && exact === false && (
        <button onClick={openExactAlarmSetting} className="-mt-1 flex flex-col gap-1 rounded-2xl bg-amber-50 p-3.5 text-left text-amber-950">
          <span className="text-sm font-semibold">Allow on-time reminders</span>
          <span className="text-[13px]">Android may delay reminders by a few minutes. Tap to allow "Alarms &amp; reminders" for PlanToGrow.</span>
        </button>
      )}
      <p className="-mt-2 text-xs text-muted">
        {isNative()
          ? 'Reminders are scheduled on this phone and arrive even when the app is closed. Open the app at least once every two weeks to keep them coming.'
          : 'In the web version, reminders show only while the app is open. Install the Android app for reminders when it is closed.'}
      </p>

      <Overline>Routine hours</Overline>
      <Card className="flex flex-col px-4">
        {ROUTINES.map((r) => (
          <div key={r.id} className={row}>
            <span>{r.label}</span>
            <span className="flex items-center gap-1.5 text-sm">
              <select aria-label={`${r.label} starts`} className={sel} value={settings.routineHours[r.id][0]} onChange={(e) => setHours(r.id, 0, Number(e.target.value))}>
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {hourLabel(h)}
                  </option>
                ))}
              </select>
              to
              <select aria-label={`${r.label} ends`} className={sel} value={settings.routineHours[r.id][1]} onChange={(e) => setHours(r.id, 1, Number(e.target.value))}>
                {Array.from({ length: 24 }, (_, h) => h + 1).map((h) => (
                  <option key={h} value={h}>
                    {hourLabel(h)}
                  </option>
                ))}
              </select>
            </span>
          </div>
        ))}
      </Card>

      <Overline>Lists shown first</Overline>
      <Card className="flex flex-wrap gap-2 p-4">
        {AREAS.map((a) => {
          const on = settings.areas.includes(a.id);
          return (
            <button
              key={a.id}
              aria-pressed={on}
              onClick={() => updateSettings({ areas: on ? settings.areas.filter((x) => x !== a.id) : ([...settings.areas, a.id] as AreaId[]) })}
              className={cx('min-h-9 rounded-full px-3.5 text-[13px]', on ? 'bg-brand font-semibold text-white' : 'border border-line')}
            >
              {a.name}
            </button>
          );
        })}
      </Card>

      <Overline>Your data</Overline>
      <div className="flex gap-2.5 rounded-2xl bg-brand-soft p-3.5 text-[13px] leading-5 text-indigo-950">
        <Lock size={18} className="mt-0.5 flex-none" aria-hidden="true" />
        <span>
          Everything stays on this device. No account, no cloud. Clearing your browser data deletes it, so download a backup now and then.
          <b> Last backup: {settings.lastBackupAt ? formatDistanceToNow(parseISO(settings.lastBackupAt), { addSuffix: true }) : 'never'}.</b>
        </span>
      </div>
      <Card className="flex flex-col px-4">
        <button className={cx(row, 'font-semibold text-brand')} onClick={backup}>
          Download backup (JSON)
        </button>
        <button className={row} onClick={() => fileRef.current?.click()}>
          Restore from backup
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => pick(e.target.files?.[0])} />
        <button className={row} onClick={csv}>
          Export lists as CSV
        </button>
        <button className={cx(row, 'text-rose-700')} onClick={() => setEraseStep(1)}>
          Erase all data on this device
        </button>
      </Card>

      {pending && (
        <Card className="flex flex-col gap-3 border-2 border-amber-300 p-4">
          <span className="text-[15px]">
            Restore <b>{pending.name}</b> with {pending.count} items? This replaces everything currently in the app.
          </span>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button
              onClick={async () => {
                await importData(pending.data as never);
                setPending(null);
                say('Backup restored');
              }}
            >
              Replace and restore
            </Button>
          </div>
        </Card>
      )}

      {eraseStep > 0 && (
        <Card className="flex flex-col gap-3 border-2 border-rose-300 p-4">
          <span className="text-[15px]">
            Erase all lists, habits and history from this device? <b>This can't be undone.</b> Download a backup first if you might want it back.
          </span>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setEraseStep(0)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await eraseAll();
                setEraseStep(0);
              }}
            >
              Erase everything
            </Button>
          </div>
        </Card>
      )}
      <p className="text-center text-xs text-muted">{`PlanToGrow · release 2 · ${isNative() ? 'Android app' : 'web app'} · data stored only on this device`}</p>
    </main>
  );
}
