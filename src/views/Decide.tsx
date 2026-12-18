import { ChevronLeft } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, Empty, ListTag, Overline } from '../components/ui';
import { isRepeating, isStale, staleReasons } from '../lib/logic';
import { href } from '../lib/router';
import { useStore } from '../store';
import { useUI } from '../ui-store';

/** One stale item at a time: do it this week, break it down, keep for later or let it go */
export function Decide() {
  const { items, settings, decide } = useStore();
  const { openEditor, say } = useUI();
  const [doneCount, setDoneCount] = useState(0);
  const now = new Date();
  const queue = items
    .filter((i) => isStale(i, settings.staleDays, now) && !isRepeating(i))
    .sort((a, b) => (b.snoozes ?? 0) - (a.snoozes ?? 0) || a.updatedAt.localeCompare(b.updatedAt));
  const item = queue[0];
  const total = queue.length + doneCount;

  const act = async (d: 'week' | 'later' | 'drop') => {
    await decide(item.id, d);
    setDoneCount(doneCount + 1);
    say(d === 'week' ? 'Moved to this week' : d === 'later' ? 'Kept for later' : 'Let go. One less thing to carry.');
  };

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-5 pb-32 pt-6">
      <a href={href({ name: 'today' })} aria-label="Back to Today" className="grid h-10 w-10 place-items-center rounded-xl bg-white">
        <ChevronLeft size={20} />
      </a>
      <div className="flex flex-col gap-1.5">
        <h1 className="font-display text-[28px] font-semibold leading-tight">
          {queue.length ? `${queue.length} ${queue.length === 1 ? 'item needs' : 'items need'} a decision` : 'All decided'}
        </h1>
        <p className="text-[15px] leading-6 text-muted">
          Old plans weigh on you. Decide once: do it, shrink it, park it or let it go. Nothing is deleted without you.
        </p>
      </div>

      {!item ? (
        <Empty
          title={doneCount ? `You decided on ${doneCount} ${doneCount === 1 ? 'item' : 'items'}. Lighter already.` : 'Nothing is waiting too long.'}
          text={`Items show up here after ${settings.staleDays} days without change, or after being moved 3 times.`}
          action={
            <a href={href({ name: 'today' })} className="mt-1 font-semibold text-brand">
              Back to Today
            </a>
          }
        />
      ) : (
        <>
          <span className="text-[13px] font-semibold text-slate-600">
            {doneCount + 1} of {total}
          </span>
          <Card className="flex flex-col gap-4 p-5 shadow-sm">
            <div className="flex flex-wrap gap-1.5">
              {staleReasons(item, settings.staleDays, now).map((r) => (
                <span key={r} className="rounded-md bg-amber-100 px-2 py-1 text-xs font-bold text-amber-950">
                  {r}
                </span>
              ))}
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xl font-bold">{item.title}</span>
              <span>
                <ListTag listId={item.listId} />
              </span>
              {item.note && <span className="text-sm text-slate-600">{item.note}</span>}
            </div>
            <span className="text-[15px] font-semibold">Do you still want to do this?</span>
            <div className="flex flex-col gap-2">
              <Button className="justify-between! text-left" onClick={() => act('week')}>
                <span>Do it this week</span>
                <span className="text-xs font-medium text-emerald-100">moves to This week</span>
              </Button>
              <Button variant="secondary" className="justify-between! text-left" onClick={() => openEditor({ id: item.id })}>
                <span>Break it into small steps</span>
                <span className="text-xs font-medium text-muted">opens the item</span>
              </Button>
              <Button variant="secondary" className="justify-between! text-left" onClick={() => act('later')}>
                <span>Keep for later</span>
                <span className="text-xs font-medium text-muted">moves to Long term</span>
              </Button>
              <Button variant="danger" className="justify-between! text-left" onClick={() => act('drop')}>
                <span>Let it go</span>
                <span className="text-xs font-medium text-muted">kept in history</span>
              </Button>
            </div>
          </Card>
          {queue.length > 1 && (
            <section className="flex flex-col gap-2">
              <Overline>Next up</Overline>
              {queue.slice(1, 4).map((i) => (
                <Card key={i.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-sm">{i.title}</span>
                  <span className="flex-none text-xs text-muted">{staleReasons(i, settings.staleDays, now)[0]}</span>
                </Card>
              ))}
            </section>
          )}
        </>
      )}
      <p className="text-center text-xs text-muted">When an item counts as old can be changed in Settings.</p>
    </main>
  );
}
