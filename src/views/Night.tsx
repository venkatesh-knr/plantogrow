import { Check, Moon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cx } from '../components/ui';
import { useJournal } from '../journal-store';
import { useAutosave } from '../lib/autosave';
import { db } from '../lib/db';
import { nightDay, time12, uid } from '../lib/logic';
import { allQuestions, phraseFor, pickQuestion, unfinishedOn } from '../lib/night';
import { go } from '../lib/router';
import { useStore } from '../store';
import type { NightChoice } from '../types';

interface Line {
  key: string;
  text: string;
  to: NightChoice;
  itemId?: string;
}
interface Draft {
  day: string;
  step: 0 | 1;
  lines: Line[];
  extra: string;
  qid: string;
  parts: string[];
  action: string;
  addTomorrow: boolean;
}

const KEY = 'night-draft';
const CHOICES: [NightChoice, string][] = [
  ['tomorrow', 'Tomorrow'],
  ['later', 'Later'],
  ['letgo', 'Let it go'],
];
const SHOW = 5;

/** Bedtime routine: always dark, no points, no streaks */
export function Night() {
  const [start, setStart] = useState<Draft | null>(null);
  useEffect(() => {
    void db.kv.get(KEY).then((r) => {
      const { items, settings } = useStore.getState();
      const day = nightDay();
      const old = r?.value as Draft | undefined;
      // continue where it was left, unless that was another night
      if (old?.day === day) {
        const open = new Set(items.filter((i) => i.status === 'open').map((i) => i.id));
        return setStart({ ...old, lines: old.lines.filter((l) => !l.itemId || open.has(l.itemId)) });
      }
      setStart({
        day,
        step: 0,
        lines: unfinishedOn(items, day)
          .slice(0, SHOW)
          .map((i) => ({ key: i.id, itemId: i.id, text: i.title, to: 'tomorrow' })),
        extra: '',
        qid: pickQuestion(settings, day).id,
        parts: [],
        action: '',
        addTomorrow: true,
      });
    });
  }, []);
  return <div className="fixed inset-0 z-30 overflow-y-auto bg-[#0D1412] text-[#E7EFEC] [color-scheme:dark]">{start && <Steps start={start} />}</div>;
}

