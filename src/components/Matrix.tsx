import { Star } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { niceDate, today } from '../lib/logic';
import { QUADRANTS, matrixItems, moveTo, quadrantOf, sortForMatrix, type Quadrant } from '../lib/matrix';
import { useStore } from '../store';
import type { Item } from '../types';
import { useUI } from '../ui-store';
import { Sheet, cx } from './ui';

const TONE: Record<string, { bar: string; text: string; box: string; dot: string }> = {
  rose: { bar: 'border-t-rose-600', text: 'text-rose-700', box: 'border-rose-600', dot: 'bg-rose-600' },
  brand: { bar: 'border-t-brand', text: 'text-brand', box: 'border-brand', dot: 'bg-brand' },
  blue: { bar: 'border-t-blue-600', text: 'text-blue-700', box: 'border-blue-600', dot: 'bg-blue-600' },
  slate: { bar: 'border-t-slate-500', text: 'text-slate-600', box: 'border-slate-400', dot: 'bg-slate-500' },
};
const ROMAN = ['', 'I', 'II', 'III', 'IV'];
const SHOW = 5;

export function Matrix() {
  const { items, settings, toggleDone, updateItem } = useStore();
  const { openEditor, say } = useUI();
  const days = settings.urgentDays ?? 2;
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [moving, setMoving] = useState<Item | null>(null);
  const now = new Date();

  const groups = useMemo(() => {
    const g: Record<Quadrant, Item[]> = { 1: [], 2: [], 3: [], 4: [] };
    for (const i of matrixItems(items)) g[quadrantOf(i, days, now)].push(i);
    for (const q of [1, 2, 3, 4] as Quadrant[]) g[q] = sortForMatrix(g[q], now);
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, days]);

  const move = async (q: Quadrant) => {
    if (!moving) return;
    await updateItem(moving.id, moveTo(moving, q, days, now));
    say(`Moved to ${QUADRANTS[q - 1].title}`);
    setMoving(null);
  };

  return (
    <>
      <p className="text-xs text-muted">
        ★ = Important · Urgent = due within {days} day{days === 1 ? '' : 's'} or in today's Top 3
      </p>
      <div className="grid grid-cols-2 items-start gap-2">
        {QUADRANTS.map((q) => {
          const t = TONE[q.tone];
          const list = groups[q.id];
          const shown = open[q.id] ? list : list.slice(0, SHOW);
          return (
            <section key={q.id} aria-label={q.title} className={cx('flex min-w-0 flex-col rounded-2xl border-t-4 bg-white px-2.5 pb-2 pt-2.5', t.bar)}>
              <div className="flex items-center gap-1.5">
                <span className={cx('grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-bold text-white', t.dot)}>{ROMAN[q.id]}</span>
                <h2 className={cx('truncate text-[13px] font-bold', t.text)}>{q.title}</h2>
                <span className="ml-auto text-[11px] text-muted">{list.length}</span>
              </div>
              <span className="pb-1 pt-0.5 text-[11px] text-muted">{q.hint}</span>
              {list.length === 0 && <span className="border-t border-slate-100 py-2 text-xs text-muted">Nothing here</span>}
              {shown.map((i) => (
                <Row key={i.id} item={i} box={t.box} onTick={() => toggleDone(i.id)} onOpen={() => openEditor({ id: i.id })} onHold={() => setMoving(i)} />
              ))}
              {list.length > SHOW && (
                <button onClick={() => setOpen({ ...open, [q.id]: !open[q.id] })} className="min-h-9 text-xs font-semibold text-brand">
                  {open[q.id] ? 'Show less' : `View all ${list.length}`}
                </button>
              )}
            </section>
          );
        })}
      </div>
      {groups[2].length > 0 && (
        <section className="rounded-2xl bg-brand-soft p-3.5">
          <h2 className="text-sm font-bold text-brand-dark">Grow from box II</h2>
          <p className="text-[13px] leading-5">Important things slip when nothing is urgent. Plan my day offers one box II item each morning.</p>
        </section>
      )}
      <p className="text-xs leading-5 text-muted">
        Tap an item to open it. Press and hold to move it: the app changes its ★ or date, so the Matrix, Today and Calendar always agree. Habits and calls are not shown here.
      </p>

      <Sheet open={!!moving} onClose={() => setMoving(null)} title="Move to">
        {moving && (
          <div className="flex flex-col gap-2 pb-2">
            <p className="text-sm text-muted">{moving.title}</p>
            {QUADRANTS.map((q) => {
              const here = quadrantOf(moving, days, now) === q.id;
              return (
                <button
                  key={q.id}
                  disabled={here}
                  onClick={() => void move(q.id)}
                  className={cx('flex min-h-14 items-center gap-3 rounded-2xl border px-3.5 text-left', here ? 'border-brand bg-brand-soft' : 'border-line bg-white')}
                >
                  <span className={cx('grid h-6 min-w-6 place-items-center rounded-full px-1 text-[11px] font-bold text-white', TONE[q.tone].dot)}>{ROMAN[q.id]}</span>
                  <span className="flex flex-col">
                    <span className="text-[15px] font-semibold">
                      {q.title}
                      {here ? ' · here now' : ''}
                    </span>
                    <span className="text-xs text-muted">{q.hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Sheet>
    </>
  );
}

function Row({ item, box, onTick, onOpen, onHold }: { item: Item; box: string; onTick: () => void; onOpen: () => void; onHold: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const held = useRef(false);
  const t = today();
  const overdue = !!item.due && item.due < t;
  const startHold = () => {
    held.current = false;
    timer.current = setTimeout(() => {
      held.current = true;
      navigator.vibrate?.(20);
      onHold();
    }, 500);
  };
  const cancel = () => clearTimeout(timer.current);
  return (
    <div className="flex items-start gap-2 border-t border-slate-100 py-1.5">
      <button aria-label={`Mark ${item.title} done`} onClick={onTick} className="-m-1.5 grid h-9 w-9 flex-none place-items-center">
        <span className={cx('h-[18px] w-[18px] rounded-md border-2', box)} />
      </button>
      <button
        onClick={() => !held.current && onOpen()}
        onPointerDown={startHold}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onContextMenu={(e) => e.preventDefault()}
        className="flex min-w-0 flex-1 select-none flex-col text-left"
      >
        <span className="flex items-start gap-1 text-[13px] leading-[17px]">
          {item.starred && <Star size={11} className="mt-[3px] flex-none fill-amber-400 text-amber-400" aria-label="Important" />}
          <span className="break-words">{item.title}</span>
        </span>
        <span className={cx('text-[11px]', overdue ? 'font-semibold text-rose-700' : 'text-muted')}>
          {item.plannedFor === t ? "Today's Top 3" : item.due ? (overdue ? `Overdue · ${niceDate(item.due)}` : niceDate(item.due)) : 'No date'}
        </span>
      </button>
    </div>
  );
}
