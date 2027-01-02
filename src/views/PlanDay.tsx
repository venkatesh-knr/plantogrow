import { ChevronLeft } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, ListTag, Overline, cx } from '../components/ui';
import { isCarriedOver, isOverdue, isRepeating, niceDate, suggestionScore, today } from '../lib/logic';
import { go, href } from '../lib/router';
import { isLong, pctOf } from '../lib/progress';
import { quadrantOf } from '../lib/matrix';
import { useStore } from '../store';
import type { Item, Slot } from '../types';
import { useUI } from '../ui-store';

type Pick = { slot?: Slot; nextStep?: string };

export function PlanDay() {
  const { items, settings, setPlan } = useStore();
  const { openCapture, say } = useUI();
  const t = today();
  const limit = settings.focusLimit;
  const [picks, setPicks] = useState<Record<string, Pick>>(() =>
    Object.fromEntries(items.filter((i) => i.plannedFor === t && i.status === 'open').map((i) => [i.id, { slot: i.plannedSlot, nextStep: i.nextStep }])),
  );
  const [warn, setWarn] = useState(false);

  const groups = useMemo(() => {
    const open = items.filter((i) => i.status === 'open' && !isRepeating(i) && i.listId !== 'inbox');
    const carried = open.filter((i) => isCarriedOver(i));
    const pickedToday = open.filter((i) => i.plannedFor === t);
    const seen = new Set([...carried, ...pickedToday].map((i) => i.id));
    const due = open.filter((i) => !seen.has(i.id) && i.due && i.due <= t).sort((a, b) => (a.due! < b.due! ? -1 : 1));
    due.forEach((i) => seen.add(i.id));
    // one important-but-not-urgent item (Matrix box II), so big plans keep moving
    const grow = open
      .filter((i) => !seen.has(i.id) && quadrantOf(i, settings.urgentDays ?? 2) === 2)
      .sort((a, b) => suggestionScore(b) - suggestionScore(a))
      .slice(0, 1);
    grow.forEach((i) => seen.add(i.id));
    const suggested = open
      .filter((i) => !seen.has(i.id) && (isLong(i) || !(i.due && i.due > t))) // a long task is worked on before its date; others dated for a later day: it comes up on that day
      .map((i) => [i, suggestionScore(i)] as const)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([i]) => i);
    return { carried, pickedToday, due, grow, suggested };
  }, [items, t, settings.urgentDays]);

  const count = Object.keys(picks).length;
  const toggle = (id: string, item: Item) => {
    if (picks[id]) {
      const { [id]: _, ...rest } = picks;
      void _;
      setPicks(rest);
      setWarn(false);
    } else if (count >= limit) {
      setWarn(true);
    } else {
      setPicks({ ...picks, [id]: { nextStep: item.nextStep } });
    }
  };

  const commit = async () => {
    await setPlan(Object.entries(picks).map(([id, p]) => ({ id, ...p })));
    say(count ? `Plan set: ${count} for today. You've got this.` : 'Plan saved');
    go({ name: 'today' });
  };

  const renderRow = (item: Item) => {
    const p = picks[item.id];
    return (
      <div key={item.id} className={cx('flex flex-col gap-3 rounded-2xl bg-white p-3.5', p && 'ring-2 ring-brand')}>
        <button type="button" onClick={() => toggle(item.id, item)} aria-pressed={!!p} className="flex items-center gap-3 text-left">
          <span className={cx('grid h-7 w-7 flex-none place-items-center rounded-full border-2', p ? 'border-brand bg-brand text-white' : 'border-slate-400')}>
            {p && (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12l5 5L20 7" />
              </svg>
            )}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[15px] font-semibold leading-snug">{item.title}</span>
            <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
              <ListTag listId={item.listId} />
              {item.due && <span className={cx(isOverdue(item) && 'font-semibold text-rose-700')}>{niceDate(item.due)}</span>}
              {isLong(item) && <span className="font-semibold text-emerald-800">· {pctOf(item)}% done</span>}
              {(item.snoozes ?? 0) > 0 && <span>· moved {item.snoozes}×</span>}
            </span>
          </span>
        </button>
        {p && (
          <div className="flex flex-col gap-3 pl-10">
            <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
              Tiny first step (5 minutes)
              <input
                className="h-10 rounded-lg border border-line px-2.5 text-sm font-normal text-ink"
                placeholder="e.g. Open the file"
                value={p.nextStep ?? ''}
                onChange={(e) => setPicks({ ...picks, [item.id]: { ...p, nextStep: e.target.value } })}
              />
            </label>
            <div className="flex gap-1.5" role="group" aria-label="Time of day">
              {(['morning', 'afternoon', 'evening'] as Slot[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={p.slot === s}
                  onClick={() => setPicks({ ...picks, [item.id]: { ...p, slot: p.slot === s ? undefined : s } })}
                  className={cx('min-h-8 rounded-full px-3 text-xs capitalize', p.slot === s ? 'bg-brand font-semibold text-white' : 'border border-line text-slate-700')}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderGroup = (title: string, list: Item[], tone?: string) =>
    list.length ? (
      <section className="flex flex-col gap-2">
        <Overline className={tone}>{title}</Overline>
        {list.map(renderRow)}
      </section>
    ) : null;

  const nothing = !groups.carried.length && !groups.pickedToday.length && !groups.due.length && !groups.suggested.length;

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 px-5 pb-40 pt-6">
      <div className="flex items-center gap-3">
        <a href={href({ name: 'today' })} aria-label="Back to Today" className="grid h-10 w-10 place-items-center rounded-xl bg-white">
          <ChevronLeft size={20} />
        </a>
        <span className="text-[13px] font-semibold text-muted">Morning plan · 2 minutes</span>
      </div>
      <div className="flex flex-col gap-1.5">
        <h1 className="font-display text-[28px] font-semibold leading-tight">Pick up to {limit} for today</h1>
        <p className="text-[15px] text-muted">{limit} done beats ten listed. The rest stay safe in your lists.</p>
      </div>

      <div className="sticky top-2 z-10 flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-sm">
        <span className="font-display text-2xl font-bold text-brand">
          {count} / {limit}
        </span>
        <span className="text-sm text-slate-600">picked</span>
        <div className="ml-auto flex gap-1">
          {Array.from({ length: limit }).map((_, i) => (
            <span key={i} className={cx('h-2 w-6 rounded-full', i < count ? 'bg-brand' : 'bg-slate-200')} />
          ))}
        </div>
      </div>
      {warn && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950" role="status">
          That's {limit} already. Finish these first; unpick one to swap. (You can change the limit in Settings.)
        </p>
      )}

      {nothing ? (
        <div className="rounded-2xl bg-white p-5 text-center text-sm text-muted">Your lists are empty. Add what's on your mind first.</div>
      ) : (
        <>
          {renderGroup('Carried over', groups.carried, 'text-amber-800')}
          {renderGroup('Picked for today', groups.pickedToday.filter((i) => !groups.carried.includes(i)))}
          {renderGroup('Due today or overdue', groups.due, 'text-rose-700')}
          {renderGroup('Grow from box II · important, not urgent', groups.grow, 'text-brand')}
          {renderGroup('Suggested from your lists', groups.suggested)}
        </>
      )}
      <Button variant="secondary" onClick={() => openCapture({ horizon: 'today' })}>
        + Add something new
      </Button>

      <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-5 pt-3 backdrop-blur">
        <div className="mx-auto max-w-2xl">
          <Button className="h-13 w-full" onClick={commit}>
            {count ? `Commit to these ${count}` : 'Save plan'}
          </Button>
        </div>
      </div>
    </main>
  );
}
