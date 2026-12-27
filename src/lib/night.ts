import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { Item, NightAsk, Settings } from '../types';
import { isRepeating } from './logic';

/** "Clear your mind": the bedtime questions and closing phrases */

export interface NightQuestion {
  id: string;
  title: string;
  hint: string;
  parts: { label: string; ph: string }[];
  /** one small thing to do; can be added to tomorrow */
  action?: string;
}

const SMALL = 'One small thing I can do';

export const QUESTIONS: NightQuestion[] = [
  {
    id: 'regret',
    title: 'Anything you wish had gone differently?',
    hint: 'One thing is enough. If nothing comes, skip this.',
    parts: [
      { label: 'What happened', ph: 'A sentence or two' },
      { label: 'What would you say to a friend who did this?', ph: 'Say it the same way to yourself' },
    ],
    action: SMALL,
  },
  {
    id: 'easier',
    title: 'Who made today a little easier?',
    hint: 'A small thing counts.',
    parts: [
      { label: 'Who, and what did they do?', ph: 'A sentence or two' },
      { label: 'Did they know it helped?', ph: 'Optional' },
    ],
    action: SMALL,
  },
  {
    id: 'carrying',
    title: 'What are you carrying that is not yours to fix?',
    hint: 'Naming it is enough for tonight.',
    parts: [
      { label: 'What it is', ph: 'A sentence or two' },
      { label: 'Which part is yours, if any?', ph: 'It is fine if the answer is none' },
    ],
    action: SMALL,
  },
  {
    id: 'unsaid',
    title: 'Is there something you wanted to say and did not?',
    hint: 'You can write it here without sending it to anyone.',
    parts: [
      { label: 'What you wanted to say', ph: 'As plainly as you like' },
      { label: 'Does it still need saying?', ph: 'Optional' },
    ],
    action: SMALL,
  },
  {
    id: 'better',
    title: 'What went better than you expected?',
    hint: 'It does not have to be big.',
    parts: [
      { label: 'What it was', ph: 'A sentence or two' },
      { label: 'What helped it go well?', ph: 'Optional' },
    ],
  },
  {
    id: 'wait',
    title: 'What can wait until next week?',
    hint: 'Not everything on your mind is for tomorrow.',
    parts: [
      { label: 'What can wait', ph: 'One or two things' },
      { label: 'What happens if it waits?', ph: 'Often, nothing much' },
    ],
  },
  { id: 'free', title: 'No question tonight.', hint: 'Write anything, or nothing.', parts: [{ label: 'Anything at all', ph: 'Or just go to the next step' }] },
];

export const PHRASES = [
  'It is written down. You can stop holding it.',
  'Today is finished, even if the list is not.',
  'Tomorrow has a place for this.',
  'You did what you could with the day you had.',
  'One hard moment is not the whole day.',
  'Nothing here needs you before morning.',
];

const dayNo = (d: string) => differenceInCalendarDays(parseISO(d), new Date(2024, 0, 1));

export const phraseFor = (day: string) => PHRASES[((dayNo(day) % PHRASES.length) + PHRASES.length) % PHRASES.length];

export function allQuestions(s: Pick<Settings, 'nightCustom'>): NightQuestion[] {
  const own = (s.nightCustom ?? []).map((q) => ({
    id: q.id,
    title: q.text,
    hint: 'Your own question.',
    parts: [{ label: 'Your answer', ph: 'As much or as little as you like' }],
    action: SMALL,
  }));
  return [...QUESTIONS, ...own];
}

/** The regret question comes at most this often in any 7 nights */
const REGRET_MAX = 2;

/**
 * Tonight's question: the one not asked for longest. Skipped questions come
 * back more slowly, and the regret question at most twice in 7 nights.
 */
export function pickQuestion(s: Pick<Settings, 'nightCustom' | 'nightOff' | 'nightLog'>, day: string, not: string[] = []): NightQuestion {
  const log = (s.nightLog ?? []).filter((l) => l.date < day);
  const all = allQuestions(s);
  const on = all.filter((q) => !s.nightOff?.includes(q.id));
  if (!on.length) return QUESTIONS.at(-1)!;
  const regrets = log.filter((l) => l.id === 'regret' && dayNo(day) - dayNo(l.date) < 7).length;
  const last = [...log].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.id;
  const fresh = on.filter((q) => !(q.id === 'regret' && regrets >= REGRET_MAX) && !not.includes(q.id));
  const pool = fresh.filter((q) => q.id !== last);
  const pick = pool.length ? pool : fresh.length ? fresh : on;
  const score = (q: NightQuestion) => {
    const mine = log.filter((l) => l.id === q.id).sort((a, b) => a.date.localeCompare(b.date));
    if (!mine.length) return 40;
    const since = Math.min(40, dayNo(day) - dayNo(mine.at(-1)!.date));
    return since / (1 + mine.slice(-3).filter((l) => l.skipped).length);
  };
  return [...pick].sort((a, b) => score(b) - score(a))[0];
}

export const addAsk = (log: NightAsk[] | undefined, ask: NightAsk): NightAsk[] => [...(log ?? []).filter((l) => l.date !== ask.date), ask].slice(-30);

/** What is still open from today, offered in step 1 */
export const unfinishedOn = (items: Item[], day: string) =>
  items
    .filter((i) => i.status === 'open' && !isRepeating(i) && ((i.due && i.due <= day) || (i.plannedFor && i.plannedFor <= day)))
    .filter((i) => !(i.due && i.due > day))
    .sort((a, b) => Number(b.plannedFor === day) - Number(a.plannedFor === day) || Number(!!b.starred) - Number(!!a.starred) || (b.due ?? '').localeCompare(a.due ?? ''));
