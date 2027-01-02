import { Check, Moon, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MoodPicker } from '../components/Mood';
import { cx } from '../components/ui';
import { hasDay, useJournal } from '../journal-store';
import { useAutosave } from '../lib/autosave';
import { db } from '../lib/db';
import { nightDay, time12, uid } from '../lib/logic';
import { OLD_TOPICS, allTopics, phraseFor, unfinishedOn, type NightTopic } from '../lib/night';
import { go } from '../lib/router';
import { useStore } from '../store';
import type { NightChoice } from '../types';

interface Line {
  key: string;
  text: string;
  to: NightChoice;
  itemId?: string;
}
interface Answer {
  text: string;
  follow: string;
  /** a small step for tomorrow; undefined until asked for */
  step?: string;
}
interface Draft {
  v: 2;
  day: string;
  lines: Line[];
  extra: string;
  open: string | null;
  answers: Record<string, Answer>;
}

const KEY = 'night-draft';
const CHOICES: [NightChoice, string][] = [
  ['tomorrow', 'Tomorrow'],
  ['later', 'Later'],
  ['letgo', 'Let it go'],
];
const SHOW = 5;
const BLANK: Answer = { text: '', follow: '' };
const filled = (a?: Answer) => !!a && !!(a.text.trim() || a.follow.trim() || a.step?.trim());

/** Tonight: how the day was, what is still open, a prompt if wanted. Always dark, one button, no points, no streaks. */
export function Night() {
  const [start, setStart] = useState<Draft | null>(null);
  useEffect(() => {
    void db.kv.get(KEY).then((r) => {
      const day = nightDay();
      const items = useStore.getState().items;
      const old = r?.value as Draft | undefined;
      // continue where it was left, unless that was another night
      if (old?.v === 2 && old.day === day) {
        const open = new Set(items.filter((i) => i.status === 'open').map((i) => i.id));
        return setStart({ ...old, lines: old.lines.filter((l) => !l.itemId || open.has(l.itemId)) });
      }
      setStart({
        v: 2,
        day,
        lines: unfinishedOn(items, day)
          .slice(0, SHOW)
          .map((i) => ({ key: i.id, itemId: i.id, text: i.title, to: 'tomorrow' })),
        extra: '',
        open: null,
        answers: {},
      });
    });
  }, []);
  return <div className="fixed inset-0 z-30 overflow-y-auto bg-[#0D1412] text-[#E7EFEC] [color-scheme:dark]">{start && <Page start={start} />}</div>;
}

const AREA = 'field-sizing-content w-full resize-none bg-transparent text-base leading-6 outline-none placeholder:text-[#9DB0A9]';

