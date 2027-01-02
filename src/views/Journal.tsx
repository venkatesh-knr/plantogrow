import { addMonths, format, isSameMonth, parseISO, startOfMonth, subMonths, subYears } from 'date-fns';
import { ChevronLeft, ChevronRight, Moon, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MoodFace, MoodPicker } from '../components/Mood';
import { WriteTabs } from '../components/WriteTabs';
import { Button, Card, Overline, cx } from '../components/ui';
import { hasDay, useJournal } from '../journal-store';
import { useAutosave } from '../lib/autosave';
import { entriesOn, monthGrid, pastDay } from '../lib/calendar';
import { fmtMinutes, focusMinutesOn } from '../lib/focus';
import { fmt, isEvening, nightDay, today } from '../lib/logic';
import { MOODS } from '../lib/mood';
import { go, href, writeRoute } from '../lib/router';
import { useStore } from '../store';
import type { JournalEntry } from '../types';
import { useUI } from '../ui-store';

const TO = { tomorrow: 'Tomorrow', later: 'Later', letgo: 'Let go' } as const;

const link = (e: Pick<JournalEntry, 'date'>) => href({ name: 'journal', view: 'day', date: e.date });
const preview = (e: JournalEntry) => e.text || e.grateful || e.learned || e.tomorrow || (e.mood !== undefined ? `${MOODS[e.mood].label} day` : 'Put things down before sleep');

function Face({ e, size }: { e: JournalEntry; size?: number }) {
  if (e.mood !== undefined) return <MoodFace mood={e.mood} size={size ?? 26} />;
  return <span className="grid flex-none place-items-center text-muted" style={{ width: size ?? 26, height: size ?? 26 }}>{hasDay(e) ? '•' : <Moon size={18} aria-hidden="true" />}</span>;
}

/** What the app already knows about a day */
function useFacts(date: string) {
  const { items, events, settings, progress } = useStore();
  return useMemo(() => {
    const p = pastDay(date, events, items, progress);
    const habits = new Set(events.filter((e) => e.date === date && e.type === 'habit').map((e) => e.itemId)).size;
    let done = new Set(events.filter((e) => e.date === date && e.type === 'done').map((e) => e.itemId)).size;
    let total = done + p.missed.length;
    if (date === today()) {
      const list = entriesOn(date, { items, settings, progress }).filter((e) => e.kind === 'item');
      total = Math.max(done, list.length);
      done = list.filter((e) => e.done).length;
    }
    return { p, done, total, habits, focus: focusMinutesOn(events, date) };
  }, [date, items, events, settings, progress]);
}