function Steps({ start }: { start: Draft }) {
  const settings = useStore((s) => s.settings);
  const finishNight = useJournal((s) => s.finishNight);
  const [d, setD] = useState(start);
  const [done, setDone] = useState<{ tomorrow: number; later: number; letgo: number } | null>(null);
  const seen = useRef([start.qid]);
  const busy = useRef(false);
  const q = useMemo(() => allQuestions(settings).find((x) => x.id === d.qid) ?? allQuestions(settings).at(-1)!, [settings, d.qid]);
  useAutosave(d, (v) => {
    if (!busy.current) void db.kv.put({ key: KEY, value: v });
  });

  const withExtra = (): Line[] => (d.extra.trim() ? [...d.lines, { key: uid(), text: d.extra.trim(), to: 'tomorrow' }] : d.lines);
  const addExtra = () => d.extra.trim() && setD({ ...d, lines: withExtra(), extra: '' });
  const other = () => {
    let next = pickQuestion(settings, d.day, seen.current);
    if (seen.current.includes(next.id)) {
      seen.current = [d.qid];
      next = pickQuestion(settings, d.day, seen.current);
    }
    seen.current.push(next.id);
    setD({ ...d, qid: next.id, parts: [], action: '' });
  };
  const finish = async (skip: boolean) => {
    if (busy.current) return;
    busy.current = true;
    const r = await finishNight({
      day: d.day,
      items: d.lines.map(({ text, to, itemId }) => ({ text, to, itemId })),
      questionId: q.id,
      question: q.title,
      parts: skip ? [] : q.parts.map((p, i) => ({ label: p.label, text: (d.parts[i] ?? '').trim() })),
      action: skip ? undefined : d.action,
      actionTomorrow: d.addTomorrow,
    });
    await db.kv.delete(KEY);
    setDone(r);
    document.querySelector('.fixed.overflow-y-auto')?.scrollTo(0, 0);
  };

  const step = done ? 2 : d.step;
  const btn = 'grid min-h-13 flex-1 place-items-center rounded-2xl text-[15px] font-bold';
  const main = cx(btn, 'bg-[#1A8468] text-white');
  const side = cx(btn, 'border border-[#2C3A35]');
  const area = 'w-full resize-none bg-transparent text-base leading-6 outline-none placeholder:text-[#9DB0A9] field-sizing-content';
  const written = d.parts.some((p) => p?.trim()) || !!d.action.trim();

  return (
    <main className="mx-auto flex min-h-full max-w-lg flex-col gap-3.5 px-5 pb-6 pt-5">
      <div className="flex min-h-11 items-center justify-between">
        <span className="flex items-center gap-2 text-[13px] font-semibold text-[#7FD3B8]">
          <Moon size={16} aria-hidden="true" /> Clear your mind
        </span>
        <button onClick={() => go({ name: 'today' })} className="min-h-11 px-1 text-[13px] font-semibold text-[#9DB0A9]">
          Close
        </button>
      </div>
      <div className="flex gap-1.5" role="img" aria-label={`Step ${step + 1} of 3`}>
        {[0, 1, 2].map((k) => (
          <span key={k} className={cx('h-1 flex-1 rounded-full', k <= step ? 'bg-[#7FD3B8]' : 'bg-[#2C3A35]')} />
        ))}
      </div>

      {step === 0 && (
        <>
          <h1 className="pt-1.5 font-display text-[26px] font-semibold leading-8">What is still on your mind?</h1>
          <p className="text-[15px] leading-6 text-[#9DB0A9]">Write it here so you do not have to keep hold of it. Then choose where it goes.</p>
          {d.lines.map((l) => (
            <section key={l.key} className="flex flex-col gap-2.5 rounded-2xl bg-[#17211E] p-3.5">
              <span className="flex flex-col">
                <span className="break-words text-[15px]">{l.text}</span>
                {l.itemId && <span className="text-xs text-[#9DB0A9]">Not finished yet</span>}
              </span>
              <div role="group" aria-label={`Where should ${l.text} go?`} className="grid grid-cols-3 gap-1.5">
                {CHOICES.map(([to, label]) => (
                  <button
                    key={to}
                    aria-pressed={l.to === to}
                    onClick={() => setD({ ...d, lines: d.lines.map((x) => (x.key === l.key ? { ...x, to } : x)) })}
                    className={cx('min-h-11 rounded-xl border text-[13px] font-semibold', l.to === to ? 'border-[#1A8468] bg-[#1A8468] text-white' : 'border-[#2C3A35]')}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {!l.itemId && (
                <button onClick={() => setD({ ...d, lines: d.lines.filter((x) => x.key !== l.key) })} className="min-h-9 self-start text-[13px] font-semibold text-[#9DB0A9]">
                  Remove
                </button>
              )}
            </section>
          ))}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addExtra();
            }}
          >
            <input
              aria-label="Something else on your mind"
              placeholder={d.lines.length ? 'Something else' : 'Type anything'}
              value={d.extra}
              onChange={(e) => setD({ ...d, extra: e.target.value })}
              className="h-13 min-w-0 flex-1 rounded-xl border border-[#2C3A35] bg-[#17211E] px-3.5 text-[15px] outline-none placeholder:text-[#9DB0A9] focus:border-[#7FD3B8]"
            />
            <button type="submit" disabled={!d.extra.trim()} className="h-13 rounded-xl border border-[#2C3A35] px-4 text-[15px] font-semibold disabled:opacity-40">
              Add
            </button>
          </form>
          <div className="mt-auto flex pt-2">
            <button className={main} onClick={() => setD({ ...d, lines: withExtra(), extra: '', step: 1 })}>
              Next
            </button>
          </div>
        </>
      )}

      {step === 1 && (
        <>
          <h1 className="text-balance pt-1.5 font-display text-[26px] font-semibold leading-8">{q.title}</h1>
          <p className="text-[15px] leading-6 text-[#9DB0A9]">{q.hint}</p>
          <button onClick={other} className="min-h-11 self-start text-sm font-semibold text-[#7FD3B8]">
            Ask me something else
          </button>
          {q.parts.map((p, i) => (
            <label key={`${q.id}-${i}`} className="flex flex-col gap-2 rounded-2xl bg-[#17211E] p-3.5">
              <span className="text-sm font-semibold text-[#7FD3B8]">{p.label}</span>
              <textarea
                rows={3}
                placeholder={p.ph}
                value={d.parts[i] ?? ''}
                onChange={(e) => setD({ ...d, parts: q.parts.map((_, k) => (k === i ? e.target.value : (d.parts[k] ?? ''))) })}
                className={cx(area, 'min-h-18')}
              />
            </label>
          ))}
          {q.action && (
            <label className="flex flex-col gap-2 rounded-2xl bg-[#17211E] p-3.5">
              <span className="text-sm font-semibold text-[#7FD3B8]">{q.action}</span>
              <textarea rows={2} placeholder="Optional" value={d.action} onChange={(e) => setD({ ...d, action: e.target.value })} className={cx(area, 'min-h-12')} />
            </label>
          )}
          {q.action && d.action.trim() && (
            <button role="checkbox" aria-checked={d.addTomorrow} onClick={() => setD({ ...d, addTomorrow: !d.addTomorrow })} className="flex min-h-11 items-center gap-2.5 text-left text-sm">
              <span className={cx('grid h-6 w-6 place-items-center rounded-lg border-2', d.addTomorrow ? 'border-[#1A8468] bg-[#1A8468] text-white' : 'border-[#5E716A]')}>
                {d.addTomorrow && <Check size={15} strokeWidth={3} />}
              </span>
              Add it to tomorrow
            </button>
          )}
          <div className="mt-auto flex gap-2.5 pt-2">
            {written ? (
              <button className={side} onClick={() => setD({ ...d, step: 0 })}>
                Back
              </button>
            ) : (
              <button className={side} onClick={() => void finish(true)}>
                Skip
              </button>
            )}
            <button className={main} onClick={() => void finish(false)}>
              Next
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
            </div>
          </div>
          <div className="flex">
            <button className={main} onClick={() => go({ name: 'today' })}>
              Good night
            </button>
          </div>
        </>
      )}
    </main>
  );
}
