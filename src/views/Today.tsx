import { WeekStrip } from '../components/Calendar';
import { JournalCard, PinnedNotes } from '../components/JournalCards';
import { addDays, format, startOfWeek } from 'date-fns';
import { ChevronDown, ChevronRight, Flame, Inbox, NotebookPen, Settings as Cog, Timer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ItemRow } from '../components/ItemRow';
import { Card, CheckButton, ProgressBar, SectionTitle, cx } from '../components/ui';
import { CADENCE_LABEL, ROUTINES } from '../config';
import {
  activeStreak,
  currentRoutine,
  doneOn,
  fmt,
  followThrough,
  greeting,
  isCarriedOver,
  isDueToday,
  isEvening,
  isRepeating,
  isStale,
  kindOf,
  levelFor,
  niceDate,
  streak,
  today,
  weekStart,
} from '../lib/logic';
import { isLong, lastWorked, pctOf, wonDay } from '../lib/progress';
import { isNative } from '../lib/native';
import { href } from '../lib/router';
import { useStore } from '../store';
import type { Routine } from '../types';
import { useUI } from '../ui-store';

export function Today() {
  const { items, events, settings, progress, checkIn } = useStore();
  const openEditor = useUI((s) => s.openEditor);
  const [showOther, setShowOther] = useState(false);
  const now = new Date();
  const t = today(now);
  // from 5 pm until 4 am the journal card moves up
  const evening = isEvening(now);

  const d = useMemo(() => {
    const open = items.filter((i) => i.status === 'open');
    const focus = items.filter((i) => i.plannedFor === t && i.status !== 'dropped');
    const inFocus = new Set(focus.map((i) => i.id));
    // started long tasks that are not already shown above, the latest worked on first
    const long = open
      .filter((i) => isLong(i) && !inFocus.has(i.id) && !(i.due && i.due <= t) && !(i.plannedFor && i.plannedFor < t) && (i.track || pctOf(i) > 0))
      .sort((a, b) => (lastWorked(b) ?? '').localeCompare(lastWorked(a) ?? ''));
    const carried = items.filter((i) => isCarriedOver(i, now));
    const other = open.filter((i) => !isRepeating(i) && i.listId !== 'inbox' && i.plannedFor !== t && !!i.due && i.due <= t);
    const habits = items.filter((i) => kindOf(i) === 'habit' && isDueToday(i, now));
    const talk = items.filter((i) => kindOf(i) === 'recurring' && isDueToday(i, now) && !doneOn(i, t));
    const inbox = open.filter((i) => i.listId === 'inbox');
    const upcoming = open
      .filter((i) => !isRepeating(i) && i.listId !== 'inbox' && i.due && i.due > t && i.due <= fmt(addDays(now, 7)))
      .sort((a, b) => a.due!.localeCompare(b.due!))
      .slice(0, 5);
    const stale = open.filter((i) => isStale(i, settings.staleDays, now));
    const wk = fmt(startOfWeek(now, { weekStartsOn: 1 }));
    const lastWk = fmt(addDays(startOfWeek(now, { weekStartsOn: 1 }), -7));
    const thisWeek = followThrough(events, wk, t);
    const prevWeek = followThrough(events, lastWk, fmt(addDays(startOfWeek(now, { weekStartsOn: 1 }), -1)));
    return { focus, long, carried, other, habits, talk, inbox, upcoming, stale, thisWeek, prevWeek };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, events, settings.staleDays, t]);

  const doneFocus = d.focus.filter((i) => i.status === 'done' || wonDay(i, t)).length;
  const lvl = levelFor(progress.points);
  const streakDays = activeStreak(events, now);
  const nowR = currentRoutine(settings.routineHours, now);
  const [openR, setOpenR] = useState<Routine>(nowR);
  const byRoutine = (r: Routine) => d.habits.filter((h) => (h.routine ?? 'morning') === r);
  const planned = !!progress.days[t]?.planned || d.focus.length > 0;

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 px-5 pb-32 pt-6">
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <img src="mascot.webp" alt="" width={40} height={26} className="h-[26px] w-auto" />
            <span className="font-display text-lg font-semibold tracking-tight text-brand-dark">
              Plan<span className="text-brand">To</span>Grow
            </span>
          </span>
          <div className="flex flex-none items-center gap-2">
            <a href={href({ name: 'journal', view: 'past' })} aria-label="Journal and notes" className="grid h-10 w-10 place-items-center rounded-xl bg-white text-brand">
              <NotebookPen size={20} />
            </a>
            <a href={href({ name: 'focus' })} aria-label="Focus timer" className="grid h-10 w-10 place-items-center rounded-xl bg-white text-brand">
              <Timer size={20} />
            </a>
            <a href={href({ name: 'settings' })} aria-label="Settings" className="grid h-10 w-10 place-items-center rounded-xl bg-white text-slate-600">
              <Cog size={20} />
            </a>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[13px] font-medium text-muted">{format(now, 'EEEE, d MMMM')}</span>
            <span className="flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 text-[13px] font-semibold text-streak" title="Days in a row with something done">
              <Flame size={15} aria-hidden="true" />
              {streakDays}
              <span className="sr-only"> day streak</span>
            </span>
          </div>
          <h1 className="font-display text-[28px] font-semibold leading-tight">
            {greeting(now)}
            {settings.name ? `, ${settings.name}` : ''}
          </h1>
        </div>
      </header>

      <WeekStrip />

      {isNative() && !settings.notifications && (
        <a href={href({ name: 'settings', section: 'reminders' })} className="flex items-center gap-3 rounded-2xl bg-rose-50 p-3.5 text-rose-950">
          <span className="flex-1 text-sm">
            <b>Reminders are off.</b> Turn them on so PlanToGrow can remind you, even when the app is closed.
          </span>
          <ChevronRight size={18} />
        </a>
      )}

      {d.carried.length > 0 && (
        <a href={href({ name: 'review', tab: 'today' })} className="flex items-center gap-3 rounded-2xl bg-amber-50 p-3.5 text-amber-950">
          <span className="flex-1 text-sm">
            <b>{d.carried.length} unfinished from earlier.</b> Decide in 1 minute: move, park or let go.
          </span>
          <ChevronRight size={18} />
        </a>
      )}

      <section className="flex flex-col gap-3 rounded-3xl bg-brand-dark p-5 text-white">
        <div className="flex items-baseline justify-between text-sm text-indigo-200">
          <span className="font-medium">Today's focus</span>
          <span>
            Level {lvl.level} · {progress.points} pts
          </span>
        </div>
        {d.focus.length ? (
          <>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-display text-[40px] font-bold leading-10">
                {doneFocus} of {d.focus.length}
              </span>
              <span className="text-[15px] text-indigo-100">
                {doneFocus === d.focus.length ? 'done. You won the day!' : d.focus.length - doneFocus === 1 ? 'done. One more to win the day.' : 'done. Keep going.'}
              </span>
            </div>
            <ProgressBar value={doneFocus / d.focus.length} className="bg-white/20" barClass="bg-emerald-300" />
          </>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-[17px] leading-6">Nothing picked yet. Choose up to {settings.focusLimit} things that matter today.</p>
            <a href={href({ name: 'plan' })} className="inline-flex min-h-11 w-fit items-center rounded-xl bg-white px-4 text-[15px] font-semibold text-indigo-900">
              Plan my day · 2 min
            </a>
          </div>
        )}
        {d.thisWeek.done + d.thisWeek.missed > 0 && (
          <span className="text-[13px] text-indigo-200">
            This week you finished {Math.round(d.thisWeek.rate * 100)}% of what you planned
            {d.prevWeek.done + d.prevWeek.missed > 0 ? ` (last week ${Math.round(d.prevWeek.rate * 100)}%)` : ''}.
          </span>
        )}
      </section>

      {d.inbox.length > 0 && (
        <a href={href({ name: 'lists', view: 'time' })} className="flex items-center gap-3 rounded-2xl border border-dashed border-indigo-300 bg-white p-3.5">
          <span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-brand-soft text-brand">
            <Inbox size={20} />
          </span>
          <span className="flex flex-1 flex-col">
            <span className="text-[15px] font-semibold">Inbox: {d.inbox.length} to sort</span>
            <span className="text-[13px] text-muted">Give each a list and a "when". 1 minute.</span>
          </span>
          <ChevronRight size={18} className="text-muted" />
        </a>
      )}

      {planned && (
        <section className="flex flex-col gap-2.5">
          <SectionTitle
            action={
              <a href={href({ name: 'plan' })} className="text-sm font-semibold text-brand">
                {d.focus.length ? 'Change plan' : 'Plan my day'}
              </a>
            }
          >
            Top {settings.focusLimit} for today
          </SectionTitle>
          {d.focus.map((i) => (
            <ItemRow key={i.id} item={i} focus highlight={i.status !== 'done'} />
          ))}
        </section>
      )}

      {d.long.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <SectionTitle
            action={
              <a href={href({ name: 'progress' })} className="text-sm font-semibold text-brand">
                See all
              </a>
            }
          >
            Also in progress
          </SectionTitle>
          {d.long.slice(0, 3).map((i) => (
            <ItemRow key={i.id} item={i} />
          ))}
        </section>
      )}

      {evening && <JournalCard />}

      {d.other.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => setShowOther(!showOther)}
            aria-expanded={showOther}
            className="flex min-h-11 items-center justify-between rounded-xl border border-line bg-white px-3.5 text-sm font-medium text-slate-700"
          >
            {showOther ? 'Hide' : 'Show'} {d.other.length} other {d.other.length === 1 ? 'thing' : 'things'} due today
            <ChevronDown size={18} className={cx('transition', showOther && 'rotate-180')} />
          </button>
          {showOther && d.other.map((i) => <ItemRow key={i.id} item={i} />)}
        </section>
      )}

      <section className="flex flex-col gap-2.5">
        <SectionTitle
          action={
            <a href={href({ name: 'habits' })} className="text-sm font-semibold text-brand">
              {d.habits.filter((h) => doneOn(h, t)).length} of {d.habits.length} done
            </a>
          }
        >
          Habits today
        </SectionTitle>
        {d.habits.length === 0 ? (
          <Card className="p-4 text-sm text-muted">
            No habits yet. Tap + and choose <b>Habit</b> to start one small routine.
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="Routines">
              {ROUTINES.map((r) => {
                const hs = byRoutine(r.id);
                const done = hs.filter((h) => doneOn(h, t)).length;
                const all = hs.length > 0 && done === hs.length;
                return (
                  <button
                    key={r.id}
                    role="tab"
                    aria-selected={openR === r.id}
                    onClick={() => setOpenR(r.id)}
                    className={cx(
                      'flex min-h-14 flex-col items-center justify-center rounded-xl text-xs font-semibold',
                      openR === r.id ? 'bg-brand text-white' : all ? 'bg-emerald-100 text-emerald-900' : 'bg-white text-slate-700',
                    )}
                  >
                    <span>
                      {r.label}
                      {r.id === nowR ? ' ·' : ''}
                    </span>
                    <span className="text-[13px] font-bold">{hs.length ? `${done}/${hs.length}` : '–'}</span>
                  </button>
                );
              })}
            </div>
            <Card className="flex flex-col px-3.5 py-1">
              <span className="pt-2 text-[13px] font-bold text-indigo-800">
                {ROUTINES.find((r) => r.id === openR)!.label} routine{openR === nowR ? ' · now' : ''}
              </span>
              {byRoutine(openR).length === 0 && <span className="py-3 text-sm text-muted">Nothing in this routine today.</span>}
              {byRoutine(openR).map((h) => {
                const s = streak(h, now);
                return (
                  <div key={h.id} className="flex min-h-13 items-center gap-3 border-t border-slate-100 first:border-0">
                    <CheckButton round checked={doneOn(h, t)} onClick={() => checkIn(h.id)} label={`Check in ${h.title}`} strong={openR === nowR} />
                    <button className="flex-1 py-3 text-left text-[15px] font-medium" onClick={() => openEditor({ id: h.id })}>
                      {h.title}
                    </button>
                    {s.n > 0 && (
                      <span className="text-[13px] font-semibold text-streak">
                        {s.n} {s.unit}
                        {s.n > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                );
              })}
            </Card>
          </>
        )}
      </section>

      {d.talk.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <SectionTitle>Keep in touch</SectionTitle>
          <Card className="flex flex-col px-3.5">
            {d.talk.map((p) => (
              <div key={p.id} className="flex min-h-15 items-center gap-3 border-t border-slate-100 py-2 first:border-0">
                <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand" aria-hidden="true">
                  {p.title.trim().charAt(0).toUpperCase()}
                </span>
                <button onClick={() => openEditor({ id: p.id })} className="flex min-w-0 flex-1 flex-col text-left">
                  <span className="truncate text-[15px] font-medium">Talk to {p.title}</span>
                  <span className="truncate text-xs text-muted">
                    {CADENCE_LABEL[p.cadence ?? 'monthly']}
                    {p.log?.length ? ` · last time ${niceDate([...p.log].sort().at(-1)!).toLowerCase()}` : ''}
                  </span>
                </button>
                <button onClick={() => checkIn(p.id)} className="min-h-9 flex-none rounded-xl border border-line px-3 text-[13px] font-semibold text-brand">
                  Talked
                </button>
              </div>
            ))}
          </Card>
        </section>
      )}

      <PinnedNotes />

      {d.upcoming.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <SectionTitle>Coming up</SectionTitle>
          <Card className="flex flex-col px-3.5">
            {d.upcoming.map((i) => (
              <button key={i.id} onClick={() => openEditor({ id: i.id })} className="flex min-h-12 items-center gap-3 border-t border-slate-100 text-left first:border-0">
                <span className={cx('w-24 flex-none text-xs font-bold', i.due === fmt(addDays(now, 1)) ? 'text-indigo-800' : 'text-slate-600')}>{niceDate(i.due!)}</span>
                <span className="flex-1 text-sm">{i.title}</span>
              </button>
            ))}
          </Card>
        </section>
      )}

      {!evening && <JournalCard />}

      {d.stale.length > 0 && (
        <a href={href({ name: 'decide' })} className="flex items-center gap-3 rounded-2xl bg-orange-50 p-3.5 text-orange-950">
          <span className="flex flex-1 flex-col">
            <span className="text-[15px] font-semibold">
              {d.stale.length} {d.stale.length === 1 ? 'item needs' : 'items need'} a decision
            </span>
            <span className="text-[13px]">Waiting {settings.staleDays}+ days or moved 3+ times. Do it, park it or let it go.</span>
          </span>
          <ChevronRight size={18} />
        </a>
      )}

      {[0, 6].includes(now.getDay()) && !progress.weeks?.[weekStart(now)]?.reviewed && (
        <a href={href({ name: 'review', tab: 'week' })} className="flex items-center gap-3 rounded-2xl bg-brand-soft p-3.5 text-indigo-950">
          <span className="flex flex-1 flex-col">
            <span className="text-[15px] font-semibold">Weekly review · 5 minutes</span>
            <span className="text-[13px]">See your week, reflect, and pick next week's 3 goals.</span>
          </span>
          <ChevronRight size={18} />
        </a>
      )}

      {d.talk.length === 0 && d.upcoming.length === 0 && items.length === 0 && (
        <p className="text-center text-sm text-muted">Tap + to add the first thing on your mind.</p>
      )}
    </main>
  );
}
