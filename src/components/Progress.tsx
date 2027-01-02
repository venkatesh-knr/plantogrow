import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { niceDate, today, uid } from '../lib/logic';
import { countOf, countPatch, gainOn, isLong, lastWorked, pctOf, trackOf, trackText } from '../lib/progress';
import { useStore } from '../store';
import type { Item, TrackKind } from '../types';
import { listById } from '../config';
import { useUI } from '../ui-store';
import { Button, Chip, ProgressBar, Sheet, Toggle, cx, inputCls } from './ui';

/** Bar, percent and what happened last, under a long task's title */
export function LongBar({ item }: { item: Item }) {
  const t = today();
  const p = pctOf(item);
  const gain = gainOn(item, t);
  const last = lastWorked(item);
  return (
    <span className="flex w-full flex-col gap-1.5 pt-1">
      <span role="img" aria-label={`${p} percent done`}>
        <ProgressBar value={p / 100} barClass="bg-brand" />
      </span>
      <span className="flex flex-wrap justify-between gap-x-2 whitespace-nowrap text-xs font-semibold">
        <span className="text-brand-dark">{p}% done</span>
        <span className={item.dayDone === t || gain ? 'text-brand' : 'font-normal text-muted'}>
          {item.dayDone === t ? `${gain ? `+${gain}% · ` : ''}done for today` : gain ? `+${gain}% today` : last ? `Moved ${niceDate(last) === 'Yesterday' ? 'yesterday' : niceDate(last)}` : p ? '' : 'Not started'}
        </span>
      </span>
    </span>
  );
}

