import { addDays, format, startOfWeek } from 'date-fns';
import { ChevronRight, Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, Card, CheckButton, cx } from '../components/ui';
import { CADENCE_LABEL, ROUTINES } from '../config';
import { currentRoutine, doneOn, fmt, hourLabel, isDueToday, kindOf, streak, today } from '../lib/logic';
import { href } from '../lib/router';
import { useStore } from '../store';
import type { Routine } from '../types';
import { useUI } from '../ui-store';

const ICON: Record<Routine, { icon: ReactNode; cls: string }> = {
  morning: { icon: <Sunrise size={20} />, cls: 'bg-amber-100 text-amber-800' },
  day: { icon: <Sun size={20} />, cls: 'bg-sky-100 text-sky-800' },
  evening: { icon: <Sunset size={20} />, cls: 'bg-orange-100 text-orange-800' },
  night: { icon: <Moon size={20} />, cls: 'bg-violet-100 text-violet-800' },
};

export function Habits() {
  const { items, settings, checkIn } = useStore();
  const openEditor = useUI((s) => s.openEditor);
  const now = new Date();
  const t = today(now);
  const habits = items.filter((i) => kindOf(i) === 'habit' && i.status === 'open');
  const people = items.filter((i) => kindOf(i) === 'recurring' && i.status === 'open');
  const dueToday = habits.filter((h) => isDueToday(h, now));
  const doneToday = dueToday.filter((h) => doneOn(h, t)).length;
  const nowR = currentRoutine(settings.routineHours, now);
  const ws = startOfWeek(now, { weekStartsOn: 1 });
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = fmt(addDays(ws, i));
    const n = habits.filter((h) => doneOn(h, d)).length;
    return { d, label: format(addDays(ws, i), 'EEEEE'), rate: habits.length ? n / habits.length : 0, future: d > t };
  });

  const newHabit = (routine: Routine) => openEditor({ draft: { title: '', listId: 'do-habit', routine, cadence: 'daily', horizon: 'undecided' } });

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-5 pb-32 pt-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-[28px] font-semibold leading-tight">Habits</h1>
        <Button onClick={() => newHabit(nowR)}>New habit</Button>
      </div>

      {habits.length > 0 && (
        <Card className="flex flex-col gap-3 p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-[15px] font-semibold">
              Today: {doneToday} of {dueToday.length} done
            </span>
            <span className="text-[13px] text-muted">This week</span>
          </div>
          <div className="grid h-16 grid-cols-7 items-end gap-2" aria-hidden="true">
            {week.map((w) => (
              <div
                key={w.d}
                className={cx('rounded-md', w.future || w.rate === 0 ? 'bg-slate-200' : w.d === t ? 'bg-brand' : 'bg-emerald-600')}
                style={{ height: `${w.future ? 6 : Math.max(6, w.rate * 100)}%` }}
              />
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2 text-center text-[11px] text-muted">
            {week.map((w) => (
              <span key={w.d} className={cx(w.d === t && 'font-bold text-ink')}>
                {w.label}
              </span>
            ))}
          </div>
        </Card>
      )}

      {ROUTINES.map((r) => {
        const list = habits.filter((h) => (h.routine ?? 'morning') === r.id);
        const due = list.filter((h) => isDueToday(h, now));
        const done = due.filter((h) => doneOn(h, t)).length;
        const [a, b] = settings.routineHours[r.id];
        const isNow = r.id === nowR;
        return (
          <section key={r.id} className={cx('flex flex-col rounded-2xl bg-white px-4 py-3.5', isNow && 'ring-2 ring-brand')}>
            <div className="flex items-center gap-2.5 pb-2">
              <span className={cx('grid h-9 w-9 place-items-center rounded-xl', ICON[r.id].cls)}>{ICON[r.id].icon}</span>
              <div className="flex flex-1 flex-col">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold">{r.label}</h2>
                  {isNow && <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white">Now</span>}
                </div>
                <span className="text-xs text-muted">
                  {hourLabel(a)} – {hourLabel(b)}
                </span>
              </div>
              {due.length > 0 && (
                <span className={cx('rounded-md px-2 py-1 text-xs font-bold', done === due.length ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-700')}>
                  {done} / {due.length}
                  {done === due.length ? ' done' : ''}
                </span>
              )}
            </div>
            {list.length === 0 && (
              <button onClick={() => newHabit(r.id)} className="min-h-11 border-t border-slate-100 text-left text-sm font-semibold text-brand">
                + Add a {r.label.toLowerCase()} habit
              </button>
            )}
            {list.map((h) => {
              const s = streak(h, now);
              const isDue = isDueToday(h, now);
              return (
                <div key={h.id} className={cx('flex min-h-13 items-center gap-3 border-t border-slate-100', !isDue && 'opacity-55')}>
                  {isDue ? (
                    <CheckButton round checked={doneOn(h, t)} onClick={() => checkIn(h.id)} label={`Check in ${h.title}`} strong={isNow} />
                  ) : (
                    <span className="w-7" />
                  )}
                  <button onClick={() => openEditor({ id: h.id })} className="flex flex-1 flex-col items-start py-2.5 text-left">
                    <span className={cx('text-[15px]', isNow && 'font-medium')}>{h.title}</span>
                    <span className="text-xs text-muted">
                      {isDue ? '' : 'Not today · '}
                      {CADENCE_LABEL[h.cadence ?? 'daily']}
                      {h.stackAfter ? ` · ${h.stackAfter}` : ''}
                    </span>
                  </button>
                  {s.n > 0 ? (
                    <span className="text-xs font-semibold text-streak">
                      {s.n} {s.unit}
                      {s.n > 1 ? 's' : ''}
                    </span>
                  ) : (
                    <span className="text-xs text-muted">New</span>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}

      <a href={href({ name: 'list', id: 'talk-regular' })} className="mt-2 flex items-center justify-between rounded-2xl bg-white p-4">
        <span className="flex flex-col">
          <span className="font-display text-lg font-semibold">Keep in touch</span>
          <span className="text-[13px] text-muted">
            {people.length ? `${people.filter((p) => isDueToday(p, now) && !doneOn(p, t)).length} due now · ${people.length} people` : 'Add people to call weekly, monthly or yearly'}
          </span>
        </span>
        <ChevronRight size={20} className="text-muted" />
      </a>
      <p className="text-center text-xs text-muted">Routine hours can be changed in Settings.</p>
    </main>
  );
}
