import { LongBar } from '../components/Progress';
import { Card, ListTag, cx } from '../components/ui';
import { niceDate } from '../lib/logic';
import { QUIET_DAYS, inProgress, quietFor, trackText } from '../lib/progress';
import { useStore } from '../store';
import { useUI } from '../ui-store';

/** Every task that takes more than a day */
export function InProgress() {
  const items = useStore((s) => s.items);
  const { openUpdate, openEditor } = useUI();
  const list = inProgress(items);
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-5 pb-32 pt-6">
      <a href="#/lists" className="flex min-h-11 w-fit items-center text-sm font-semibold text-brand">
        ‹ Lists
      </a>
      <h1 className="-mt-3 font-display text-[28px] font-semibold leading-tight">In progress</h1>
      <p className="-mt-2 text-sm leading-5 text-muted">Things that take more than a day. Quiet ones come first. Tap one to update it.</p>
      {list.map((i) => {
        const quiet = quietFor(i);
        return (
          <button key={i.id} type="button" onClick={() => openUpdate(i.id)} className={cx('flex flex-col gap-1.5 rounded-2xl bg-white p-3.5 text-left', quiet >= QUIET_DAYS && 'ring-1 ring-amber-300')}>
            <span className="text-[15px] font-semibold leading-snug">{i.title}</span>
            <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
              <ListTag listId={i.listId} />
              {trackText(i) && <span>{trackText(i)}{i.due ? ' ·' : ''}</span>}
              {i.due && <span>by {niceDate(i.due)}</span>}
              {quiet >= QUIET_DAYS && <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900">Quiet for {quiet} days</span>}
            </span>
            <LongBar item={i} />
          </button>
        );
      })}
      {!list.length && (
        <Card className="flex flex-col items-start gap-1 p-4 text-sm leading-6 text-muted">
          Nothing here yet. Open a task that needs more than one day and turn on “Takes more than a day”.
          <button onClick={() => openEditor({ draft: { title: '', track: 'percent' } })} className="min-h-11 font-semibold text-brand">
            Add one
          </button>
        </Card>
      )}
    </main>
  );
}
