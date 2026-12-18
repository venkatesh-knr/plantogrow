import { useEffect, useMemo, useState } from 'react';
import { AREAS, HORIZONS, ROUTINES, listById, listLabel, listsOfArea } from '../config';
import { useStore, type NewItem } from '../store';
import type { AreaId, Horizon, Routine } from '../types';
import { useUI } from '../ui-store';
import { Button, Chip, Sheet, Toggle, cx, inputCls } from './ui';

type Pick = AreaId | 'habit' | null;

/** Choose the best list inside an area for a "When?" */
export function pickList(area: AreaId, h: Horizon): string {
  const ls = listsOfArea(area).filter((l) => l.kind !== 'habit');
  const by = (f: (id: string, kind: string) => boolean) => ls.find((l) => f(l.id, l.kind))?.id;
  if (h === 'today' || h === 'tomorrow') return by((_, k) => k === 'today') ?? by((id) => /short|now|week/.test(id)) ?? ls[0].id;
  if (h === 'long') return by((id) => /long|next/.test(id)) ?? ls.at(-1)!.id;
  if (h === 'week') return by((id) => /short|now|week/.test(id)) ?? by((_, k) => k === 'pipeline') ?? ls[0].id;
  if (h === 'month') return by((id) => /short|later|regular/.test(id)) ?? by((_, k) => k === 'pipeline') ?? ls[0].id;
  // not decided: a backlog list, never a "today" list
  return by((id, k) => k !== 'today' && /long|later|next|regular/.test(id)) ?? by((_, k) => k !== 'today') ?? ls[0].id;
}

export function CaptureSheet() {
  const capture = useUI((s) => s.capture);
  const { closeCapture, openEditor, say } = useUI();
  const addItem = useStore((s) => s.addItem);
  const areas = useStore((s) => s.settings.areas);

  const [title, setTitle] = useState('');
  const [area, setArea] = useState<Pick>(null);
  const [listId, setListId] = useState<string | undefined>();
  const [manualList, setManualList] = useState(false);
  const [horizon, setHorizon] = useState<Horizon>('undecided');
  const [horizonSet, setHorizonSet] = useState(false);
  const [routine, setRoutine] = useState<Routine>('morning');
  const [starred, setStarred] = useState(false);
  const [remindAt, setRemindAt] = useState('');

  useEffect(() => {
    if (!capture) return;
    const p = capture.preset ?? {};
    setTitle(p.title ?? '');
    setStarred(!!p.starred);
    setRemindAt('');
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

  useEffect(() => {
    if (area && area !== 'habit' && !manualList) setListId(pickList(area, horizon));
  }, [area, horizon, manualList]);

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
      horizon: isHabit ? 'undecided' : horizonSet || !listId ? horizon : (listById(listId).defaultHorizon ?? horizon),
      routine: isHabit ? routine : undefined,
      starred,
      remindAt: remindAt || undefined,
    };
  };

  const save = async () => {
    if (!title.trim()) return;
    const d = draft();
    await addItem(d);
    closeCapture();
    say(d.listId === 'inbox' ? 'Saved to Inbox. Sort it later.' : `Saved to ${listLabel(d.listId!)}`);
  };

  const sub = area && area !== 'habit' ? listsOfArea(area).filter((l) => l.kind !== 'habit') : [];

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
                <Chip key={h.id} active={horizon === h.id} onClick={() => (setHorizon(h.id), setHorizonSet(true))} className="rounded-xl px-1">
                  {h.label}
                </Chip>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col rounded-2xl border border-slate-200 px-3.5">
          <label className="flex min-h-12 items-center justify-between gap-3 border-b border-slate-100 text-sm">
            <span>Remind me at</span>
            <input type="time" value={remindAt} onChange={(e) => setRemindAt(e.target.value)} className="h-9 rounded-lg border border-line px-2" />
          </label>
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
