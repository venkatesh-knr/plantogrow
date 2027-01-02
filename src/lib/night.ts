import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { Item, Settings } from '../types';
import { isRepeating } from './logic';
import { wonDay } from './progress';

/** Tonight: the prompts and closing phrases. The person picks a prompt; the app never brings up a hard one by itself. */

export interface NightTopic {
  id: string;
  /** on the button */
  topic: string;
  ask: string;
  ph: string;
  /** saved in the day's journal entry itself, not with what was put down */
  field?: 'grateful' | 'learned';
  /** appears once something is written in the first box */
  follow?: string;
  followPh?: string;
  /** offers a small step for tomorrow */
  step?: boolean;
}

export const TOPICS: NightTopic[] = [
  { id: 'grateful', topic: 'Grateful for', ask: 'Who or what made today a little easier?', ph: 'One thing is enough', field: 'grateful' },
  { id: 'learned', topic: 'I learned', ask: 'What did you learn today?', ph: 'It can be small', field: 'learned' },
  { id: 'better', topic: 'Went well', ask: 'What went better than you expected?', ph: 'It does not have to be big', follow: 'What helped it go well?', followPh: 'Optional' },
  { id: 'regret', topic: 'I regret', ask: 'What do you wish had gone differently?', ph: 'A sentence or two is enough', follow: 'What would you say to a friend who did this?', followPh: 'Say it the same way to yourself', step: true },
  { id: 'unsaid', topic: 'Left unsaid', ask: 'What did you want to say?', ph: 'As plainly as you like. Nobody is sent this.', follow: 'Does it still need saying?', followPh: 'It is fine if not', step: true },
  { id: 'carrying', topic: 'Not mine to fix', ask: 'What are you carrying that is not yours to fix?', ph: 'Naming it is enough for tonight', follow: 'Which part is yours, if any?', followPh: 'It is fine if the answer is none', step: true },
  { id: 'wait', topic: 'Can wait', ask: 'What can wait until next week?', ph: 'One or two things', follow: 'What happens if it waits?', followPh: 'Often, nothing much' },
];

/** No longer offered; a draft already started with one still shows it */
export const OLD_TOPICS: NightTopic[] = [
  { id: 'easier', topic: 'Someone who helped', ask: 'Who made today a little easier?', ph: 'Who, and what they did', follow: 'Did they know it helped?', followPh: 'Optional', step: true },
  { id: 'free', topic: 'Just write', ask: 'Anything at all', ph: 'Write until there is nothing left to say' },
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

export const allTopics = (s: Pick<Settings, 'nightCustom'>): NightTopic[] => [
  ...TOPICS,
  ...(s.nightCustom ?? []).map((q) => ({ id: q.id, topic: q.text, ask: q.text, ph: 'As much or as little as you like', step: true })),
];

/** What is still open from today, offered at the top */
export const unfinishedOn = (items: Item[], day: string) =>
  items
    .filter((i) => i.status === 'open' && !isRepeating(i) && ((i.due && i.due <= day) || (i.plannedFor && i.plannedFor <= day)))
    .filter((i) => !(i.due && i.due > day) && !wonDay(i, day))
    .sort((a, b) => Number(b.plannedFor === day) - Number(a.plannedFor === day) || Number(!!b.starred) - Number(!!a.starred) || (b.due ?? '').localeCompare(a.due ?? ''));