export function JournalPast() {
  const entries = useJournal((s) => s.entries);
  const now = new Date();
  const t = nightDay(now);
  const [month, setMonth] = useState(() => startOfMonth(parseISO(t)));
  const [q, setQ] = useState('');
  const [jump, setJump] = useState(false);
  const byDate = useMemo(() => new Map(entries.map((e) => [e.date, e])), [entries]);
  const mine = byDate.get(t);

  const back = [
    ['One year ago', fmt(subYears(parseISO(t), 1))],
    ['Six months ago', fmt(subMonths(parseISO(t), 6))],
    ['One month ago', fmt(subMonths(parseISO(t), 1))],
  ].find(([, d]) => hasDay(byDate.get(d)));

  const query = q.trim().toLowerCase();
  const inMonth = entries.filter((e) => isSameMonth(parseISO(e.date), month));
  // what was put down before sleep stays folded, so it is not searched either
  const list = (query ? entries.filter((e) => [e.text, e.grateful, e.learned, e.tomorrow].some((x) => x?.toLowerCase().includes(query))) : inMonth).slice().reverse();
  const open = (d: string) => go(byDate.has(d) ? { name: 'journal', view: 'day', date: d } : writeRoute(d));

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-5 pb-32 pt-6">
      <h1 className="font-display text-[28px] font-semibold leading-tight">Journal and notes</h1>
      <WriteTabs active="journal" />
      {!isEvening(now) && (
        <Button className="min-h-12" onClick={() => go({ name: 'journal', view: 'write', date: t })}>
          {hasDay(mine) ? 'Continue today’s entry' : 'Write today’s entry'}
        </Button>
      )}
      <a href={href({ name: 'journal', view: 'night' })} className="flex items-center gap-3 rounded-2xl bg-brand-dark p-3.5 text-white">
        <Moon size={22} className="flex-none text-indigo-200" aria-hidden="true" />
        <span className="flex flex-1 flex-col">
          <span className="text-[15px] font-bold">Tonight</span>
          <span className="text-[13px] text-indigo-200">{isEvening(now) ? 'Write about today, and put down what is open' : 'For the evening: your day, and what is still open'}</span>
        </span>
        <ChevronRight size={18} className="flex-none" aria-hidden="true" />
      </a>

      <Card className="flex flex-col gap-2 px-2.5 py-3">
        <div className="flex items-center justify-between px-1">
          <button aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))} className="grid h-11 w-11 place-items-center rounded-xl border border-line">
            <ChevronLeft size={18} />
          </button>
          <span className="font-display text-lg font-semibold">{format(month, 'MMMM yyyy')}</span>
          <button
            aria-label="Next month"
            disabled={month >= startOfMonth(now)}
            onClick={() => setMonth(addMonths(month, 1))}
            className="grid h-11 w-11 place-items-center rounded-xl border border-line disabled:opacity-40"
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="grid grid-cols-7 text-center text-xs font-semibold text-muted" aria-hidden="true">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {monthGrid(month).map((d) => {
            const ds = fmt(d);
            const e = byDate.get(ds);
            const label = e ? (e.mood !== undefined ? MOODS[e.mood].label : 'entry') : 'nothing written';
            return (
              <button
                key={ds}
                disabled={ds > t}
                onClick={() => open(ds)}
                aria-label={`${format(d, 'EEEE d MMMM')}, ${label}`}
                className={cx(
                  'flex h-12 flex-col items-center justify-center gap-1 rounded-xl border-2 text-sm disabled:opacity-40',
                  ds === t ? 'border-brand font-bold' : 'border-transparent',
                  !isSameMonth(d, month) && 'text-slate-400',
                )}
              >
                {format(d, 'd')}
                <span className={cx('h-2 w-2 rounded-full', e && (e.mood !== undefined ? MOODS[e.mood].dot : 'border-2 border-slate-400'))} />
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-muted">
          {MOODS.map((m) => (
            <span key={m.id} className="flex items-center gap-1.5">
              <span className={cx('h-2 w-2 rounded-full', m.dot)} />
              {m.label}
            </span>
          ))}
        </div>
      </Card>

      <label className="flex h-12 items-center gap-2 rounded-xl border border-line bg-white px-3">
        <Search size={18} className="text-muted" aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your journal" aria-label="Search your journal" className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
      </label>

      {!query && back && (
        <a href={link({ date: back[1] })} className="flex flex-col gap-1 rounded-2xl bg-brand-soft p-3.5">
          <span className="text-[13px] font-bold text-brand-dark">
            {back[0]} · {format(parseISO(back[1]), 'd MMMM yyyy')}
          </span>
          <span className="line-clamp-3 text-sm leading-5">{preview(byDate.get(back[1])!)}</span>
        </a>
      )}

      <Card className="flex flex-col px-3.5 pb-1 pt-2">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <Overline className="text-brand-dark">
            {query ? `${list.length} found` : `${format(month, 'MMMM')} · ${list.length} ${list.length === 1 ? 'entry' : 'entries'}`}
          </Overline>
          {jump ? (
            <input
              type="date"
              autoFocus
              aria-label="Jump to date"
              max={t}
              onChange={(e) => e.target.value.length === 10 && e.target.value >= '2000-01-01' && e.target.value <= t && open(e.target.value)}
              className="h-10 rounded-lg border border-line bg-white px-2 text-sm"
            />
          ) : (
            <button onClick={() => setJump(true)} className="min-h-11 text-[13px] font-semibold text-brand">
              Jump to date
            </button>
          )}
        </div>
        {list.map((e) => (
          <a key={e.date} href={link(e)} className="flex gap-3 border-t border-slate-100 py-3">
            <Face e={e} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-[13px] font-bold text-brand-dark">{format(parseISO(e.date), query ? 'EEE, d MMM yyyy' : 'EEE, d MMM')}</span>
              <span className="line-clamp-2 text-sm leading-5">{preview(e)}</span>
            </span>
          </a>
        ))}
        {!list.length && <p className="border-t border-slate-100 py-4 text-sm text-muted">{query ? 'No entry has those words.' : 'Nothing written this month. Tap a day above to write about it.'}</p>}
      </Card>
    </main>
  );
}

export function JournalWrite({ date }: { date: string }) {
  const { entries, saveEntry } = useJournal();
  const old = entries.find((e) => e.date === date);
  const [d, setD] = useState({ mood: old?.mood, text: old?.text ?? '', grateful: old?.grateful ?? '', learned: old?.learned ?? '', tomorrow: old?.tomorrow ?? '' });
  const [prompts, setPrompts] = useState(true);
  const f = useFacts(date);
  const isToday = date === nightDay();
  useAutosave(d, (v) => void saveEntry(date, { mood: v.mood, text: v.text, grateful: v.grateful.trim(), learned: v.learned.trim(), tomorrow: v.tomorrow.trim() }));

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-4 px-5 pb-8 pt-4">
      <div className="flex items-center justify-between">
        <a href={href({ name: 'journal', view: 'past' })} className="flex min-h-11 items-center text-sm font-semibold text-brand">
          ‹ Journal
        </a>
        <span className="text-xs text-muted">{old ? `Saved ${format(parseISO(old.updatedAt), 'h:mm a')}` : 'Saves as you type'}</span>
      </div>
      <h1 className="font-display text-[26px] font-semibold leading-tight">{format(parseISO(date), 'EEEE, d MMMM')}</h1>
      <div className="rounded-2xl bg-brand-soft p-3">
        <MoodPicker value={d.mood} onChange={(mood) => setD({ ...d, mood })} />
      </div>
      <Card className="p-3.5">
        <textarea
          aria-label="Journal entry"
          rows={7}
          value={d.text}
          onChange={(e) => setD({ ...d, text: e.target.value })}
          placeholder={isToday ? 'How was today?' : 'What do you remember about this day?'}
          className="field-sizing-content min-h-44 w-full resize-none bg-transparent text-base leading-[25px] outline-none"
        />
      </Card>
      <Card className="flex flex-col px-3.5 pb-1 pt-1">
        <button onClick={() => setPrompts(!prompts)} aria-expanded={prompts} className="flex min-h-11 items-center justify-between text-left">
          <span className="text-sm font-bold text-brand-dark">If you want a prompt</span>
          <span className="text-[13px] font-semibold text-brand">{prompts ? 'Hide' : 'Show'}</span>
        </button>
        {prompts &&
          (
            [
              ['grateful', 'One thing I am grateful for'],
              ['learned', 'What I learned today'],
              // asked in older versions: shown only where it was answered. Tonight makes a task of it instead.
              ...(old?.tomorrow ? ([['tomorrow', 'Tomorrow I want to']] as const) : []),
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex flex-col gap-0.5 border-t border-slate-100 py-2.5">
              <span className="text-[13px] font-semibold text-muted">{label}</span>
              <input value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} placeholder="Optional" className="h-8 bg-transparent text-[15px] outline-none" />
            </label>
          ))}
      </Card>
      <Card className="flex flex-col gap-2.5 p-3.5">
        <span className="text-sm font-bold text-brand-dark">{isToday ? 'Your day, added for you' : 'That day, added for you'}</span>
        <div className="grid grid-cols-3 gap-2">
          {[
            [f.total ? `${f.done} of ${f.total}` : '0', 'items done'],
            [String(f.habits), f.habits === 1 ? 'habit kept' : 'habits kept'],
            [fmtMinutes(f.focus), 'focused'],
          ].map(([a, b]) => (
            <span key={b} className="flex flex-col">
              <b className="font-display text-xl font-semibold">{a}</b>
              <span className="text-xs text-muted">{b}</span>
            </span>
          ))}
        </div>
      </Card>
      <Button className="mt-auto min-h-12" onClick={() => go({ name: 'journal', view: 'past' })}>
        Done
      </Button>
    </main>
  );
}