/** The bar, the steps or the count, whichever this task uses */
export function ProgressFields({ item, onChange, big }: { item: Item; onChange: (patch: Partial<Item>) => void; big?: boolean }) {
  const kind = trackOf(item);
  const p = pctOf(item);
  const [newStep, setNewStep] = useState('');
  const num = big ? 'font-display text-[52px] font-semibold leading-none text-brand' : 'font-display text-[30px] font-semibold leading-none text-brand';
  const prev = [...(item.work ?? [])].reverse().find((w) => w.date < today());
  const field = 'h-12 w-full rounded-xl border border-line bg-white px-3 text-base font-normal outline-none focus:border-brand';

  const addStep = () => {
    if (newStep.trim()) onChange({ steps: [...(item.steps ?? []), { id: uid(), title: newStep.trim(), done: false }] });
    setNewStep('');
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <output className={num}>{p}%</output>
        <span className="text-[13px] text-muted">{kind === 'percent' ? (prev ? `was ${prev.to}% ${niceDate(prev.date) === 'Yesterday' ? 'yesterday' : `on ${niceDate(prev.date)}`}` : '') : trackText(item)}</span>
      </div>
      {kind === 'percent' ? (
        <>
          <input type="range" min={0} max={100} step={5} value={p} aria-label="How far, in percent" onChange={(e) => onChange({ pct: Number(e.target.value) })} className="range h-11 w-full" style={{ ['--p' as string]: `${p}%` }} />
          <div className="grid grid-cols-4 gap-2">
            {[25, 50, 75, 100].map((n) => (
              <Chip key={n} className="min-h-11 rounded-xl px-1" active={p === n} onClick={() => onChange({ pct: n })}>
                {n === 100 ? 'Finished' : `${n}%`}
              </Chip>
            ))}
          </div>
        </>
      ) : (
        <ProgressBar value={p / 100} className="h-2.5 bg-slate-200" barClass="bg-brand" />
      )}
      {kind === 'count' &&
        (() => {
          const c = countOf(item);
          const pages = listById(item.listId).area === 'read';
          const set = (x: Partial<typeof c>) => onChange(countPatch(item, { ...c, ...x }));
          return (
            <div className={cx('grid gap-2', pages ? 'grid-cols-2' : 'grid-cols-3')}>
              <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                {pages ? 'Now on page' : 'Done'}
                <input type="number" inputMode="numeric" min={0} value={c.done || ''} placeholder="0" onChange={(e) => set({ done: Math.max(0, Number(e.target.value)) })} className={field} />
              </label>
              <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                {pages ? 'Pages in all' : 'Out of'}
                <input type="number" inputMode="numeric" min={0} value={c.total || ''} placeholder="e.g. 10" onChange={(e) => set({ total: Math.max(0, Number(e.target.value)) })} className={field} />
              </label>
              {!pages && (
                <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                  What
                  <input value={c.unit} maxLength={20} placeholder="albums" onChange={(e) => set({ unit: e.target.value })} className={field} />
                </label>
              )}
            </div>
          );
        })()}
      {kind === 'steps' && big && (
        <div className="flex flex-col">
          {(item.steps ?? []).map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={s.done}
              onClick={() => onChange({ steps: item.steps!.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })}
              className="flex min-h-12 items-center gap-3 border-t border-slate-100 text-left text-[15px]"
            >
              <span className={cx('grid h-6 w-6 flex-none place-items-center rounded-md border-2', s.done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-400')}>{s.done && <Check size={14} strokeWidth={3} />}</span>
              <span className={cx(s.done && 'text-muted line-through')}>{s.title}</span>
            </button>
          ))}
          <form
            className="flex gap-2 pt-1"
            onSubmit={(e) => {
              e.preventDefault();
              addStep();
            }}
          >
            <input aria-label="New step" placeholder="Add a step" value={newStep} onChange={(e) => setNewStep(e.target.value)} className={cx(inputCls, 'h-11')} />
            <Button type="submit" variant="secondary" className="flex-none">
              Add
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}

/** In the editor: "Takes more than a day", how to track it, and what was done so far */
export function LongSettings({ item, onChange }: { item: Item; onChange: (patch: Partial<Item>) => void }) {
  const kind = trackOf(item);
  const start: TrackKind = item.steps?.length ? 'steps' : listById(item.listId).area === 'read' ? 'count' : 'percent';
  const work = [...(item.work ?? [])].reverse();
  const [all, setAll] = useState(false);
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 p-3.5">
      <div className="flex items-center justify-between gap-3">
        <span className="flex flex-col">
          <span className="text-sm font-semibold">Takes more than a day</span>
          <span className="text-xs text-muted">See how far you are, not only done or not done</span>
        </span>
        <Toggle on={!!kind} label="Takes more than a day" onChange={(v) => onChange({ track: v ? start : 'off' })} />
      </div>
      {kind && (
        <>
          <div role="group" aria-label="How to track it" className="grid grid-cols-3 gap-2">
            {(
              [
                ['percent', 'Percent'],
                ['steps', 'Steps'],
                ['count', listById(item.listId).area === 'read' ? 'Pages' : 'Count'],
              ] as [TrackKind, string][]
            ).map(([k, l]) => (
              // moving from steps or a count to percent keeps the number reached
              <Chip key={k} className="min-h-10 rounded-xl px-1" active={kind === k} onClick={() => onChange(k === 'percent' && kind !== 'percent' && !item.pct ? { track: k, pct: pctOf(item) } : { track: k })}>
                {l}
              </Chip>
            ))}
          </div>
          <ProgressFields item={item} onChange={onChange} />
          {kind === 'steps' && <span className="text-xs text-muted">{item.steps?.length ? 'Tick the steps below and the bar fills.' : 'Add the steps below. Each one you tick fills the bar.'}</span>}
          {work.length > 0 && (
            <div className="flex flex-col">
              <span className="pb-1.5 text-[13px] font-bold text-brand-dark">What you did</span>
              {(all ? work : work.slice(0, 5)).map((w) => (
                <div key={w.date} className="grid grid-cols-[88px_48px_1fr] items-baseline gap-2 border-t border-slate-100 py-2.5 text-sm">
                  <span className="text-[13px] text-muted">{niceDate(w.date)}</span>
                  <span className="font-bold text-brand">{w.to > w.from ? `+${w.to - w.from}%` : ''}</span>
                  <span className="min-w-0 break-words">{w.notes.join(', ')}</span>
                </div>
              ))}
              {work.length > 5 && (
                <button type="button" onClick={() => setAll(!all)} className="min-h-11 text-left text-[13px] font-semibold text-brand">
                  {all ? 'Show less' : `Show all ${work.length} days`}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** "How far are you?" */
export function ProgressSheet() {
  const id = useUI((s) => s.updating);
  const { closeUpdate, openEditor, say } = useUI();
  const { items, saveProgress, toggleDone } = useStore();
  const item = id ? items.find((i) => i.id === id) : undefined;
  const [patch, setPatch] = useState<Partial<Item>>({});
  const [note, setNote] = useState('');
  const [next, setNext] = useState('');
  useEffect(() => {
    setPatch({});
    setNote('');
    setNext('');
  }, [id]);
  if (!item || item.status !== 'open' || !isLong(item)) return null;
  const draft = { ...item, ...patch };
  const full = pctOf(draft) === 100;
  const again = item.dayDone === today();

  const save = async (done: boolean) => {
    await saveProgress(item.id, { ...patch, nextStep: next }, { note, done });
    closeUpdate();
    if (full && done) await toggleDone(item.id);
    else say(done ? 'Saved. Done with this for today.' : 'Saved');
  };

  return (
    <Sheet
      open
      onClose={closeUpdate}
      title="How far are you?"
      footer={
        <div className="flex flex-col gap-1 pb-1">
          <Button className="min-h-12" onClick={() => void save(true)}>
            {full ? 'Finish this task' : again ? 'Save' : 'Save, done for today'}
          </Button>
          {(full || !again) && (
            <button type="button" onClick={() => void save(false)} className="min-h-11 text-sm font-semibold text-brand">
              {full ? 'Save, but keep it open' : 'Save and keep going today'}
            </button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-3">
          <span className="min-w-0 break-words text-[17px] font-semibold leading-snug">{item.title}</span>
          <button type="button" onClick={() => (closeUpdate(), openEditor({ id: item.id }))} className="-mt-2.5 min-h-11 flex-none text-[13px] font-semibold text-brand">
            Open task
          </button>
        </div>
        <ProgressFields item={draft} big onChange={(p) => setPatch({ ...patch, ...p })} />
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          What did you do? (optional)
          <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} className={cx(inputCls, 'font-normal')} />
        </label>
        {!full && (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Next small bit (optional)
            <input value={next} maxLength={200} onChange={(e) => setNext(e.target.value)} placeholder={item.nextStep || 'Something you can start in 5 minutes'} className={cx(inputCls, 'font-normal')} />
          </label>
        )}
      </div>
    </Sheet>
  );
}
