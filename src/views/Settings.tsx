import { formatDistanceToNow, parseISO } from 'date-fns';
import { Bell, ChevronLeft, ChevronRight, CircleHelp, HardDrive, ListChecks, Lock, LockKeyhole, Moon, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BedtimeSettings, LockSettings } from '../components/JournalSettings';
import { LockScreen } from '../components/Lock';
import { Button, Card, Overline, Sheet, Toggle, cx, inputCls } from '../components/ui';
import { useJournal } from '../journal-store';
import { eraseEverything, makeBackup, restoreBackup, type FullBackup } from '../lib/backup';
import { isLocked, useLock } from '../lib/lock';
import { ALERT_MODES, AREAS, NEWS, ROUTINES, listLabel } from '../config';
import { hourLabel, time12 } from '../lib/logic';
import { NIGHT_TIME, exactAlarmsAllowed, isNative, openExactAlarmSetting, openFullScreenSetting, reminderHistory, reminderStatus, type FiredReminder, requestNotifications, saveFile, sendTestReminder, syncReminders, type ReminderStatus } from '../lib/native';
import { href, type SettingsSection } from '../lib/router';
import { isBackupFile, useStore } from '../store';
import type { AlertMode, AreaId, Routine } from '../types';
import { useUI } from '../ui-store';

