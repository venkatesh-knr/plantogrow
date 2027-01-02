import { addDays, endOfMonth, endOfWeek, format, parseISO } from 'date-fns';
import { CalendarPlus, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ALERT_MODES, AREAS, HORIZONS, ROUTINES, listById, listLabel, listsOfArea } from '../config';
import { fmt, nightDay, today } from '../lib/logic';
import { isNative } from '../lib/native';
import { useStore, type NewItem } from '../store';
import type { AlertMode, AreaId, Horizon, Routine } from '../types';
import { useJournal } from '../journal-store';
import { notesLocked, useLock } from '../lib/lock';
import { go } from '../lib/router';
import { noteTags } from '../lib/tags';
import { useUI } from '../ui-store';
import { Button, Chip, Sheet, Toggle, cx, inputCls } from './ui';

type Pick = AreaId | 'habit' | null;

/** The "When?" that matches a chosen date */
export function horizonForDate(d: string, now = new Date()): Horizon {
  const t = today(now);
  if (d <= t) return 'today';
  if (d === fmt(addDays(now, 1))) return 'tomorrow';
  if (d <= fmt(endOfWeek(now, { weekStartsOn: 1 })) || d <= fmt(addDays(now, 7))) return 'week';
  if (d <= fmt(endOfMonth(now)) || d <= fmt(addDays(now, 31))) return 'month';
  return 'long';
}

/** Choose the best list inside an area for a "When?" */
export function pickList(area: AreaId, h: Horizon): string {
  const ls = listsOfArea(area).filter((l) => l.kind !== 'habit');
  const by = (f: (id: string, kind: string) => boolean) => ls.find((l) => f(l.id, l.kind))?.id;
  if (h === 'today' || h === 'tomorrow') return by((_, k) => k === 'today') ?? by((id) => /short|now|week/.test(id)) ?? ls[0].id;
  if (h === 'long') return by((id) => /long|next/.test(id)) ?? ls.at(-1)!.id;
  if (h === 'week') return by((id) => /short|now|week/.test(id)) ?? by((_, k) => k === 'pipeline') ?? by((_, k) => k !== 'today') ?? ls[0].id;
  if (h === 'month') return by((id) => /short|later|regular/.test(id)) ?? by((_, k) => k === 'pipeline') ?? by((_, k) => k !== 'today') ?? ls[0].id;
  // not decided: a backlog list, never a "today" list
  return by((id, k) => k !== 'today' && /long|later|next|regular/.test(id)) ?? by((_, k) => k !== 'today') ?? ls[0].id;
}

