import { AlarmClock, Bell, CalendarDays, Check, ChevronLeft, ChevronRight, Grid2x2, Lock, NotebookPen, Plus, Repeat, Sparkles, Sunrise, Timer, Volume2, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useUI } from '../ui-store';
import { Button, cx } from './ui';

/** A one-minute walk through the app: after setup, and any time from Settings */

function Chip({ children, on }: { children: ReactNode; on?: boolean }) {
  return <span className={cx('rounded-full px-2.5 py-1 text-[12px] font-semibold', on ? 'bg-brand text-white' : 'border border-line bg-white text-slate-700')}>{children}</span>;
}

function MiniRow({ done, children, sub }: { done?: boolean; children: ReactNode; sub?: string }) {
  return (
    <div className="flex items-center gap-2.5 border-t border-slate-100 py-2 first:border-0">
      <span className={cx('grid h-5 w-5 flex-none place-items-center rounded-md border-2', done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-400')}>
        {done && <Check size={12} strokeWidth={3} />}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className={cx('truncate text-[13px]', done && 'text-slate-500 line-through')}>{children}</span>
        {sub && <span className="text-[11px] text-muted">{sub}</span>}
      </span>
    </div>
  );
}

const Mock = ({ children }: { children: ReactNode }) => <div className="w-full rounded-2xl bg-white p-3 text-left shadow-sm">{children}</div>;

const SLIDES: { icon: ReactNode; title: string; body: string; mock: ReactNode }[] = [
  {
    icon: <Sparkles size={28} />,
    title: 'Plan. Do. Grow.',
    body: 'Most plans slip because of no plan, forgetting, or losing focus. PlanToGrow fixes each with a small daily loop: plan in the morning, do with reminders and focus, review in the evening.',
    mock: (
      <div className="grid w-full grid-cols-3 gap-2 text-center">
        {[
          ['Morning', 'Pick your Top 3', <Sunrise key="a" size={18} />],
          ['Day', 'Reminders + focus', <Bell key="b" size={18} />],
          ['Evening', '1-min review', <Check key="c" size={18} />],
        ].map(([t, s, i]) => (
          <div key={t as string} className="flex flex-col items-center gap-1 rounded-2xl bg-white p-2.5 shadow-sm">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-soft text-brand">{i}</span>
            <span className="text-[13px] font-semibold">{t}</span>
            <span className="text-[11px] leading-4 text-muted">{s}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    icon: <Plus size={28} />,
    title: 'Capture in 5 seconds',
    body: 'Tap the green + on any screen. Only the title is needed. Pick a list and "When?" if you like, or leave it in the Inbox and sort it later.',
    mock: (
      <Mock>
        <div className="rounded-xl border-2 border-brand px-3 py-2 text-[13px]">Call the plumber</div>
        <div className="flex flex-wrap gap-1.5 pt-2.5">
          <Chip>To do</Chip>
          <Chip on>Buy</Chip>
          <Chip>Read</Chip>
          <Chip>Talk to</Chip>
        </div>
        <div className="flex flex-wrap gap-1.5 pt-2">
          <Chip>Today</Chip>
          <Chip on>Tomorrow</Chip>
          <Chip>This week</Chip>
        </div>
      </Mock>
    ),
  },
  {
    icon: <Sunrise size={28} />,
    title: 'Plan my day: only 3',
    body: 'Each morning pick up to 3 things that matter, each with a tiny first step. Fewer, finished, beats many, started. An item dated tomorrow can go in tomorrow\'s Top 3.',
    mock: (
      <Mock>
        <span className="text-[11px] font-bold uppercase tracking-wider text-brand-dark">Top 3 for today · 1 of 3</span>
        <MiniRow done>Finish sprint report</MiniRow>
        <MiniRow sub="First step: open the recording">Watch last week session</MiniRow>
        <MiniRow>Pay car insurance</MiniRow>
      </Mock>
    ),
  },
  {
    icon: <Bell size={28} />,
    title: 'Reminders your way',
    body: 'Set "Remind me at" on any item or habit and choose how it reminds you. Use Alarm for the few things you must not miss. Settings → Reminder check tests all three.',
    mock: (
      <Mock>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            [<Bell key="n" size={18} />, 'Notification', 'normal sound'],
            [<Volume2 key="l" size={18} />, 'Loud', 'alarm sound 30 s'],
            [<AlarmClock key="a" size={18} />, 'Alarm', 'rings till stopped'],
          ].map(([i, t, s]) => (
            <div key={t as string} className="flex flex-col items-center gap-1 rounded-xl border border-line p-2">
              <span className="text-brand">{i}</span>
              <span className="text-[12px] font-semibold">{t}</span>
              <span className="text-[10px] leading-3 text-muted">{s}</span>
            </div>
          ))}
        </div>
      </Mock>
    ),
  },
  {
    icon: <Repeat size={28} />,
    title: 'Habits by time of day',
    body: 'Regular things live in Morning, Day, Evening and Night routines. Today shows the routine for right now. "Keep in touch" reminds you to call people weekly, monthly or yearly.',
    mock: (
      <Mock>
        <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
          {['Morning 2/3', 'Day 0/1', 'Evening –', 'Night 0/2'].map((t, k) => (
            <span key={t} className={cx('rounded-lg py-1.5 font-semibold', k === 0 ? 'bg-brand text-white' : 'bg-slate-100')}>
              {t}
            </span>
          ))}
        </div>
        <MiniRow done>Walk 20 minutes</MiniRow>
        <MiniRow done>Meditate 10 minutes</MiniRow>
        <MiniRow sub="right after breakfast">Read 10 pages</MiniRow>
      </Mock>
    ),
  },
  {
    icon: <CalendarDays size={28} />,
    title: 'See ahead: Calendar and Matrix',
    body: 'In Lists, Calendar shows what is on each day and how much you finished on past days. Matrix sorts items by ★ important and urgent, so the important-but-not-urgent ones get time too.',
    mock: (
      <div className="grid w-full grid-cols-2 gap-2">
        <Mock>
          <span className="flex items-center gap-1 text-[12px] font-bold text-brand-dark">
            <CalendarDays size={14} /> December
          </span>
          <div className="grid grid-cols-7 gap-0.5 pt-1.5 text-center text-[10px]">
            {Array.from({ length: 14 }, (_, k) => (
              <span key={k} className={cx('rounded py-0.5', k === 11 ? 'bg-brand font-bold text-white' : '')}>
                {k + 7}
              </span>
            ))}
          </div>
        </Mock>
        <Mock>
          <span className="flex items-center gap-1 text-[12px] font-bold text-brand-dark">
            <Grid2x2 size={14} /> Matrix
          </span>
          <div className="grid grid-cols-2 gap-1 pt-1.5 text-center text-[10px] font-semibold text-white">
            <span className="rounded bg-rose-600 py-1">Do now</span>
            <span className="rounded bg-brand py-1">Schedule</span>
            <span className="rounded bg-blue-600 py-1">Quick</span>
            <span className="rounded bg-slate-500 py-1">Later</span>
          </div>
        </Mock>
      </div>
    ),
  },
  {
    icon: <Timer size={28} />,
    title: 'Focus timer',
    body: 'Tap Focus on an item, or the timer at the top of Today. 25 minutes on one thing, then a 5-minute break. It keeps running with the screen off and rings when time is up.',
    mock: (
      <div className="flex w-full items-center justify-center gap-4">
        <div className="grid h-24 w-24 place-items-center rounded-full border-[6px] border-brand bg-white font-display text-2xl font-semibold">25:00</div>
        <div className="flex flex-col gap-1.5">
          <Chip>15 min</Chip>
          <Chip on>25 min</Chip>
          <Chip>45 min</Chip>
        </div>
      </div>
    ),
  },
  {
    icon: <Check size={28} />,
    title: 'Evening review: 1 minute',
    body: 'For anything unfinished, say why (too big, no time, forgot, lost focus) and move it to tomorrow, park it, or let it go. Insights then shows why things slip and what to try.',
    mock: (
      <Mock>
        <span className="text-[13px] font-semibold">Call Ravi · why not done?</span>
        <div className="flex flex-wrap gap-1.5 pt-2">
          <Chip>Too big</Chip>
          <Chip>No time</Chip>
          <Chip on>Forgot</Chip>
          <Chip>Lost focus</Chip>
        </div>
        <div className="flex gap-1.5 pt-2">
          <Chip on>Tomorrow</Chip>
          <Chip>Park it</Chip>
          <Chip>Let go</Chip>
        </div>
      </Mock>
    ),
  },
  {
    icon: <NotebookPen size={28} />,
    title: 'Journal, notes and a quiet mind',
    body: 'Tap the book at the top of Today to write a few lines, read past days, or keep notes. Before sleep, “Clear your mind” gives every loose end a place to go. You can lock the journal with a PIN.',
    mock: (
      <Mock>
        <span className="text-[13px] font-semibold">What is still on your mind?</span>
        <MiniRow>Reply to the school email</MiniRow>
        <div className="flex gap-1.5 pt-1">
          <Chip on>Tomorrow</Chip>
          <Chip>Later</Chip>
          <Chip>Let it go</Chip>
        </div>
      </Mock>
    ),
  },
  {
    icon: <Lock size={28} />,
    title: 'Private to you',
    body: 'Everything stays on this phone: no account, no cloud, no ads. Use Settings → Download backup now and then, and keep the file somewhere safe.',
    mock: (
      <Mock>
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand">
            <Lock size={20} />
          </span>
          <span className="flex flex-col">
            <span className="text-[13px] font-semibold">Stored only on this phone</span>
            <span className="text-[11px] text-muted">Backup: Settings → Download backup</span>
          </span>
        </div>
      </Mock>
    ),
  },
];

export function Tour() {
  const open = useUI((s) => s.tour);
  const close = useUI((s) => s.closeTour);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (open) setI(0);
  }, [open]);
  if (!open) return null;
  const s = SLIDES[i];
  const last = i === SLIDES.length - 1;
  return (
    <div className="anim-fade fixed inset-0 z-[60] flex flex-col bg-ground" role="dialog" aria-modal="true" aria-label="How PlanToGrow works">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 overflow-y-auto px-5 pb-6 pt-5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-semibold text-muted">
            {i + 1} of {SLIDES.length}
          </span>
          <button onClick={close} aria-label="Close the tour" className="grid h-10 w-10 place-items-center rounded-xl bg-white text-slate-600">
            <X size={20} />
          </button>
        </div>
        <div className="flex gap-1" aria-hidden="true">
          {SLIDES.map((_, k) => (
            <span key={k} className={cx('h-1 flex-1 rounded-full', k <= i ? 'bg-brand' : 'bg-slate-300')} />
          ))}
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-3xl bg-brand text-white">{s.icon}</span>
          <h2 className="font-display text-[26px] font-semibold leading-tight">{s.title}</h2>
          <p className="max-w-sm text-[15px] leading-6 text-slate-700">{s.body}</p>
          {s.mock}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {i === 0 ? (
            <Button variant="secondary" onClick={close}>
              Skip
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => setI(i - 1)}>
              <ChevronLeft size={18} /> Back
            </Button>
          )}
          <Button onClick={() => (last ? close() : setI(i + 1))}>
            {last ? "Let's start" : 'Next'} {!last && <ChevronRight size={18} />}
          </Button>
        </div>
      </div>
    </div>
  );
}