const csvCell = (v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function Settings({ section }: { section?: SettingsSection }) {
  const { settings, updateSettings, items } = useStore();
  const entries = useJournal((s) => s.entries);
  const notes = useJournal((s) => s.notes);
  const notesPin = useLock((s) => !!s.config?.notes);
  const lock = useLock((s) => s.config);
  const hasLock = !!lock;
  const locked = useLock(isLocked);
  const [askPw, setAskPw] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [working, setWorking] = useState(false);
  const say = useUI((s) => s.say);
  const fileRef = useRef<HTMLInputElement>(null);
  const [eraseStep, setEraseStep] = useState(0);
  const [pending, setPending] = useState<{ name: string; count: number; data: FullBackup } | null>(null);

  const backup = async (journal: Parameters<typeof makeBackup>[0]) => {
    setWorking(true);
    const data = await makeBackup(journal);
    setWorking(false);
    closePw();
    void saveFile(`plantogrow-backup-${data.exportedAt.slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json');
    updateSettings({ lastBackupAt: new Date().toISOString() });
    say('Backup downloaded');
  };

  const closePw = () => {
    setAskPw(false);
    setPw('');
    setPw2('');
  };
  // a locked journal never goes into a backup as readable text
  const startBackup = () => (hasLock && (entries.length || (notesPin && notes.length)) ? setAskPw(true) : void backup({ mode: 'plain' }));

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
      setPw('');
      setPending({ name: f.name, count: data.items.length, data });
    } catch {
      say("That file isn't a PlanToGrow backup.");
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const [exact, setExact] = useState<boolean | null>(null);
  const [status, setStatus] = useState<ReminderStatus | null>(null);
  const [fired, setFired] = useState<FiredReminder[]>([]);
  const refreshStatus = () => {
    reminderStatus().then(setStatus);
    reminderHistory().then(setFired);
  };
  useEffect(() => {
    refreshStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.notifications]);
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

  const noWayBack = !!lock && !lock.question && !lock.code;
  const backedUp = settings.lastBackupAt ? formatDistanceToNow(parseISO(settings.lastBackupAt), { addSuffix: true }) : '';
  const pages: { id: SettingsSection; icon: ReactNode; title: string; sub: string; warn?: boolean }[] = [
    {
      id: 'reminders',
      icon: <Bell size={20} />,
      title: 'Reminders',
      sub: !settings.notifications ? 'Off. Turn them on to be reminded' : isNative() && exact === false ? 'On, but may come late' : `On · plan ${time12(settings.planTime)}, review ${time12(settings.reviewTime)}`,
      warn: !settings.notifications || (isNative() && exact === false),
    },
    { id: 'planning', icon: <ListChecks size={20} />, title: 'Planning and lists', sub: `Top ${settings.focusLimit} a day, routine hours, list order` },
    {
      id: 'privacy',
      icon: <LockKeyhole size={20} />,
      title: 'Privacy and PIN',
      sub: !lock ? 'No PIN yet' : noWayBack ? 'PIN on. Add a way back in, in case you forget it' : `PIN on for your journal${lock.notes ? ' and notes' : ''}`,
      warn: noWayBack,
    },
    { id: 'bedtime', icon: <Moon size={20} />, title: 'Tonight', sub: settings.nightReminder ? `Silent reminder at ${time12(settings.nightTime ?? NIGHT_TIME)}` : 'Bedtime reminder and prompts' },
    { id: 'data', icon: <HardDrive size={20} />, title: 'Backup and data', sub: backedUp ? `Last backup ${backedUp}` : 'No backup yet', warn: !backedUp },
  ];
  const link = 'flex min-h-16 w-full items-center gap-3.5 border-t border-slate-100 py-2.5 text-left first:border-0';
  const badge = 'grid h-10 w-10 flex-none place-items-center rounded-xl bg-brand-soft text-brand';

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-5 pb-32 pt-6">
      <div className="flex items-center gap-3">
        <a href={href(section ? { name: 'settings' } : { name: 'today' })} aria-label={section ? 'Back to Settings' : 'Back to Today'} className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-white">
          <ChevronLeft size={20} />
        </a>
        <h1 className="font-display text-[26px] font-semibold leading-tight">{section ? pages.find((p) => p.id === section)!.title : 'Settings'}</h1>
      </div>

      {!section && (
        <>
          <Card className="flex flex-col px-4">
            <label className={row}>
              <span>Your name</span>
              <input className={cx(sel, 'w-40')} value={settings.name} onChange={(e) => updateSettings({ name: e.target.value })} />
            </label>
            <div className={row}>
              <span>Theme</span>
              <span role="radiogroup" aria-label="Theme" className="flex gap-1 rounded-lg bg-slate-200/70 p-0.5">
                {(['system', 'light', 'dark'] as const).map((t) => (
                  <button
                    key={t}
                    role="radio"
                    aria-checked={(settings.theme ?? 'system') === t}
                    onClick={() => updateSettings({ theme: t })}
                    className={cx('min-h-9 rounded-md px-2.5 text-[13px]', (settings.theme ?? 'system') === t ? 'bg-white font-bold shadow-sm' : 'font-medium text-slate-600')}
                  >
                    {t === 'system' ? 'System' : t === 'light' ? 'Light' : 'Dark'}
                  </button>
                ))}
              </span>
            </div>
          </Card>
          <Card className="flex flex-col px-4">
            {pages.map((p) => (
              <a key={p.id} href={href({ name: 'settings', section: p.id })} className={link}>
                <span className={badge}>{p.icon}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] font-semibold">{p.title}</span>
                  <span className={cx('text-[13px] leading-[18px]', p.warn ? 'font-medium text-amber-700' : 'text-muted')}>{p.sub}</span>
                </span>
                <ChevronRight size={18} className="flex-none text-muted" aria-hidden="true" />
              </a>
            ))}
          </Card>
          <Overline>Help</Overline>
          <Card className="flex flex-col px-4">
            {[
              { icon: <CircleHelp size={20} />, t: 'How PlanToGrow works', s: 'A 1-minute tour of every feature', go: () => useUI.getState().openTour() },
              { icon: <Sparkles size={20} />, t: 'What is new', s: 'The latest changes in 30 seconds', go: () => useUI.getState().openNews(NEWS - 1) },
            ].map((x) => (
              <button key={x.t} onClick={x.go} className={link}>
                <span className={badge}>{x.icon}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] font-semibold">{x.t}</span>
                  <span className="text-[13px] text-muted">{x.s}</span>
                </span>
                <ChevronRight size={18} className="flex-none text-muted" aria-hidden="true" />
              </button>
            ))}
          </Card>
          <p className="text-center text-xs text-muted">{`PlanToGrow · release 2 · ${isNative() ? 'Android app' : 'web app'} · data stored only on this device`}</p>
        </>
      )}

      {section === 'reminders' && (
        <>
          <Card className="flex flex-col px-4">
            <div className={row}>
              <span>Notifications</span>
              <Toggle on={settings.notifications} onChange={notifyToggle} label="Notifications" />
            </div>
            <div className={row}>
              <span>Plan my day</span>
              <span className="flex gap-1.5">
                {isNative() && (
                  <select aria-label="Plan my day: how to remind" className={sel} value={settings.planAlert ?? 'notify'} onChange={(e) => updateSettings({ planAlert: e.target.value as AlertMode })}>
                    {ALERT_MODES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                )}
                <input type="time" aria-label="Plan my day time" className={sel} value={settings.planTime} onChange={(e) => updateSettings({ planTime: e.target.value })} />
              </span>
            </div>
            <div className={row}>
              <span>Evening review</span>
              <span className="flex gap-1.5">
                {isNative() && (
                  <select aria-label="Evening review: how to remind" className={sel} value={settings.reviewAlert ?? 'notify'} onChange={(e) => updateSettings({ reviewAlert: e.target.value as AlertMode })}>
                    {ALERT_MODES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                )}
                <input type="time" aria-label="Evening review time" className={sel} value={settings.reviewTime} onChange={(e) => updateSettings({ reviewTime: e.target.value })} />
              </span>
            </div>
            {isNative() && (
              <label className={row}>
                <span>Focus timer ends with</span>
                <select className={sel} value={settings.focusAlert ?? 'loud'} onChange={(e) => updateSettings({ focusAlert: e.target.value as AlertMode })}>
                  {ALERT_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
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

          <Overline>Reminder check</Overline>
          <Card className="flex flex-col gap-3 p-4">
            {status && (
              <ul className="flex flex-col gap-1.5 text-sm">
                <li className="flex justify-between gap-3">
                  <span>Reminders in this app</span>
                  <b className={settings.notifications ? 'text-emerald-700' : 'text-rose-700'}>{settings.notifications ? 'On' : 'Off: turn on above'}</b>
                </li>
                {isNative() && (
                  <>
                    <li className="flex justify-between gap-3">
                      <span>Android notification permission</span>
                      <b className={status.permission === 'granted' ? 'text-emerald-700' : 'text-rose-700'}>{status.permission === 'granted' ? 'Allowed' : 'Not allowed'}</b>
                    </li>
                    <li className="flex justify-between gap-3">
                      <span>On-time alarms</span>
                      <b className={status.exact === false ? 'text-amber-700' : 'text-emerald-700'}>{status.exact === false ? 'Not allowed (may be late)' : 'Allowed'}</b>
                    </li>
                    <li className="flex justify-between gap-3">
                      <span>Full-screen alarms</span>
                      <b className={status.fullScreen === false ? 'text-amber-700' : 'text-emerald-700'}>{status.fullScreen === false ? 'Not allowed' : 'Allowed'}</b>
                    </li>
                    <li className="flex justify-between gap-3">
                      <span>Reminders scheduled</span>
                      <b>{status.pending}</b>
                    </li>
                    <li className="flex justify-between gap-3">
                      <span>Alarms scheduled</span>
                      <b>{status.alarms}</b>
                    </li>
                    {status.next && (
                      <li className="flex justify-between gap-3">
                        <span>Next one</span>
                        <b>{status.next.toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</b>
                      </li>
                    )}
                  </>
                )}
              </ul>
            )}
            {isNative() && status?.fullScreen === false && (
              <button onClick={openFullScreenSetting} className="flex flex-col gap-1 rounded-xl bg-amber-50 p-3 text-left text-amber-950">
                <span className="text-sm font-semibold">Allow full-screen alarms</span>
                <span className="text-[13px]">Without this, alarms still ring but show as a notification instead of over the lock screen. Tap and allow it for PlanToGrow.</span>
              </button>
            )}
            {isNative() && <span className="border-t border-slate-100 pt-3 text-sm font-semibold">Send a test</span>}
            <div className={cx('grid gap-2', isNative() ? 'grid-cols-3' : 'grid-cols-1')}>
              {(isNative() ? ALERT_MODES : ALERT_MODES.slice(0, 1)).map((m) => (
                <Button
                  key={m.id}
                  variant="secondary"
                  onClick={async () => {
                    const ok = await sendTestReminder(m.id);
                    say(ok ? `Test ${m.label.toLowerCase()} in 10 seconds. Press home and wait.` : 'Notifications are not allowed. Turn them on first.');
                    setTimeout(refreshStatus, 1500);
                  }}
                >
                  {isNative() ? m.label : 'Send a test reminder in 10 seconds'}
                </Button>
              ))}
            </div>
            {isNative() && <p className="-mt-1 text-xs text-muted">It comes 10 seconds after you tap. Press home and wait.</p>}
            {isNative() && (
              <details className="text-[13px] leading-5 text-slate-600">
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-brand">Test did not come? Check these phone settings</summary>
                Your phone's battery saver may be blocking PlanToGrow. Open Android <b>Settings → Apps → PlanToGrow</b> and set:{' '}
                <b>Notifications</b> on (with sound and pop-up), <b>Battery</b> to <b>Unrestricted</b> / <b>Allow background activity</b>, <b>Auto launch</b> on (if your phone has it). Also lock PlanToGrow in the recent-apps screen (pull down on its card or tap the lock), so clearing recent apps doesn't stop its reminders.
              </details>
            )}
            {isNative() && fired.length > 0 && (
              <div className="flex flex-col gap-1 border-t border-slate-100 pt-3">
                <span className="text-sm font-semibold">Recent reminders on this phone</span>
                <ul className="flex flex-col text-[13px]">
                  {fired.slice(0, 8).map((f, k) => {
                    const late = f.at ? Math.round((f.fired.getTime() - f.at.getTime()) / 60000) : null;
                    return (
                      <li key={k} className="flex justify-between gap-3 border-t border-slate-100 py-1.5 first:border-0">
                        <span className="min-w-0 flex-1 truncate">{f.title}</span>
                        <span className={late != null && late > 2 ? 'font-semibold text-amber-700' : 'text-muted'}>
                          {f.fired.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}
                          {late == null ? '' : late > 2 ? ` · ${late} min late` : ' · on time'}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <span className="text-xs text-muted">If a reminder is missing here, the phone never woke the app for it: check the battery settings above.</span>
              </div>
            )}
          </Card>

        </>
      )}

      {section === 'planning' && (
        <>
          <Card className="flex flex-col px-4">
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
            <label className={row}>
              <span>Matrix: urgent if due within</span>
              <select className={sel} value={settings.urgentDays ?? 2} onChange={(e) => updateSettings({ urgentDays: Number(e.target.value) })}>
                {[0, 1, 2, 3, 5, 7].map((n) => (
                  <option key={n} value={n}>
                    {n === 0 ? 'today only' : `${n} day${n === 1 ? '' : 's'}`}
                  </option>
                ))}
              </select>
            </label>
          </Card>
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

        </>
      )}

      {section === 'privacy' && <LockSettings />}
      {section === 'bedtime' && <BedtimeSettings />}

      {section === 'data' && (
        <>
          <div className="flex gap-2.5 rounded-2xl bg-brand-soft p-3.5 text-[13px] leading-5 text-indigo-950">
            <Lock size={18} className="mt-0.5 flex-none" aria-hidden="true" />
            <span>
              Everything stays on this device. No account, no cloud. Clearing your browser data deletes it, so download a backup now and then.
              <b> Last backup: {settings.lastBackupAt ? formatDistanceToNow(parseISO(settings.lastBackupAt), { addSuffix: true }) : 'never'}.</b>
            </span>
          </div>
          <Card className="flex flex-col px-4">
            <button className={cx(row, 'font-semibold text-brand')} onClick={startBackup}>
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

          <Sheet open={askPw} onClose={closePw} title={notesPin ? 'Back up your journal and notes' : 'Back up your journal'}>
            {locked ? (
              <LockScreen />
            ) : (
              <div className="flex flex-col gap-3 pb-2">
                <p className="text-sm leading-6 text-slate-700">
                  {notesPin ? 'Your journal and notes are locked, so they go' : 'Your journal is locked, so it goes'} into the backup encrypted. Choose a password. You need it to restore {notesPin ? 'them' : 'the journal'}, and <b>nobody can recover it for you</b>. {notesPin ? 'Lists' : 'Lists and notes'} in the backup stay readable.
                </p>
                <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Password" placeholder="Password, at least 8 characters" className={inputCls} />
                <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} aria-label="Same password again" placeholder="Same password again" className={inputCls} />
                {pw2 && pw !== pw2 && <span className="text-sm text-rose-700">The two passwords are different.</span>}
                <Button disabled={working || pw.length < 8 || pw !== pw2} onClick={() => void backup({ mode: 'sealed', password: pw })}>
                  {working ? 'Encrypting…' : 'Download backup'}
                </Button>
                <button className="min-h-11 text-sm font-semibold text-brand" onClick={() => void backup({ mode: 'leave-out' })}>
                  {notesPin ? 'Leave the journal and notes out' : 'Leave the journal out'}
                </button>
              </div>
            )}
          </Sheet>

          {pending && (
            <Card className="flex flex-col gap-3 border-2 border-amber-300 p-4">
              <span className="text-[15px]">
                Restore <b>{pending.name}</b> with {pending.count} items? This replaces everything currently in the app.
                {!pending.data.journal && !pending.data.journalSealed && entries.length > 0 && ' It has no journal, so the journal on this device stays as it is.'}
                {!pending.data.notes && !pending.data.notesSealed && notes.length > 0 && ' It has no notes, so the notes on this device stay as they are.'}
              </span>
              {pending.data.journalSealed && (
                <div className="flex flex-col gap-2">
                  <input type="password" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Journal password" placeholder={pending.data.notesSealed ? 'Password for the journal and notes' : 'Password for the journal in this backup'} className={inputCls} />
                  <button
                    className="min-h-11 text-left text-[13px] font-semibold text-brand"
                    onClick={async () => {
                      await restoreBackup(pending.data);
                      setPending(null);
                      setPw('');
                      say(pending.data.notesSealed ? 'Restored without the journal and notes' : 'Restored without the journal');
                    }}
                  >
                    I don’t have it: restore everything else
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => setPending(null)}>
                  Cancel
                </Button>
                <Button
                  disabled={working || (!!pending.data.journalSealed && !pw)}
                  onClick={async () => {
                    setWorking(true);
                    try {
                      await restoreBackup(pending.data, pw || undefined);
                      setPending(null);
                      setPw('');
                      say('Backup restored');
                    } catch {
                      say(pending.data.journalSealed ? 'That password does not open the journal. Nothing was changed.' : 'This backup could not be read.');
                    }
                    setWorking(false);
                  }}
                >
                  {working ? 'Restoring…' : 'Replace and restore'}
                </Button>
              </div>
            </Card>
          )}

          {eraseStep > 0 && (
            <Card className="flex flex-col gap-3 border-2 border-rose-300 p-4">
              <span className="text-[15px]">
                Erase all lists, habits, notes, journal and history from this device? <b>This can't be undone.</b> Download a backup first if you might want it back.
              </span>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => setEraseStep(0)}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  onClick={async () => {
                    await eraseEverything();
                    setEraseStep(0);
                  }}
                >
                  Erase everything
                </Button>
              </div>
            </Card>
          )}
        </>
      )}
    </main>
  );
}
