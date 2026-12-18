import { format, parseISO } from 'date-fns';
import { ChevronLeft, Pause, Play, Square } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button, Card, Overline, cx } from '../components/ui';
import { listLabel } from '../config';
import { BREAK_MIN, FOCUS_CHOICES, elapsedMs, fmtMinutes, focusMinutesOn, focusWeek, phaseLengthMs, todaysSessions, useFocus } from '../lib/focus';
import { isRepeating, today } from '../lib/logic';
import { href } from '../lib/router';
import { useStore } from '../store';

const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

export function Focus({ itemId }: { itemId?: string }) {
  const f = useFocus();
  const { items, events, toggleDone } = useStore();
  const [, setNow] = useState(0);
  const [picking, setPicking] = useState(false);

  // opened from an item's Focus button: link it (unless a session is running)
  useEffect(() => {
    if (itemId && f.phase !== 'focus' && f.phase !== 'break') {
      f.setItem(itemId);
      if (f.phase === 'done') f.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);

  useEffect(() => {
    const t = setInterval(() => setNow((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);

  const item = items.find((i) => i.id === f.itemId);
  const choices = useMemo(
    () => items.filter((i) => i.status === 'open' && !isRepeating(i)).sort((a, b) => Number(!!b.starred) - Number(!!a.starred) || a.title.localeCompare(b.title)),
    [items],
  );
  const running = (f.phase === 'focus' || f.phase === 'break') && !!f.startedAt;
  const paused = running && !!f.pausedAt;
  const el = elapsedMs(f);
  const len = phaseLengthMs(f);
  const shown = f.mode === 'stopwatch' ? el : f.phase === 'idle' || f.phase === 'done' ? f.minutes * 60_000 : len - el;
  const pct = f.mode === 'stopwatch' ? (el % 3_600_000) / 3_600_000 : running ? Math.min(1, el / len) : 0;
  const todayMin = focusMinutesOn(events, today());
  const week = focusWeek(events);
  const weekTotal = week.reduce((n, d) => n + d.minutes, 0);
  const max = Math.max(25, ...week.map((d) => d.minutes));
  const sessions = todaysSessions(events);

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-5 pb-32 pt-6">
      <div className="flex items-center justify-between">
        <a href={href({ name: 'today' })} className="flex min-h-10 items-center gap-1 text-sm font-semibold text-brand">
          <ChevronLeft size={18} /> Today
        </a>
        <span className="text-[13px] font-semibold text-muted">Today: {fmtMinutes(todayMin)} focused</span>
      </div>
      <h1 className="font-display text-[28px] font-semibold leading-tight">Focus</h1>

      <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1">
        {(['pomo', 'stopwatch'] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={f.mode === m}
            disabled={running && f.mode !== m}
            onClick={() => f.setMode(m)}
            className={cx('min-h-10 rounded-lg text-sm disabled:opacity-40', f.mode === m ? 'bg-white font-bold shadow-sm' : 'font-medium text-slate-600')}
          >
            {m === 'pomo' ? 'Pomo' : 'Stopwatch'}
          </button>
        ))}
      </div>

      {f.phase === 'done' ? (
        <>
          <section className="flex flex-col items-center gap-1.5 rounded-3xl bg-brand-dark p-5 text-center text-white">
            <span className="text-4xl" aria-hidden="true">🌱</span>
            <span className="font-display text-2xl font-semibold">{fmtMinutes(f.lastMinutes ?? f.minutes)} done</span>
            <span className="text-sm text-indigo-100">{item ? `${item.title} · ` : ''}+5 points</span>
          </section>
          <Card className="flex flex-col gap-2.5 p-4">
            {item && item.status === 'open' && (
              <>
                <span className="text-[15px] font-bold">Is "{item.title}" finished?</span>
                <Button
                  onClick={async () => {
                    await toggleDone(item.id);
                    f.setItem(undefined);
                  }}
                >
                  Yes, mark it done
                </Button>
                <span className="text-center text-xs text-muted">Not yet? Take a break or keep going.</span>
              </>
            )}
            <div className="grid grid-cols-2 gap-2">
              {f.mode === 'pomo' && (
                <Button variant="secondary" onClick={f.startBreak}>
                  Take {BREAK_MIN} min break
                </Button>
              )}
              <Button variant="secondary" className={f.mode === 'pomo' ? '' : 'col-span-2'} onClick={f.start}>
                {f.mode === 'pomo' ? `Another ${f.minutes} min` : 'Start again'}
              </Button>
            </div>
            <button onClick={f.reset} className="min-h-10 text-sm font-semibold text-brand">
              Done for now
            </button>
          </Card>
        </>
      ) : (
        <>
          <Card className="flex items-center gap-3 p-3.5">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted">{f.phase === 'break' ? 'On a break' : 'Focusing on'}</span>
              <span className="truncate text-[15px] font-semibold">{item?.title ?? 'Anything (free focus)'}</span>
              {item && <span className="truncate text-xs text-muted">{item.nextStep ? `First step: ${item.nextStep}` : listLabel(item.listId)}</span>}
            </span>
            <button onClick={() => setPicking(!picking)} className="min-h-10 text-[13px] font-semibold text-brand">
              {picking ? 'Close' : 'Change'}
            </button>
          </Card>
          {picking && (
            <Card className="flex max-h-72 flex-col overflow-y-auto px-3.5 py-1">
              <button onClick={() => (f.setItem(undefined), setPicking(false))} className="min-h-11 border-b border-slate-100 text-left text-sm text-muted">
                Anything (free focus)
              </button>
              {choices.map((i) => (
                <button key={i.id} onClick={() => (f.setItem(i.id), setPicking(false))} className="flex min-h-11 items-center gap-2 border-b border-slate-100 text-left text-sm last:border-0">
                  {i.starred && <span aria-label="Important">★</span>}
                  <span className="flex-1 truncate">{i.title}</span>
                  <span className="text-xs text-muted">{listLabel(i.listId)}</span>
                </button>
              ))}
            </Card>
          )}

          <div className="flex justify-center py-1">
            <div className="relative grid h-64 w-64 place-items-center">
              <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
                <circle cx="50" cy="50" r="46" fill="none" stroke="var(--color-slate-200)" strokeWidth="4" />
                <circle cx="50" cy="50" r="46" fill="none" stroke={f.phase === 'break' ? '#D97706' : 'var(--color-brand)'} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${pct * 289} 289`} />
              </svg>
              <div className="flex flex-col items-center gap-1.5">
                <span className={cx('text-xs font-bold uppercase tracking-wider', f.phase === 'break' ? 'text-amber-700' : 'text-brand')}>
                  {f.phase === 'break' ? 'Break' : f.mode === 'stopwatch' ? 'Stopwatch' : `Focus${f.round ? ` · ${f.round + (running ? 1 : 0)}` : ''}`}
                  {paused ? ' · paused' : ''}
                </span>
                <span className="font-display text-6xl font-semibold tabular-nums" aria-live="off">
                  {clock(shown)}
                </span>
                {running && f.mode === 'pomo' && !paused && (
                  <span className="text-[13px] text-muted">ends {format(new Date(Date.now() + len - el), 'h:mm a')}</span>
                )}
              </div>
            </div>
          </div>

          {f.mode === 'pomo' && f.phase === 'idle' && (
            <div className="flex justify-center gap-2" role="radiogroup" aria-label="Focus length">
              {FOCUS_CHOICES.map((m) => (
                <button
                  key={m}
                  role="radio"
                  aria-checked={f.minutes === m}
                  onClick={() => f.setMinutes(m)}
                  className={cx('min-h-9 rounded-full px-3.5 text-[13px] font-semibold', f.minutes === m ? 'bg-brand text-white' : 'border border-line bg-white text-slate-700')}
                >
                  {m} min
                </button>
              ))}
            </div>
          )}

          {!running ? (
            <Button className="h-14 text-base" onClick={f.start}>
              <Play size={18} /> Start
            </Button>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="secondary" className="h-14 text-base" onClick={paused ? f.resume : f.pause}>
                {paused ? <Play size={18} /> : <Pause size={18} />}
                {paused ? 'Resume' : 'Pause'}
              </Button>
              <Button className="h-14 text-base" onClick={() => void f.finish()}>
                <Square size={16} />
                {f.phase === 'break' ? 'Skip break' : f.mode === 'stopwatch' ? 'Stop & save' : 'Finish early'}
              </Button>
            </div>
          )}
          <p className="text-center text-xs leading-5 text-muted">
            Keeps running with the screen off{f.mode === 'pomo' ? ' and rings when time is up (change how in Settings)' : ''}.
          </p>
        </>
      )}

      <Card className="flex flex-col gap-1 p-4">
        <div className="flex items-baseline justify-between">
          <Overline className="text-brand-dark">Focus this week</Overline>
          <span className="text-[13px] font-bold">{fmtMinutes(weekTotal)}</span>
        </div>
        <div className="grid h-32 grid-cols-7 items-end gap-2 pt-2">
          {week.map((d) => (
            <div key={d.date} className="flex h-full flex-col items-center justify-end gap-1">
              <span className="text-[10px] font-semibold text-muted">{d.minutes || ''}</span>
              <span
                className={cx('w-full max-w-7 rounded-md', d.date === today() ? 'bg-brand' : d.minutes ? 'bg-indigo-200' : 'bg-slate-200')}
                style={{ height: `${Math.max(4, (d.minutes / max) * 84)}px` }}
              />
              <span className="text-[11px] text-muted">{format(parseISO(d.date), 'EEE')}</span>
            </div>
          ))}
        </div>
      </Card>

      {sessions.length > 0 && (
        <Card className="flex flex-col px-3.5 py-2">
          <Overline className="py-1.5 text-brand-dark">Today's sessions</Overline>
          {sessions.map((e) => (
            <div key={e.id} className="flex min-h-11 items-center justify-between gap-3 border-t border-slate-100 text-sm">
              <span className="min-w-0 flex-1 truncate">{items.find((i) => i.id === e.itemId)?.title ?? 'Free focus'}</span>
              <span className="text-xs text-muted">
                {e.at ? `${format(parseISO(e.at), 'h:mm a')} · ` : ''}
                {e.minutes} min
              </span>
            </div>
          ))}
        </Card>
      )}
    </main>
  );
}
