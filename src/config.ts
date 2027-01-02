import type { AlertMode, AreaId, Cadence, Horizon, ListKind, MissReason, Routine, Settings } from './types';

export interface ExtraField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'choice';
  options?: string[];
  placeholder?: string;
}

export interface ListDef {
  id: string;
  area: AreaId | 'inbox';
  name: string;
  hint: string;
  kind: ListKind;
  defaultCadence?: Cadence;
  defaultHorizon?: Horizon;
}

export interface AreaDef {
  id: AreaId;
  name: string;
  color: string;
}

export const AREAS: AreaDef[] = [
  { id: 'do', name: 'To do', color: 'indigo' },
  { id: 'work', name: 'Work', color: 'sky' },
  { id: 'buy', name: 'Buy', color: 'emerald' },
  { id: 'study', name: 'Study', color: 'amber' },
  { id: 'read', name: 'Read', color: 'orange' },
  { id: 'plan', name: 'Plan', color: 'violet' },
  { id: 'travel', name: 'Travel', color: 'cyan' },
  { id: 'talk', name: 'Talk to', color: 'rose' },
  { id: 'watch', name: 'Watch', color: 'fuchsia' },
];

export const INBOX: ListDef = { id: 'inbox', area: 'inbox', name: 'Inbox', hint: 'Captured, not sorted yet', kind: 'inbox' };

/** The 21 lists from the business case */
export const LISTS: ListDef[] = [
  { id: 'do-today', area: 'do', name: 'Today', hint: 'Things to finish today', kind: 'today', defaultHorizon: 'today' },
  { id: 'do-long', area: 'do', name: 'Long term', hint: 'Bigger things to get done some day', kind: 'backlog', defaultHorizon: 'long' },
  { id: 'do-habit', area: 'do', name: 'Regularly / habits', hint: 'Things to do regularly until they become habits', kind: 'habit', defaultCadence: 'daily' },

  { id: 'work-today', area: 'work', name: 'Today', hint: 'Work items for today', kind: 'today', defaultHorizon: 'today' },
  { id: 'work-long', area: 'work', name: 'Long term', hint: 'Work goals and projects', kind: 'backlog', defaultHorizon: 'long' },

  { id: 'buy-today', area: 'buy', name: 'Today (regular items)', hint: 'Groceries and regular items', kind: 'today', defaultHorizon: 'today' },
  { id: 'buy-later', area: 'buy', name: 'Later: research, review, buy', hint: 'Bigger purchases to think through', kind: 'pipeline', defaultHorizon: 'month' },

  { id: 'study-short', area: 'study', name: 'Short term', hint: 'Topics to study soon', kind: 'backlog', defaultHorizon: 'week' },
  { id: 'study-long', area: 'study', name: 'Long term', hint: 'Courses and skills for the long run', kind: 'backlog', defaultHorizon: 'long' },

  { id: 'read-now', area: 'read', name: 'Read now', hint: 'Books to read right away', kind: 'backlog', defaultHorizon: 'week' },
  { id: 'read-next', area: 'read', name: 'Up next', hint: 'Books planned for later', kind: 'backlog', defaultHorizon: 'long' },

  { id: 'plan-short', area: 'plan', name: 'Short-term execution', hint: 'Plans to carry out soon', kind: 'backlog', defaultHorizon: 'month' },
  { id: 'plan-long', area: 'plan', name: 'Long-term execution', hint: 'Big plans for months and years', kind: 'backlog', defaultHorizon: 'long' },

  { id: 'travel-short', area: 'travel', name: 'Short term', hint: 'Trips coming up soon', kind: 'backlog', defaultHorizon: 'month' },
  { id: 'travel-long', area: 'travel', name: 'Long term', hint: 'Dream trips', kind: 'backlog', defaultHorizon: 'long' },

  { id: 'talk-today', area: 'talk', name: 'Today', hint: 'People to talk to today', kind: 'today', defaultHorizon: 'today' },
  { id: 'talk-regular', area: 'talk', name: 'Once in a while', hint: 'Keep in touch weekly, monthly or yearly', kind: 'recurring', defaultCadence: 'monthly' },

  { id: 'watch-week', area: 'watch', name: 'This week', hint: 'Series or movies for this week', kind: 'backlog', defaultHorizon: 'week' },
  { id: 'watch-later', area: 'watch', name: 'This month / year', hint: 'Series or movies for later', kind: 'backlog', defaultHorizon: 'month' },
  { id: 'watch-finance', area: 'watch', name: 'Personal finance videos', hint: 'Learn about money', kind: 'backlog', defaultHorizon: 'undecided' },
  { id: 'watch-growth', area: 'watch', name: 'Personal development videos', hint: 'Grow yourself', kind: 'backlog', defaultHorizon: 'undecided' },
];

