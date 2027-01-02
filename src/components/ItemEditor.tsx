import { Check, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  ALERT_MODES,
  AREAS,
  AREA_FIELDS,
  CADENCE_LABEL,
  HABIT_CADENCES,
  HORIZONS,
  INBOX,
  PIPELINE_STAGES,
  RECURRING_CADENCES,
  ROUTINES,
  listById,
  listLabel,
  listsOfArea,
} from '../config';
import { dueForHorizon, niceDate, nextDue, today, uid } from '../lib/logic';
import { isLong, trackOf } from '../lib/progress';
import { isNative } from '../lib/native';
import { useStore, type NewItem } from '../store';
import type { Item } from '../types';
import { useUI } from '../ui-store';
import { LongSettings } from './Progress';
import { Button, Chip, Field, Sheet, Toggle, inputCls } from './ui';

type Draft = NewItem & { plannedToday?: boolean };

export function ItemEditor() {
  const editor = useUI((s) => s.editor);
  const { closeEditor, say } = useUI();
  const items = useStore((s) => s.items);
  const { addItem, updateItem, deleteItem, toggleDone } = useStore();
  const existing: Item | undefined = editor?.id ? items.find((i) => i.id === editor.id) : undefined;
  const [d, setD] = useState<Draft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [stepText, setStepText] = useState('');

  useEffect(() => {
    setConfirmDelete(false);
    setStepText('');
    if (!editor) return setD(null);
    if (existing) {
      setD({ ...existing, plannedToday: !!existing.plannedFor && existing.plannedFor >= today() });
    } else if (editor.draft) {
      setD({ ...editor.draft });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  if (!editor || !d) return null;
  const set = (patch: Partial<Draft>) => {
    const next = { ...d, ...patch };
    setD(next);
  };
  const def = listById(d.listId ?? 'inbox');
  const asItem = { ...d, listId: d.listId ?? 'inbox' } as Item;
  const long = isLong(asItem);
  // a long task is worked on before its date, so its Top 3 is today's
  const top3Day = long ? (d.plannedFor && d.plannedFor > today() ? d.plannedFor : today()) : d.due && d.due > today() ? d.due : today();
  const top3Label = top3Day === today() ? "In today's Top 3" : niceDate(top3Day) === 'Tomorrow' ? "In tomorrow's Top 3" : `In Top 3 for ${niceDate(top3Day)}`;
  const kind = def.kind;

  const save = async () => {
    if (!d.title.trim()) return;
    const { plannedToday, ...rest } = d;
    const t = today();
    // Top 3 belongs to the item's own day: dated tomorrow -> tomorrow's Top 3
    const topDay = long ? top3Day : rest.due && rest.due > t ? rest.due : t;
    const planned = plannedToday ? topDay : rest.plannedFor && rest.plannedFor >= t ? undefined : rest.plannedFor;
    const patch: NewItem = {
      ...rest,
      title: rest.title.trim(),
      note: rest.note?.trim() || undefined,
      link: rest.link?.trim() || undefined,
      nextStep: rest.nextStep?.trim() || undefined,
      stackAfter: rest.stackAfter?.trim() || undefined,
      remindAt: rest.remindAt || undefined,
      due: rest.due || undefined,
      plannedFor: planned,
    };
    if (existing) {
      await updateItem(existing.id, patch);
      say('Saved');
    } else {
      await addItem(patch);
      say(patch.listId && patch.listId !== 'inbox' ? `Saved to ${listLabel(patch.listId)}` : 'Saved to Inbox');
    }
    closeEditor();
  };

  return (
    <Sheet
      open
      onClose={closeEditor}
      title={existing ? 'Edit' : 'New item'}
      footer={
        <div className="flex gap-2.5">
          {existing &&
            (confirmDelete ? (
              <Button
                variant="danger"
                onClick={async () => {
                  await deleteItem(existing.id);
                  closeEditor();
                  say('Deleted');
                }}
              >
                Delete for good?
              </Button>
            ) : (
              <Button variant="danger" aria-label="Delete" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={18} />
              </Button>
            ))}
          {existing && existing.status === 'open' && kind !== 'habit' && kind !== 'recurring' && (
            <Button
              variant="secondary"
              className="flex-1"
              onClick={async () => {
                await toggleDone(existing.id);
                closeEditor();
              }}
            >
              Mark done
            </Button>
          )}
          <Button className="flex-1" onClick={save} disabled={!d.title.trim()}>
            Save
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5 pt-1">
        <Field label="Title" htmlFor="ed-title">
          <input id="ed-title" className={inputCls} value={d.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>

        <Field label="List" htmlFor="ed-list">
          <select
            id="ed-list"
            className={inputCls}
            value={d.listId ?? 'inbox'}
            onChange={(e) => {
              const nl = listById(e.target.value);
              const patch: Partial<Draft> = { listId: nl.id };
              if (nl.kind === 'habit') {
                patch.routine = d.routine ?? 'morning';
                patch.cadence = d.cadence && HABIT_CADENCES.includes(d.cadence) ? d.cadence : 'daily';
              } else if (nl.kind === 'recurring') {
                patch.cadence = d.cadence && RECURRING_CADENCES.includes(d.cadence) ? d.cadence : 'monthly';
              } else if (nl.defaultHorizon && (d.horizon === 'undecided' || !d.horizon)) {
                patch.horizon = nl.defaultHorizon;
                patch.due = dueForHorizon(nl.defaultHorizon);
              }
              if (nl.kind === 'pipeline' && d.stage === undefined) patch.stage = 0;
              set(patch);
            }}
          >
            <option value={INBOX.id}>Inbox (sort later)</option>
            {AREAS.map((a) => (
              <optgroup key={a.id} label={a.name}>
                {listsOfArea(a.id).map((l) => (
                  <option key={l.id} value={l.id}>
                    {a.name} · {l.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>

        {kind === 'habit' && (
          <>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">Which routine?</span>
              <div className="grid grid-cols-4 gap-2">
                {ROUTINES.map((r) => (
                  <Chip key={r.id} className="rounded-xl px-1" active={d.routine === r.id} onClick={() => set({ routine: r.id })}>
                    {r.label}
                  </Chip>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">How often?</span>
              <div className="flex flex-wrap gap-2">
                {HABIT_CADENCES.map((c) => (
                  <Chip key={c} active={d.cadence === c} onClick={() => set({ cadence: c })}>
                    {CADENCE_LABEL[c]}
                  </Chip>
                ))}
              </div>
            </div>
            <Field label="Do it right after (optional)" htmlFor="ed-stack" hint="Tying a habit to something you already do makes it stick.">
              <input id="ed-stack" className={inputCls} placeholder="e.g. after brushing teeth" value={d.stackAfter ?? ''} onChange={(e) => set({ stackAfter: e.target.value })} />
            </Field>
            <p className="rounded-2xl bg-emerald-50 p-3.5 text-[13px] leading-5 text-emerald-900">
              <b>Start tiny.</b> Make it too easy to skip: 2 pages, not 20. Showing up every day matters more than size.
            </p>
          </>
        )}

        {kind === 'recurring' && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">How often?</span>
            <div className="flex flex-wrap gap-2">
              {RECURRING_CADENCES.map((c) => (
                <Chip key={c} active={d.cadence === c} onClick={() => set({ cadence: c })}>
                  {CADENCE_LABEL[c]}
                </Chip>
              ))}
            </div>
            {existing && (
              <span className="text-xs text-muted">
                {existing.log?.length ? `Last done ${niceDate([...existing.log].sort().at(-1)!)} · next ${niceDate(nextDue(existing))}` : 'Not done yet'}
              </span>
            )}
          </div>
        )}

        {kind === 'pipeline' && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">Stage</span>
            <div className="grid grid-cols-3 gap-2">
              {PIPELINE_STAGES.slice(0, 3).map((s, i) => (
                <Chip key={s} className="rounded-xl px-1" active={(d.stage ?? 0) === i} onClick={() => set({ stage: i })}>
                  {s}
                </Chip>
              ))}
            </div>
          </div>
        )}

        {kind !== 'habit' && kind !== 'recurring' && (
          <>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">When?</span>
              <div className="grid grid-cols-3 gap-2">
                {HORIZONS.map((h) => (
                  <Chip key={h.id} className="rounded-xl px-1" active={d.horizon === h.id} onClick={() => set({ horizon: h.id, due: dueForHorizon(h.id) ?? (['today', 'tomorrow'].includes(d.horizon ?? '') ? undefined : d.due) })}>
                    {h.label}
                  </Chip>
                ))}
              </div>
            </div>
            <Field label={long ? 'Finish by (optional)' : 'Date (optional)'} htmlFor="ed-due">
              <input id="ed-due" type="date" className={inputCls} value={d.due ?? ''} onChange={(e) => set({ due: e.target.value || undefined })} />
            </Field>
            <LongSettings item={asItem} onChange={set} />
          </>
        )}

        <div className="flex flex-col rounded-2xl border border-slate-200 px-3.5">
          <label className="flex min-h-12 items-center justify-between gap-3 border-b border-slate-100 text-sm">
            <span>Remind me at</span>
            <input type="time" value={d.remindAt ?? ''} onChange={(e) => set({ remindAt: e.target.value })} className="h-9 rounded-lg border border-line px-2" />
          </label>
          {isNative() && d.remindAt && (
            <div className="flex flex-col gap-1.5 border-b border-slate-100 py-2.5">
              <span className="text-sm">How to remind</span>
              <div role="radiogroup" aria-label="How to remind" className="grid grid-cols-3 gap-1.5">
                {ALERT_MODES.map((m) => (
                  <Chip key={m.id} className="rounded-xl px-1" active={(d.alert ?? 'notify') === m.id} onClick={() => set({ alert: m.id })}>
                    {m.label}
                  </Chip>
                ))}
              </div>
              <span className="text-xs text-muted">{ALERT_MODES.find((m) => m.id === (d.alert ?? 'notify'))?.hint}</span>
            </div>
          )}
          <div className="flex min-h-12 items-center justify-between gap-3 border-b border-slate-100 text-sm">
            <span>Important</span>
            <Toggle on={!!d.starred} onChange={(v) => set({ starred: v })} label="Important" />
          </div>
          {kind !== 'habit' && kind !== 'recurring' && (
            <div className="flex min-h-12 items-center justify-between gap-3 text-sm">
              <span>{top3Label}</span>
              <Toggle on={!!d.plannedToday} onChange={(v) => set({ plannedToday: v })} label={top3Label} />
            </div>
          )}
        </div>

        {kind !== 'habit' && (
          <Field label="Tiny first step" htmlFor="ed-step" hint="Something you can do in 5 minutes. It makes starting easy.">
            <input id="ed-step" className={inputCls} placeholder="e.g. Open the document" value={d.nextStep ?? ''} onChange={(e) => set({ nextStep: e.target.value })} />
          </Field>
        )}

        {kind !== 'habit' && kind !== 'recurring' && (
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold">Steps</span>
              {!!d.steps?.length && (
                <span className="text-xs text-muted">
                  {d.steps.filter((x) => x.done).length} of {d.steps.length} done
                </span>
              )}
            </div>
            {(d.steps ?? []).map((st) => (
              <div key={st.id} className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white pl-1 pr-1">
                <button
                  type="button"
                  aria-label={st.done ? `Mark step ${st.title} not done` : `Mark step ${st.title} done`}
                  aria-pressed={st.done}
                  onClick={() => set({ steps: d.steps!.map((x) => (x.id === st.id ? { ...x, done: !x.done } : x)) })}
                  className="grid h-10 w-10 place-items-center"
                >
                  <span className={`grid h-6 w-6 place-items-center rounded-md border-2 ${st.done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-400'}`}>
                    {st.done && <Check size={14} strokeWidth={3} />}
                  </span>
                </button>
                <input
                  aria-label="Step"
                  value={st.title}
                  onChange={(e) => set({ steps: d.steps!.map((x) => (x.id === st.id ? { ...x, title: e.target.value } : x)) })}
                  className={`h-10 flex-1 bg-transparent text-sm outline-none ${st.done ? 'text-muted line-through' : ''}`}
                />
                <button type="button" aria-label={`Remove step ${st.title}`} onClick={() => set({ steps: d.steps!.filter((x) => x.id !== st.id) })} className="grid h-10 w-10 place-items-center text-slate-500">
                  <X size={16} />
                </button>
              </div>
            ))}
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!stepText.trim()) return;
                set({ steps: [...(d.steps ?? []), { id: uid(), title: stepText.trim(), done: false }] });
                setStepText('');
              }}
            >
              <input aria-label="New step" placeholder="Add a step" className={`${inputCls} h-11`} value={stepText} onChange={(e) => setStepText(e.target.value)} />
              <Button type="submit" variant="secondary" className="flex-none">
                Add
              </Button>
            </form>
            <span className="text-xs text-muted">Break bigger things into small steps. The next open step shows on Today.</span>
          </div>
        )}

        {def.area !== 'inbox' && (AREA_FIELDS[def.area] ?? []).length > 0 && !(def.area === 'buy' && kind !== 'pipeline') && (
          <div className="flex flex-col gap-3 rounded-2xl bg-slate-50 p-3.5">
            <span className="text-xs font-bold uppercase tracking-wider text-muted">{AREAS.find((a) => a.id === def.area)!.name} details</span>
            <div className="grid grid-cols-2 gap-3">
              {AREA_FIELDS[def.area]!.filter((f) => !(trackOf(asItem) === 'count' && (f.key === 'page' || f.key === 'pages'))).map((f) => {
                const v = d.extra?.[f.key] ?? '';
                const setV = (val: string | number | undefined) => {
                  const extra = { ...(d.extra ?? {}) };
                  if (val === undefined || val === '') delete extra[f.key];
                  else extra[f.key] = val;
                  set({ extra });
                };
                if (f.type === 'choice')
                  return (
                    <div key={f.key} className="col-span-2 flex flex-col gap-1.5">
                      <span className="text-[13px] font-semibold">{f.label}</span>
                      <div className="flex flex-wrap gap-2">
                        {f.options!.map((o) => (
                          <Chip key={o} active={v === o} onClick={() => setV(v === o ? undefined : o)}>
                            {o}
                          </Chip>
                        ))}
                      </div>
                    </div>
                  );
                return (
                  <label key={f.key} className={`flex flex-col gap-1.5 text-[13px] font-semibold ${f.type === 'text' ? 'col-span-2' : ''}`}>
                    {f.label}
                    <input
                      type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
                      inputMode={f.type === 'number' ? 'numeric' : undefined}
                      placeholder={f.placeholder}
                      className={`${inputCls} h-11 font-normal`}
                      value={String(v)}
                      onChange={(e) => setV(f.type === 'number' ? (e.target.value === '' ? undefined : Number(e.target.value)) : e.target.value)}
                    />
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <Field label="Notes" htmlFor="ed-note">
          <textarea id="ed-note" rows={3} className={`${inputCls} h-auto py-2.5`} value={d.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
        </Field>

        {(def.area === 'watch' || def.area === 'read' || def.area === 'study' || def.area === 'buy' || d.link) && (
          <Field label="Link (optional)" htmlFor="ed-link">
            <input id="ed-link" type="url" inputMode="url" className={inputCls} placeholder="https://" value={d.link ?? ''} onChange={(e) => set({ link: e.target.value })} />
          </Field>
        )}
      </div>
    </Sheet>
  );
}