export function JournalDay({ date }: { date: string }) {
  const { entries, deleteEntry } = useJournal();
  const say = useUI((s) => s.say);
  const [night, setNight] = useState(false);
  const [sure, setSure] = useState(false);
  const f = useFacts(date);
  const at = entries.findIndex((e) => e.date === date);
  const e = entries[at];
  const prev = e ? entries[at - 1] : entries.filter((x) => x.date < date).at(-1);
  const next = e ? entries[at + 1] : entries.find((x) => x.date > date);
  const extra = e ? ([['Grateful for', e.grateful], ['Learned', e.learned], ['Wanted for the next day', e.tomorrow]] as const).filter(([, v]) => v) : [];
  const rows = [...f.p.done.map((x) => ({ ...x, ok: true })), ...f.p.missed.map((x) => ({ ...x, ok: false }))];

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-5 pb-32 pt-4">
      <div className="flex items-center justify-between">
        <a href={href({ name: 'journal', view: 'past' })} className="flex min-h-11 items-center text-sm font-semibold text-brand">
          ‹ Journal
        </a>
        <a href={href(writeRoute(date))} className="flex min-h-11 items-center text-sm font-semibold text-brand">
          {hasDay(e) ? 'Edit' : 'Write'}
        </a>
      </div>
      <div className="flex items-center gap-3">
        {e?.mood !== undefined && <MoodFace mood={e.mood} size={40} />}
        <div className="flex flex-col">
          <h1 className="font-display text-2xl font-semibold leading-tight">{format(parseISO(date), 'EEEE, d MMMM')}</h1>
          <span className="text-[13px] text-muted">
            {e ? `${e.mood !== undefined ? `${MOODS[e.mood].label} day · ` : ''}written ${format(parseISO(e.createdAt), fmt(parseISO(e.createdAt)) === date ? 'h:mm a' : 'd MMM yyyy')}` : 'Nothing written'}
          </span>
        </div>
      </div>
      {e && (e.text || extra.length > 0) && (
        <Card className="flex flex-col gap-3 p-4">
          {e.text && <p className="whitespace-pre-wrap break-words text-base leading-[26px]">{e.text}</p>}
          {extra.map(([k, v]) => (
            <span key={k} className={cx('flex flex-col gap-0.5', e.text && 'border-t border-slate-100 pt-3')}>
              <span className="text-[13px] font-semibold text-muted">{k}</span>
              <span className="break-words text-[15px]">{v}</span>
            </span>
          ))}
        </Card>
      )}
      {e?.night && (
        <Card className="flex flex-col px-4">
          <button onClick={() => setNight(!night)} aria-expanded={night} className="flex min-h-13 items-center gap-3 text-left">
            <Moon size={18} className="text-brand-dark" aria-hidden="true" />
            <span className="flex flex-1 flex-col py-2.5">
              <span className="text-[15px] font-semibold">What was on my mind</span>
              <span className="text-[13px] text-muted">
                {[
                  e.night.items.length ? `${e.night.items.length} ${e.night.items.length === 1 ? 'thing' : 'things'} put down` : '',
                  e.night.answers.length ? `${e.night.answers.length} ${e.night.answers.length === 1 ? 'thought' : 'thoughts'}` : '',
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            </span>
            <span className="text-[13px] font-semibold text-brand">{night ? 'Hide' : 'Show'}</span>
          </button>
          {night && (
            <div className="flex flex-col gap-4 border-t border-slate-100 py-3.5">
              {e.night.items.length > 0 && (
                <ul className="flex flex-col gap-2 text-[15px]">
                  {e.night.items.map((i, k) => (
                    <li key={k} className="flex justify-between gap-3">
                      <span className="min-w-0 break-words">{i.text}</span>
                      <span className="flex-none text-[13px] text-muted">{TO[i.to]}</span>
                    </li>
                  ))}
                </ul>
              )}
              {e.night.answers.map((a, k) => (
                <div key={k} className="flex flex-col gap-2.5">
                  <span className="text-[15px] font-semibold">{a.q}</span>
                  {a.parts.map((p) => (
                    <span key={p.label} className="flex flex-col gap-0.5">
                      <span className="text-[13px] font-semibold text-muted">{p.label}</span>
                      <span className="whitespace-pre-wrap break-words text-[15px] leading-6">{p.text}</span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
      {rows.length > 0 && (
        <Card className="flex flex-col px-3.5 py-2">
          <div className="flex min-h-9 items-center justify-between">
            <Overline className="text-brand-dark">
              That day · {f.p.done.length} of {rows.length} done
            </Overline>
            <a href={href({ name: 'lists', view: 'calendar', date })} className="flex min-h-9 items-center text-[13px] font-semibold text-brand">
              Full day
            </a>
          </div>
          {rows.slice(0, 6).map((r) => (
            <div key={r.key} className="flex min-h-12 flex-col justify-center border-t border-slate-100 py-1.5">
              <span className={cx('text-sm', r.ok && 'text-slate-500 line-through')}>{r.title}</span>
              <span className={cx('text-xs', r.ok ? 'text-muted' : 'text-rose-700')}>{r.sub}</span>
            </div>
          ))}
        </Card>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        {[prev && ([prev, `‹ ${format(parseISO(prev.date), 'EEE, d MMM')}`] as const), next && ([next, `${format(parseISO(next.date), 'EEE, d MMM')} ›`] as const)].map((x, k) =>
          x ? (
            <a key={k} href={link(x[0])} className="grid min-h-12 place-items-center rounded-xl border border-line bg-white text-[15px] font-semibold">
              {x[1]}
            </a>
          ) : (
            <span key={k} />
          ),
        )}
      </div>
      {e &&
        (sure ? (
          <Card className="flex flex-col gap-3 p-4">
            <span className="text-[15px]">Delete everything written for this day? This can’t be undone.</span>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setSure(false)}>
                Keep it
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  await deleteEntry(date);
                  say('Entry deleted');
                  go({ name: 'journal', view: 'past' });
                }}
              >
                Delete
              </Button>
            </div>
          </Card>
        ) : (
          <button onClick={() => setSure(true)} className="min-h-11 text-sm font-semibold text-rose-700">
            Delete this entry
          </button>
        ))}
    </main>
  );
}