export const ALL_LISTS = [INBOX, ...LISTS];

export const PIPELINE_STAGES = ['Research', 'Review', 'Ready to buy', 'Bought'];

export const HORIZONS: { id: Horizon; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'tomorrow', label: 'Tomorrow' },
  { id: 'week', label: 'This week' },
  { id: 'month', label: 'This month' },
  { id: 'long', label: 'Long term' },
  { id: 'undecided', label: 'Not decided' },
];

export const CADENCE_LABEL: Record<Cadence, string> = {
  daily: 'Every day',
  weekdays: 'Weekdays',
  weekends: 'Weekends',
  weekly: 'Once a week',
  monthly: 'Once a month',
  quarterly: 'Every 3 months',
  yearly: 'Once a year',
};

export const HABIT_CADENCES: Cadence[] = ['daily', 'weekdays', 'weekends', 'weekly'];
export const RECURRING_CADENCES: Cadence[] = ['weekly', 'monthly', 'quarterly', 'yearly'];

export const ROUTINES: { id: Routine; label: string }[] = [
  { id: 'morning', label: 'Morning' },
  { id: 'day', label: 'Day' },
  { id: 'evening', label: 'Evening' },
  { id: 'night', label: 'Night' },
];

export const MISS_REASONS: { id: MissReason; label: string; tip: string }[] = [
  { id: 'too-big', label: 'Too big', tip: 'Break it down. Write a first step you can do in 5 minutes.' },
  { id: 'no-plan', label: 'No time planned', tip: 'Give it a time of day when you plan tomorrow.' },
  { id: 'forgot', label: 'Forgot', tip: 'Set a reminder, and make it tomorrow’s first item.' },
  { id: 'no-focus', label: 'Lost focus', tip: 'Try one 25-minute focus session on it.' },
  { id: 'not-needed', label: 'Not needed now', tip: 'Letting go is progress too.' },
];

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  onboarded: false,
  planTime: '08:00',
  reviewTime: '21:00',
  focusLimit: 3,
  areas: ['do', 'work', 'buy', 'read', 'talk'],
  notifications: false,
  routineHours: { morning: [5, 9], day: [9, 17], evening: [17, 21], night: [21, 24] },
  staleDays: 14,
};

/** Number of the newest "What is new" (components/WhatIsNew.tsx). Raise it when a release has something to show. */
export const NEWS = 1;

export const POINTS = { done: 10, habit: 5, plan: 10, review: 15, focus: 5, progress: 5 };

export const listById = (id: string): ListDef => ALL_LISTS.find((l) => l.id === id) ?? INBOX;
export const areaById = (id: AreaId) => AREAS.find((a) => a.id === id)!;
export const listsOfArea = (area: AreaId) => LISTS.filter((l) => l.area === area);

export const listLabel = (id: string) => {
  const l = listById(id);
  if (l.area === 'inbox') return 'Inbox';
  return `${areaById(l.area).name} · ${l.name}`;
};