export function CaptureSheet() {
  const capture = useUI((s) => s.capture);
  const { closeCapture, openEditor, say } = useUI();
  const addItem = useStore((s) => s.addItem);
  const areas = useStore((s) => s.settings.areas);

  const [mode, setMode] = useState<'task' | 'note'>('task');
  const [title, setTitle] = useState('');
  const [area, setArea] = useState<Pick>(null);
  const [listId, setListId] = useState<string | undefined>();
  const [manualList, setManualList] = useState(false);
  const [horizon, setHorizon] = useState<Horizon>('undecided');
  const [horizonSet, setHorizonSet] = useState(false);
  const [routine, setRoutine] = useState<Routine>('morning');
  const [starred, setStarred] = useState(false);
  const [remindAt, setRemindAt] = useState('');
  const [alert, setAlert] = useState<AlertMode>('notify');
  /** "On a date…": one or more exact dates (one item is made per date) */
  const [onDate, setOnDate] = useState(false);
  const [dates, setDates] = useState<string[]>([]);
  const [pending, setPending] = useState('');

  useEffect(() => {
    if (!capture) return;
    const p = capture.preset ?? {};
    setMode('task');
    setTitle(p.title ?? '');
    setStarred(!!p.starred);
    setRemindAt('');
    setAlert('notify');
    setOnDate(false);
    setDates([]);
    setPending(fmt(addDays(new Date(), 1)));
    setRoutine((p.routine as Routine) ?? 'morning');
    if (p.listId && p.listId !== 'inbox') {
      const def = listById(p.listId);
      setArea(def.kind === 'habit' ? 'habit' : (def.area as AreaId));
      setListId(p.listId);
      setManualList(true);
      setHorizon(p.horizon ?? def.defaultHorizon ?? 'undecided');
      setHorizonSet(!!p.horizon);
    } else {
      setArea(null);
      setListId(undefined);
      setManualList(false);
      setHorizon(p.horizon ?? 'undecided');
      setHorizonSet(!!p.horizon);
    }
  }, [capture]);

  // with exact dates, the list follows the first date
  const effHorizon: Horizon = onDate && dates.length ? horizonForDate([...dates].sort()[0]) : horizon;
  useEffect(() => {
    if (area && area !== 'habit' && !manualList) setListId(pickList(area, effHorizon));
  }, [area, effHorizon, manualList]);

  const areaChips = useMemo(() => {
    const on = AREAS.filter((a) => areas.includes(a.id));
    const off = AREAS.filter((a) => !areas.includes(a.id));
    return [...on, ...off];
  }, [areas]);

  const draft = (): NewItem => {
    const isHabit = area === 'habit';
    return {
      title: title.trim(),
      listId: isHabit ? 'do-habit' : (listId ?? 'inbox'),
      // "When?" left untouched: the list decides (Long term lists → long term, Today lists → today)
      horizon: isHabit ? 'undecided' : onDate && dates.length ? effHorizon : horizonSet || !listId ? horizon : (listById(listId).defaultHorizon ?? horizon),
      due: !isHabit && onDate && dates.length ? [...dates].sort()[0] : undefined,
      routine: isHabit ? routine : undefined,
      starred,
      remindAt: remindAt || undefined,
      alert: remindAt && alert !== 'notify' ? alert : undefined,
    };
  };

  const addDate = () => {
    if (!pending || dates.includes(pending)) return;
    setDates([...dates, pending].sort());
  };

  const save = async () => {
    if (!title.trim()) return;
    const d = draft();
    const all = !d.due ? [undefined] : [...dates].sort();
    for (const due of all) {
      await addItem(due ? { ...d, due, horizon: horizonForDate(due) } : d);
    }
    closeCapture();
    const where = d.listId === 'inbox' ? 'Inbox' : listLabel(d.listId!);
    say(all.length > 1 ? `Saved ${all.length} times to ${where}, one per date` : d.listId === 'inbox' && !d.due ? 'Saved to Inbox. Sort it later.' : `Saved to ${where}`);
  };

  const sub = area && area !== 'habit' ? listsOfArea(area).filter((l) => l.kind !== 'habit') : [];

  // a preset means it was opened from a list or a day: stay with a task
  const tabs = !capture?.preset && (
    <div role="group" aria-label="What to add" className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-200/70 p-1">
      {(['task', 'note', 'journal'] as const).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={mode === m}
          onClick={() => {
            if (m !== 'journal') return setMode(m);
            closeCapture();
            go({ name: 'journal', view: 'write', date: nightDay() });
          }}
          className={cx('min-h-10 rounded-lg text-sm', mode === m ? 'bg-white font-bold shadow-sm' : 'font-medium text-slate-600')}
        >
          {m === 'task' ? 'Task' : m === 'note' ? 'Note' : 'Journal'}
        </button>
      ))}
    </div>
  );

  if (mode === 'note') return <NoteCapture open={!!capture} title={title} tabs={tabs} onClose={closeCapture} />;

  return (
    <Sheet
      open={!!capture}
      onClose={closeCapture}
      title="What do you want to do?"
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="secondary" disabled={!title.trim()} onClick={() => openEditor({ draft: draft() })}>
            Add details
          </Button>
          <Button disabled={!title.trim()} onClick={save}>
            Save
          </Button>
        </div>
      }
    >
      {tabs}
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <input
            autoFocus
            aria-label="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Call the plumber"
            className={cx(inputCls, 'h-13 border-2 border-indigo-300 text-[17px]')}
          />
          <span className="text-xs text-muted">Only the title is needed. Skip the rest and it goes to your Inbox.</span>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Which list?</span>
          <div className="flex flex-wrap gap-2">
            {areaChips.map((a) => (
              <Chip
                key={a.id}
                active={area === a.id}
                onClick={() => {
                  setArea(area === a.id ? null : a.id);
                  setManualList(false);
                }}
              >
                {a.name}
              </Chip>
            ))}
            <Chip active={area === 'habit'} onClick={() => setArea(area === 'habit' ? null : 'habit')}>
              Habit
            </Chip>
          </div>
          {sub.length > 1 && (
            <div className="mt-1 flex flex-wrap gap-2 rounded-xl bg-slate-50 p-2">
              {sub.map((l) => (
                <button
                  type="button"
                  key={l.id}
                  aria-pressed={listId === l.id}
                  onClick={() => {
                    setListId(l.id);
                    setManualList(true);
                    if (l.kind === 'today' && horizon === 'undecided') setHorizon('today');
                  }}
                  className={cx(
                    'min-h-8 rounded-lg px-2.5 text-[13px]',
                    listId === l.id ? 'bg-white font-semibold text-indigo-800 shadow-sm ring-1 ring-indigo-300' : 'text-slate-700',
                  )}
                >
                  {l.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {area === 'habit' ? (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">Which routine?</span>
            <div className="grid grid-cols-4 gap-2">
              {ROUTINES.map((r) => (
                <Chip key={r.id} active={routine === r.id} onClick={() => setRoutine(r.id)} className="rounded-xl px-1">
                  {r.label}
                </Chip>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">When?</span>
            <div className="grid grid-cols-3 gap-2">
              {HORIZONS.map((h) => (
                <Chip key={h.id} active={!onDate && horizon === h.id} onClick={() => (setHorizon(h.id), setHorizonSet(true), setOnDate(false))} className="rounded-xl px-1">
                  {h.label}
                </Chip>
              ))}
              <Chip active={onDate} onClick={() => setOnDate(!onDate)} className="col-span-3 rounded-xl px-1">
                <CalendarPlus size={15} className="mr-1 inline" aria-hidden="true" />
                {onDate && dates.length ? `On ${dates.length === 1 ? format(parseISO(dates[0]), 'EEE, d MMM') : `${dates.length} dates`}` : 'On a date…'}
              </Chip>
            </div>
            {onDate && (
              <div className="flex flex-col gap-2 rounded-xl bg-slate-50 p-2.5">
                <div className="flex gap-2">
                  <input
                    type="date"
                    aria-label="Date"
                    min={today()}
                    value={pending}
                    onChange={(e) => setPending(e.target.value)}
                    className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-white px-2 text-sm"
                  />
                  <button type="button" onClick={addDate} disabled={!pending} className="h-10 flex-none rounded-lg bg-brand px-3 text-[13px] font-semibold text-white disabled:opacity-50">
                    {dates.length ? 'Add date' : 'Set date'}
                  </button>
                </div>
                {dates.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {dates.map((d) => (
                      <span key={d} className="flex items-center gap-1 rounded-full bg-white py-1 pl-2.5 pr-1 text-[13px] font-semibold text-brand-dark ring-1 ring-line">
                        {format(parseISO(d), 'EEE, d MMM')}
                        <button type="button" aria-label={`Remove ${d}`} onClick={() => setDates(dates.filter((x) => x !== d))} className="grid h-6 w-6 place-items-center rounded-full text-muted">
                          <X size={13} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <span className="text-xs text-muted">
                  {dates.length > 1 ? 'One copy is saved for each date, each with its own reminder.' : 'Add more dates to repeat it on those days.'}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col rounded-2xl border border-slate-200 px-3.5">
          <label className="flex min-h-12 items-center justify-between gap-3 border-b border-slate-100 text-sm">
            <span>Remind me at</span>
            <input type="time" value={remindAt} onChange={(e) => setRemindAt(e.target.value)} className="h-9 rounded-lg border border-line px-2" />
          </label>
          {remindAt && isNative() && (
            <div className="flex flex-col gap-1.5 border-b border-slate-100 py-2.5">
              <span className="text-sm">How to remind</span>
              <div role="radiogroup" aria-label="How to remind" className="grid grid-cols-3 gap-1.5">
                {ALERT_MODES.map((m) => (
                  <Chip key={m.id} active={alert === m.id} onClick={() => setAlert(m.id)} className="rounded-xl px-1">
                    {m.label}
                  </Chip>
                ))}
              </div>
              <span className="text-xs text-muted">{ALERT_MODES.find((m) => m.id === alert)?.hint}</span>
            </div>
          )}
          {remindAt && !(onDate && dates.length) && area !== 'habit' && effHorizon !== 'today' && effHorizon !== 'tomorrow' && (
            <span className="border-b border-slate-100 py-2 text-xs text-muted">No date chosen: it reminds you today, or tomorrow if that time has passed.</span>
          )}
          <div className="flex min-h-12 items-center justify-between gap-3 text-sm">
            <span>Important</span>
            <Toggle on={starred} onChange={setStarred} label="Important" />
          </div>
        </div>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

function NoteCapture({ open, title: start, tabs, onClose }: { open: boolean; title: string; tabs: ReactNode; onClose: () => void }) {
  const { notes, addNote } = useJournal();
  // writing a new note needs no PIN, but the tags of the others stay hidden
  const shut = useLock(notesLocked);
  const say = useUI((s) => s.say);
  const [title, setTitle] = useState(start);
  const [text, setText] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const empty = !title.trim() && !text.trim();
  const save = async (then: 'close' | 'open') => {
    const n = await addNote({ title: title.trim(), text: text.trim(), tags });
    onClose();
    if (then === 'open') go({ name: 'note', id: n.id });
    else say('Note saved');
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add a note"
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={() => void save('open')}>
            Add checklist
          </Button>
          <Button disabled={empty} onClick={() => void save('close')}>
            Save
          </Button>
        </div>
      }
    >
      {tabs}
      <div className="flex flex-col gap-3">
        <input aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (optional)" className={cx(inputCls, 'h-13 text-[17px]')} />
        <textarea
          autoFocus
          aria-label="Note"
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write anything"
          className="w-full resize-none rounded-xl border border-line bg-white px-3 py-2.5 text-base leading-6 outline-none focus:border-brand"
        />
        <div className="flex flex-wrap gap-1.5">
          {noteTags(shut ? [] : notes).map((t) => (
            <Chip key={t} active={tags.includes(t)} onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}>
              {t}
            </Chip>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