function Page({ start }: { start: Draft }) {
  const settings = useStore((s) => s.settings);
  const { finishNight, saveEntry, entries } = useJournal();
  const entry = entries.find((e) => e.date === start.day);
  // the day itself is the journal entry: saved as it is typed, also when the page is left without "Good night"
  const [day, setDay] = useState({ mood: entry?.mood, text: entry?.text ?? '', grateful: entry?.grateful ?? '', learned: entry?.learned ?? '' });
  useAutosave(day, (v) => void saveEntry(start.day, { mood: v.mood, text: v.text, grateful: v.grateful.trim(), learned: v.learned.trim() }));
  const [d, setD] = useState(start);
  const [done, setDone] = useState<{ tomorrow: number; later: number; letgo: number } | null>(null);
  const busy = useRef(false);
  const top = useRef<HTMLElement>(null);
  useAutosave(d, (v) => {
    if (!busy.current) void db.kv.put({ key: KEY, value: v });
  });

  const all = [...allTopics(settings), ...OLD_TOPICS.filter((t) => filled(d.answers[t.id]))];
  const written = (t: NightTopic) => (t.field ? !!day[t.field].trim() : filled(d.answers[t.id]));
  const before = entry?.night ? entry.night.items.length + entry.night.answers.length : 0;
  // a topic switched off later still shows if it was already written in tonight
  const topics = all.filter((t) => !settings.nightOff?.includes(t.id) || written(t));
  const open = topics.find((t) => t.id === d.open);
  const withExtra = (c: Draft): Line[] => (c.extra.trim() ? [...c.lines, { key: uid(), text: c.extra.trim(), to: 'tomorrow' }] : c.lines);
  const addExtra = () => d.extra.trim() && setD((c) => ({ ...c, lines: withExtra(c), extra: '' }));
  const answer = (id: string, patch: Partial<Answer>) => setD((c) => ({ ...c, answers: { ...c.answers, [id]: { ...(c.answers[id] ?? BLANK), ...patch } } }));

  const finish = async () => {
    if (busy.current) return;
    busy.current = true;
    const r = await finishNight({
      day: d.day,
      items: withExtra(d).map(({ text, to, itemId }) => ({ text, to, itemId })),
      answers: all
        .filter((t) => !t.field && filled(d.answers[t.id]))
        .map((t) => {
          const a = d.answers[t.id];
          return { id: t.id, q: t.topic, parts: [{ label: t.ask, text: a.text.trim() }, ...(t.follow ? [{ label: t.follow, text: a.follow.trim() }] : [])], step: a.step?.trim() };
        }),
    });
    await db.kv.delete(KEY);
    setDone(r);
    top.current?.scrollIntoView();
  };

  const main = 'grid min-h-13 flex-1 place-items-center rounded-2xl bg-[#1A8468] text-[15px] font-bold text-white';

  return (
    <main ref={top} className="mx-auto flex min-h-full max-w-lg flex-col gap-3.5 px-5 pb-6 pt-5">
      <div className="flex min-h-11 items-center justify-between">
        <span className="flex items-center gap-2 text-[13px] font-semibold text-[#7FD3B8]">
          <Moon size={16} aria-hidden="true" /> Tonight
        </span>
        <button onClick={() => go({ name: 'today' })} className="min-h-11 px-1 text-[13px] font-semibold text-[#9DB0A9]">
          Close
        </button>
      </div>

      {!done && (
        <>
          <h1 className="font-display text-2xl font-semibold leading-tight">How was today?</h1>
          <section className="flex flex-col rounded-2xl bg-[#17211E] px-3.5 pb-3 pt-2.5">
            <MoodPicker night value={day.mood} onChange={(mood) => setDay({ ...day, mood })} />
            <textarea
              aria-label="A few lines about today"
              rows={2}
              placeholder="A few lines about today"
              value={day.text}
              onChange={(e) => setDay({ ...day, text: e.target.value })}
              className={cx(AREA, 'mt-2.5 min-h-15 border-t border-[#2C3A35] pt-3')}
            />
          </section>
          <div className="flex flex-col gap-0.5 pt-2.5">
            <h2 className="font-display text-xl font-semibold">What is still on your mind?</h2>
            <p className="text-sm text-[#9DB0A9]">{before ? `${before} ${before === 1 ? 'thing' : 'things'} put down earlier tonight. Anything else?` : 'Say where it goes, then let it rest.'}</p>
          </div>
          <section className="flex flex-col rounded-2xl bg-[#17211E] px-3.5">
            {d.lines.map((l) => (
              <div key={l.key} className="flex min-h-14 items-center gap-3 border-b border-[#2C3A35] py-2">
                <span className="min-w-0 flex-1 break-words text-[15px]">{l.text}</span>
                <select
                  aria-label={`Where should “${l.text}” go?`}
                  value={l.to}
                  onChange={(e) => {
                    const v = e.target.value;
                    setD((c) => ({ ...c, lines: v === 'remove' ? c.lines.filter((x) => x.key !== l.key) : c.lines.map((x) => (x.key === l.key ? { ...x, to: v as NightChoice } : x)) }));
                  }}
                  className="h-10 flex-none rounded-full border border-[#2C3A35] bg-[#17211E] px-3 text-[13px] font-semibold text-[#7FD3B8]"
                >
                  {CHOICES.map(([to, label]) => (
                    <option key={to} value={to}>
                      {label}
                    </option>
                  ))}
                  {!l.itemId && <option value="remove">Remove</option>}
                </select>
              </div>
            ))}
            <form
              className="flex min-h-13 items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                addExtra();
              }}
            >
              <Plus size={18} className="flex-none text-[#9DB0A9]" aria-hidden="true" />
              <input
                aria-label="Something else on your mind"
                placeholder={d.lines.length ? 'Something else' : 'Type anything'}
                enterKeyHint="done"
                value={d.extra}
                onChange={(e) => setD({ ...d, extra: e.target.value })}
                className="h-12 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#9DB0A9]"
              />
              {d.extra.trim() && (
                <button type="submit" className="min-h-11 flex-none px-1 text-sm font-semibold text-[#7FD3B8]">
                  Add
                </button>
              )}
            </form>
          </section>

          {topics.length > 0 && (
            <>
              <div className="flex flex-col gap-0.5 pt-2.5">
                <h2 className="font-display text-xl font-semibold">Want a prompt?</h2>
                <p className="text-sm text-[#9DB0A9]">Only if one fits tonight.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {topics.map((t) => {
                  const on = open?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      aria-expanded={on}
                      onClick={() => setD({ ...d, open: on ? null : t.id })}
                      className={cx('flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-left text-sm font-semibold', on ? 'border-[#1A8468] bg-[#1A8468] text-white' : 'border-[#2C3A35]')}
                    >
                      {written(t) && !on && <Check size={15} strokeWidth={3} className="flex-none text-[#7FD3B8]" aria-label="Written" />}
                      {t.topic}
                    </button>
                  );
                })}
              </div>
              {open && (
                <Topic
                  key={open.id}
                  t={open}
                  a={open.field ? { text: day[open.field], follow: '' } : (d.answers[open.id] ?? BLANK)}
                  onChange={(p) => (open.field ? p.text !== undefined && setDay({ ...day, [open.field]: p.text }) : answer(open.id, p))}
                />
              )}
            </>
          )}
          <div className="mt-auto flex pt-3">
            <button className={main} onClick={() => void finish()}>
              Good night
            </button>
          </div>
        </>
      )}

      {done && (
        <>
          <div className="my-auto flex flex-col gap-7">
            <div className="flex flex-col gap-3.5">
              <Moon size={44} strokeWidth={1.6} className="text-[#7FD3B8]" aria-hidden="true" />
              <h1 className="text-balance font-display text-[32px] font-semibold leading-10">{phraseFor(d.day)}</h1>
            </div>
            <div>
              {(
                [
                  [done.tomorrow, `waiting for you tomorrow${settings.notifications ? `, when Plan my day reminds you at ${time12(settings.planTime)}` : ''}`],
                  [done.later, 'parked for later'],
                  [done.letgo, 'let go'],
                ] as [number, string][]
              )
                .filter(([n]) => n > 0)
                .map(([n, t]) => (
                  <div key={t} className="flex items-baseline gap-3 border-t border-[#2C3A35] py-3">
                    <b className="min-w-5 font-display text-[22px] font-semibold text-[#7FD3B8]">{n}</b>
                    <span className="text-[15px]">{t}</span>
                  </div>
                ))}
              {hasDay({ ...day, date: d.day, createdAt: '', updatedAt: '' }) && (
                <div className="flex items-center gap-3 border-t border-[#2C3A35] py-3">
                  <Check size={20} strokeWidth={2.6} className="min-w-5 flex-none text-[#7FD3B8]" aria-hidden="true" />
                  <span className="text-[15px]">today is in your journal</span>
                </div>
              )}
            </div>
          </div>
          <div className="flex">
            <button className={main} onClick={() => go({ name: 'today' })}>
              Close
            </button>
          </div>
        </>
      )}
    </main>
  );
}