/** Static class maps so Tailwind can see the class names */
export const AREA_STYLES: Record<string, { chip: string; dot: string; soft: string }> = {
  indigo: { chip: 'bg-indigo-100 text-indigo-800', dot: 'bg-indigo-500', soft: 'bg-indigo-50' },
  sky: { chip: 'bg-sky-100 text-sky-800', dot: 'bg-sky-600', soft: 'bg-sky-50' },
  emerald: { chip: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-600', soft: 'bg-emerald-50' },
  amber: { chip: 'bg-amber-100 text-amber-900', dot: 'bg-amber-600', soft: 'bg-amber-50' },
  orange: { chip: 'bg-orange-100 text-orange-800', dot: 'bg-orange-600', soft: 'bg-orange-50' },
  violet: { chip: 'bg-violet-100 text-violet-800', dot: 'bg-violet-600', soft: 'bg-violet-50' },
  cyan: { chip: 'bg-cyan-100 text-cyan-800', dot: 'bg-cyan-600', soft: 'bg-cyan-50' },
  rose: { chip: 'bg-rose-100 text-rose-800', dot: 'bg-rose-600', soft: 'bg-rose-50' },
  fuchsia: { chip: 'bg-fuchsia-100 text-fuchsia-800', dot: 'bg-fuchsia-600', soft: 'bg-fuchsia-50' },
  slate: { chip: 'bg-slate-200 text-slate-800', dot: 'bg-slate-500', soft: 'bg-slate-50' },
};

export const listStyle = (listId: string) => {
  const l = listById(listId);
  if (l.area === 'inbox') return AREA_STYLES.slate;
  return AREA_STYLES[areaById(l.area).color];
};

/** List-specific fields shown in the item editor (stored in item.extra) */
export const AREA_FIELDS: Partial<Record<AreaId, ExtraField[]>> = {
  read: [
    { key: 'author', label: 'Author', type: 'text' },
    { key: 'pages', label: 'Total pages', type: 'number' },
    { key: 'page', label: 'Current page', type: 'number' },
  ],
  buy: [
    { key: 'budget', label: 'Budget', type: 'number', placeholder: 'e.g. 15000' },
    { key: 'decision', label: 'Decision', type: 'choice', options: ['Buy', 'Wait', "Don't buy"] },
    { key: 'cost', label: 'Actual cost', type: 'number' },
  ],
  study: [
    { key: 'topic', label: 'Topic or course', type: 'text' },
    { key: 'minutes', label: 'Minutes per session', type: 'number', placeholder: 'e.g. 30' },
  ],
  work: [{ key: 'outcome', label: 'Outcome (what done looks like)', type: 'text' }],
  plan: [
    { key: 'outcome', label: 'Outcome (what done looks like)', type: 'text' },
    { key: 'target', label: 'Target date', type: 'date' },
  ],
  travel: [
    { key: 'destination', label: 'Destination', type: 'text' },
    { key: 'from', label: 'From', type: 'date' },
    { key: 'to', label: 'To', type: 'date' },
    { key: 'budget', label: 'Budget', type: 'number' },
  ],
  talk: [
    { key: 'how', label: 'How', type: 'choice', options: ['Call', 'Message', 'Meet'] },
    { key: 'purpose', label: 'About', type: 'text', placeholder: 'e.g. catch up, wish birthday' },
  ],
  watch: [
    { key: 'type', label: 'Type', type: 'choice', options: ['Movie', 'Series', 'Video'] },
    { key: 'platform', label: 'Where', type: 'text', placeholder: 'e.g. YouTube, Netflix' },
  ],
};

export const ALERT_MODES: { id: AlertMode; label: string; hint: string }[] = [
  { id: 'notify', label: 'Notification', hint: 'A normal notification with sound' },
  { id: 'loud', label: 'Loud', hint: 'Alarm sound and long vibration, with Snooze and Done' },
  { id: 'alarm', label: 'Alarm', hint: 'Rings until you stop it, full screen over the lock screen' },
];
