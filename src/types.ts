export type AreaId = 'do' | 'buy' | 'study' | 'read' | 'work' | 'plan' | 'travel' | 'talk' | 'watch';

/** How a list behaves. */
export type ListKind =
  | 'inbox' // captured, not sorted yet
  | 'today' // things for today: due today by default
  | 'backlog' // short or long term ideas
  | 'habit' // repeat daily / weekdays / weekly, grouped by routine
  | 'recurring' // repeat weekly / monthly / quarterly / yearly (e.g. talk to someone)
  | 'pipeline'; // research -> review -> ready -> bought

export type Cadence = 'daily' | 'weekdays' | 'weekends' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

/** "When?" chosen at capture time */
export type Horizon = 'today' | 'tomorrow' | 'week' | 'month' | 'long' | 'undecided';

export type Routine = 'morning' | 'day' | 'evening' | 'night';

export type Slot = 'morning' | 'afternoon' | 'evening';

/** How a reminder gets your attention (Android app) */
export type AlertMode = 'notify' | 'loud' | 'alarm';

export type MissReason = 'no-plan' | 'forgot' | 'no-focus' | 'too-big' | 'not-needed';

export interface Step {
  id: string;
  title: string;
  done: boolean;
}

/** How a task that takes more than a day is tracked; 'off' when the person said it is not one */
export type TrackKind = 'percent' | 'steps' | 'count';

/** One day of work on a long task */
export interface WorkDay {
  /** yyyy-MM-dd */
  date: string;
  /** percent at the start and end of that day */
  from: number;
  to: number;
  notes: string[];
}

export interface Item {
  id: string;
  listId: string; // 'inbox' or a list id from config
  title: string;
  note?: string;
  link?: string;
  /** Tiny first step (5 minutes) */
  nextStep?: string;
  horizon: Horizon;
  /** yyyy-MM-dd */
  due?: string;
  /** HH:mm reminder on the due date (or daily for habits) */
  remindAt?: string;
  /** notification (default), loud (alarm sound) or alarm (rings until stopped) */
  alert?: AlertMode;
  starred?: boolean;
  /** yyyy-MM-dd the person committed to do it on (Top 3) */
  plannedFor?: string;
  plannedSlot?: Slot;
  status: 'open' | 'done' | 'dropped';
  /** pipeline stage index (buy later) */
  stage?: number;
  cadence?: Cadence;
  routine?: Routine;
  /** habit stacking: "after dinner" */
  stackAfter?: string;
  /** dates (yyyy-MM-dd) a habit / recurring item was done */
  log?: string[];
  /** times it was pushed to another day */
  snoozes?: number;
  /** sub-tasks (UI arrives in release 2; stored from day one) */
  steps?: Step[];
  /** "Takes more than a day" and how it is tracked */
  track?: TrackKind | 'off';
  /** 0 to 100, when tracked by percent */
  pct?: number;
  count?: { done: number; total: number; unit: string };
  work?: WorkDay[];
  /** yyyy-MM-dd the person said "done for today" */
  dayDone?: string;
  /** list-specific fields (release 2), e.g. pages, budget */
  extra?: Record<string, string | number>;
  createdAt: string;
  updatedAt: string;
  doneAt?: string;
}

export type EventType = 'done' | 'habit' | 'missed' | 'dropped' | 'planned' | 'reviewed' | 'focus' | 'progress';

export interface HistoryEvent {
  id?: number;
  date: string; // yyyy-MM-dd
  type: EventType;
  itemId?: string;
  listId?: string;
  reason?: MissReason;
  /** focus sessions: minutes focused */
  minutes?: number;
  /** ISO time it was recorded (focus sessions) */
  at?: string;
}

export interface Settings {
  name: string;
  onboarded: boolean;
  planTime: string; // HH:mm
  reviewTime: string; // HH:mm
  planAlert?: AlertMode;
  reviewAlert?: AlertMode;
  /** how a finished focus session or break tells you (Android) */
  focusAlert?: AlertMode;
  /** Matrix: due within this many days counts as urgent */
  urgentDays?: number;
  /** bedtime "Clear your mind": quiet reminder and its time (HH:mm) */
  nightReminder?: boolean;
  nightTime?: string;
  /** bedtime topic ids switched off, and the person's own ones */
  nightOff?: string[];
  nightCustom?: { id: string; text: string }[];
  /** nights that are done (last 30) */
  nightLog?: { date: string }[];
  /** colour theme: follow the phone, or always light / dark */
  theme?: 'system' | 'light' | 'dark';
  focusLimit: number;
  areas: AreaId[];
  notifications: boolean;
  /** start/end hour of each routine */
  routineHours: Record<Routine, [number, number]>;
  staleDays: number;
  lastBackupAt?: string;
  /** newest "What is new" this person has seen */
  seenNews?: number;
}

export interface WeekNote {
  worked?: string;
  blocked?: string;
  change?: string;
  reviewed?: boolean;
}

export interface Progress {
  points: number;
  /** yyyy-MM-dd -> marks */
  days: Record<string, { planned?: boolean; reviewed?: boolean; mit?: string }>;
  /** week start (Monday, yyyy-MM-dd) -> weekly review */
  weeks?: Record<string, WeekNote>;
}

export type Decision = 'week' | 'later' | 'drop';

/** 0 great, 1 good, 2 okay, 3 low, 4 hard */
export type Mood = 0 | 1 | 2 | 3 | 4;

export type NightChoice = 'tomorrow' | 'later' | 'letgo';

export interface NightRecord {
  items: { text: string; to: NightChoice }[];
  answers: { q: string; parts: { label: string; text: string }[] }[];
  at: string;
}

/** One entry per day */
export interface JournalEntry {
  /** yyyy-MM-dd */
  date: string;
  mood?: Mood;
  text?: string;
  grateful?: string;
  learned?: string;
  tomorrow?: string;
  /** written before sleep; kept folded when reading a past day */
  night?: NightRecord;
  createdAt: string;
  updatedAt: string;
}

export interface NoteLine {
  id: string;
  text: string;
  done: boolean;
  /** the task made from this line */
  itemId?: string;
}

export interface Note {
  id: string;
  title: string;
  text: string;
  tags: string[];
  pinned: boolean;
  lines: NoteLine[];
  createdAt: string;
  updatedAt: string;
}
