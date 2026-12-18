import { ChevronLeft, Plus } from 'lucide-react';
import { useState } from 'react';
import { ItemRow } from '../components/ItemRow';
import { Button, Card, Empty, Overline, cx, inputCls } from '../components/ui';
import { CADENCE_LABEL, PIPELINE_STAGES, areaById, listById, listStyle } from '../config';
import { doneOn, isDueToday, nextDue, niceDate, today } from '../lib/logic';
import { href } from '../lib/router';
import { useStore } from '../store';
import { useUI } from '../ui-store';

export function ListView({ id }: { id: string }) {
  const def = listById(id);
  const { items, addItem, advanceStage, checkIn } = useStore();
  const { openEditor, say } = useUI();
  const [title, setTitle] = useState('');
  const [showDone, setShowDone] = useState(false);
  const [stage, setStage] = useState(0);
  const mine = items.filter((i) => i.listId === id && i.status !== 'dropped');
  const open = mine.filter((i) => i.status === 'open');
  const done = mine.filter((i) => i.status === 'done').sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''));
  const areaName = def.area === 'inbox' ? 'Inbox' : areaById(def.area).name;

  const add = async () => {
    if (!title.trim()) return;
    await addItem({ title: title.trim(), listId: id });
    setTitle('');
    say('Added');
  };

  if (def.kind === 'habit') {
    return (
      <main className="mx-auto max-w-2xl px-5 pt-6">
        <Empty title="Habits live in the Habits tab" action={<a className="font-semibold text-brand" href={href({ name: 'habits' })}>Open Habits</a>} />
      </main>
    );
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-5 pb-32 pt-6">
      <div className="flex items-center gap-3">
        <a href={href({ name: 'lists', view: 'list' })} aria-label="Back to lists" className="grid h-10 w-10 place-items-center rounded-xl bg-white">
          <ChevronLeft size={20} />
        </a>
        <span className={cx('rounded-full px-2.5 py-1 text-xs font-semibold', listStyle(id).chip)}>{areaName}</span>
      </div>
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-[26px] font-semibold leading-tight">{def.area === 'inbox' ? 'Inbox' : def.name}</h1>
        <p className="text-sm text-muted">
          {def.kind === 'pipeline' ? 'Bigger purchases move through 3 steps, so you buy with a clear head.' : def.hint}
        </p>
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          aria-label={`Add to ${def.name}`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={def.kind === 'recurring' ? 'Who do you want to keep in touch with?' : def.kind === 'pipeline' ? 'Something to research' : 'Add an item'}
          className={inputCls}
        />
        <Button type="submit" aria-label="Add" className="w-12 flex-none px-0">
          <Plus size={20} />
        </Button>
      </form>

      {def.kind === 'pipeline' ? (
        <>
          <div role="tablist" className="grid grid-cols-4 gap-1 rounded-xl bg-slate-200/70 p-1">
            {PIPELINE_STAGES.map((s, i) => {
              const n = i === 3 ? done.length : open.filter((x) => (x.stage ?? 0) === i).length;
              return (
                <button
                  key={s}
                  role="tab"
                  aria-selected={stage === i}
                  onClick={() => setStage(i)}
                  className={cx('min-h-10 rounded-lg px-1 text-xs', stage === i ? 'bg-white font-bold shadow-sm' : 'font-medium text-slate-600')}
                >
                  {s === 'Ready to buy' ? 'Ready' : s} {n}
                </button>
              );
            })}
          </div>
          {(stage === 3 ? done : open.filter((x) => (x.stage ?? 0) === stage)).map((i) => (
            <Card key={i.id} className="flex flex-col gap-3 p-4">
              <button className="flex flex-col items-start gap-1 text-left" onClick={() => openEditor({ id: i.id })}>
                <span className="text-base font-semibold">{i.title}</span>
                {i.note && <span className="text-sm text-slate-600">{i.note}</span>}
                {i.due && <span className="text-[13px] font-semibold text-rose-700">Decide by {niceDate(i.due)}</span>}
              </button>
              <div className="flex gap-1">
                {[0, 1, 2].map((k) => (
                  <span key={k} className={cx('h-1.5 flex-1 rounded-full', (i.status === 'done' || k <= (i.stage ?? 0)) ? 'bg-emerald-600' : 'bg-slate-200')} />
                ))}
              </div>
              {i.status === 'open' && (
                <Button variant={(i.stage ?? 0) === 2 ? 'dark' : 'success'} onClick={() => advanceStage(i.id)}>
                  {(i.stage ?? 0) === 2 ? 'Mark as bought' : `Move to ${PIPELINE_STAGES[(i.stage ?? 0) + 1].toLowerCase()}`}
                </Button>
              )}
            </Card>
          ))}
          {(stage === 3 ? done : open.filter((x) => (x.stage ?? 0) === stage)).length === 0 && <Empty title="Nothing here" />}
        </>
      ) : def.kind === 'recurring' ? (
        <Card className="flex flex-col px-3.5">
          {open.length === 0 && <span className="py-4 text-sm text-muted">Add people you want to stay in touch with.</span>}
          {open.map((p) => {
            const due = isDueToday(p) && !doneOn(p, today());
            const last = p.log?.length ? [...p.log].sort().at(-1)! : undefined;
            return (
              <div key={p.id} className="flex min-h-16 items-center gap-3 border-t border-slate-100 py-2 first:border-0">
                <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-rose-100 text-sm font-bold text-rose-800">{p.title.charAt(0).toUpperCase()}</span>
                <button className="flex flex-1 flex-col items-start gap-0.5 text-left" onClick={() => openEditor({ id: p.id })}>
                  <span className="text-[15px] font-semibold">{p.title}</span>
                  <span className="text-xs text-muted">
                    {CADENCE_LABEL[p.cadence ?? 'monthly']} · {last ? `last ${niceDate(last)}` : 'not yet'}
                    {!due && last ? ` · next ${niceDate(nextDue(p))}` : ''}
                  </span>
                </button>
                {due ? (
                  <button onClick={() => checkIn(p.id)} className="min-h-9 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white">
                    Done, talked
                  </button>
                ) : doneOn(p, today()) ? (
                  <span className="text-xs font-semibold text-emerald-700">Talked today</span>
                ) : null}
              </div>
            );
          })}
        </Card>
      ) : (
        <>
          {open.length === 0 && <Empty title="All clear" text="Nothing open in this list." />}
          {open
            .sort((a, b) => Number(!!b.starred) - Number(!!a.starred) || (a.due ?? '9999').localeCompare(b.due ?? '9999'))
            .map((i) => (
              <ItemRow key={i.id} item={i} showList={def.area === 'inbox'} />
            ))}
          {done.length > 0 && (
            <section className="flex flex-col gap-2">
              <button onClick={() => setShowDone(!showDone)} className="min-h-10 text-left" aria-expanded={showDone}>
                <Overline>
                  {showDone ? 'Hide' : 'Show'} done · {done.length}
                </Overline>
              </button>
              {showDone && done.slice(0, 50).map((i) => <ItemRow key={i.id} item={i} showList={false} />)}
            </section>
          )}
        </>
      )}
    </main>
  );
}
