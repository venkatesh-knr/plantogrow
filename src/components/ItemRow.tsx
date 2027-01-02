import { isLong } from '../lib/progress';
import { LongBar } from './Progress';
import { Play, Star } from 'lucide-react';
import { isOverdue, kindOf, niceDate, stepProgress, time12, today } from '../lib/logic';
import { useStore } from '../store';
import type { Item } from '../types';
import { useUI } from '../ui-store';
import { CheckButton, ListTag, cx } from './ui';

export function ItemRow({
  item,
  showList = true,
  focus = false,
  highlight = false,
  flat = false,
}: {
  item: Item;
  showList?: boolean;
  focus?: boolean;
  highlight?: boolean;
  flat?: boolean;
}) {
  const toggleDone = useStore((s) => s.toggleDone);
  const { openEditor, startFocus, openUpdate } = useUI();
  const done = item.status === 'done';
  const overdue = isOverdue(item);
  const sp = stepProgress(item);
  const pages = Number(item.extra?.pages) || 0;
  const page = Number(item.extra?.page) || 0;
  const long = !done && isLong(item);
  const restToday = item.dayDone === today();
  const firstStep = item.nextStep || sp?.next;
  return (
    <div
      className={cx(
        'flex items-start gap-3 px-3.5 py-3',
        !flat && 'rounded-2xl bg-white',
        highlight && !done && !restToday && 'ring-2 ring-brand',
        done && 'opacity-70',
      )}
    >
      <div className="pt-0.5">
        <CheckButton checked={done} onClick={() => toggleDone(item.id)} label={done ? `Mark ${item.title} not done` : `Mark ${item.title} done`} strong={highlight} />
      </div>
      <button type="button" onClick={() => openEditor({ id: item.id })} className="flex min-w-0 flex-1 flex-col items-start gap-1 text-left">
        <span className={cx('text-[15px] font-medium leading-snug', done && 'text-muted line-through', highlight && !done && 'font-semibold')}>
          {item.starred && <Star size={13} className="mr-1 inline -translate-y-px fill-amber-400 text-amber-400" aria-label="Important" />}
          {item.title}
        </span>
        {!done && firstStep && <span className="text-[13px] text-muted">{item.nextStep ? 'First step' : 'Next step'}: {firstStep}</span>}
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          {showList && <ListTag listId={item.listId} />}
          {long && item.due && !overdue ? <span>by {niceDate(item.due)}</span> : item.due && !done && !(item.due === today() && kindOf(item) === 'today') && <span className={cx(overdue && 'font-semibold text-rose-700')}>{overdue ? `Was due ${niceDate(item.due)}` : niceDate(item.due)}</span>}
          {item.remindAt && !done && <span>· {time12(item.remindAt)}</span>}
          {item.plannedSlot && !done && <span>· {item.plannedSlot}</span>}
          {sp && !done && (
            <span className="font-semibold text-emerald-800">
              · {sp.done} of {sp.total} steps
            </span>
          )}
          {pages > 0 && !done && <span>· page {page} of {pages}</span>}
          {(item.snoozes ?? 0) >= 2 && !done && (
            <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900">Moved {item.snoozes}×</span>
          )}
        </span>
        {long && <LongBar item={item} />}
      </button>
      {((focus && !done && !(long && restToday)) || long) && (
        <span className="flex flex-none flex-col gap-1.5">
      {focus && !done && !(long && restToday) && (
        <button
          type="button"
          onClick={() => startFocus(item.id)}
          aria-label={`Start a 25-minute focus session on ${item.title}`}
          className="flex h-9 flex-none items-center gap-1 rounded-xl bg-brand-soft px-2.5 text-[13px] font-semibold text-indigo-800"
        >
          <Play size={13} fill="currentColor" />
          Focus
        </button>
      )}
      {long && (
        <button type="button" onClick={() => openUpdate(item.id)} aria-label={`Update progress of ${item.title}`} className="h-9 flex-none rounded-xl bg-brand-soft px-2.5 text-[13px] font-semibold text-indigo-800">
          Update
        </button>
      )}
        </span>
      )}
    </div>
  );
}