function Topic({ t, a, onChange }: { t: NightTopic; a: Answer; onChange: (p: Partial<Answer>) => void }) {
  const label = 'text-sm font-semibold text-[#7FD3B8]';
  const more = !!(a.text.trim() || a.follow.trim());
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-[#17211E] p-3.5">
      <label className="flex flex-col gap-1.5">
        <span className={label}>{t.ask}</span>
        <textarea autoFocus rows={2} placeholder={t.ph} value={a.text} onChange={(e) => onChange({ text: e.target.value })} className={cx(AREA, 'min-h-12')} />
      </label>
      {t.follow && more && (
        <label className="flex flex-col gap-1.5 border-t border-[#2C3A35] pt-3">
          <span className={label}>{t.follow}</span>
          <textarea rows={1} placeholder={t.followPh} value={a.follow} onChange={(e) => onChange({ follow: e.target.value })} className={cx(AREA, 'min-h-6')} />
        </label>
      )}
      {t.step &&
        more &&
        (a.step === undefined ? (
          <button onClick={() => onChange({ step: '' })} className="flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-[#9DB0A9]">
            <Plus size={16} aria-hidden="true" /> Add a small step for tomorrow
          </button>
        ) : (
          <label className="flex flex-col gap-1.5 border-t border-[#2C3A35] pt-3">
            <span className={label}>A small step for tomorrow</span>
            <input autoFocus placeholder="It will be in tomorrow’s list" value={a.step} onChange={(e) => onChange({ step: e.target.value })} className="h-8 bg-transparent text-base outline-none placeholder:text-[#9DB0A9]" />
          </label>
        ))}
    </section>
  );
}
