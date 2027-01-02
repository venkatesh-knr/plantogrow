import { useEffect, useState } from 'react';
import { isEvening, nightDay } from './logic';

/** Tiny hash router: works on GitHub Pages and keeps the phone's back button working. */
export type Route =
  | { name: 'today' }
  | { name: 'plan' }
  | { name: 'lists'; view: 'list' | 'time' | 'calendar' | 'matrix'; date?: string }
  | { name: 'focus'; itemId?: string }
  | { name: 'list'; id: string }
  | { name: 'journal'; view: 'past' | 'write' | 'day' | 'night'; date?: string }
  | { name: 'notes' }
  | { name: 'note'; id: string }
  | { name: 'habits' }
  | { name: 'review'; tab: 'today' | 'week' | 'insights' }
  | { name: 'decide' }
  | { name: 'progress' }
  | { name: 'settings'; section?: SettingsSection };

export const SETTINGS_SECTIONS = ['planning', 'reminders', 'privacy', 'bedtime', 'data'] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

const isDate = (s?: string) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '');

export function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  switch (parts[0]) {
    case 'plan':
      return { name: 'plan' };
    case 'lists':
      if (parts[1] === 'calendar') return { name: 'lists', view: 'calendar', date: /^\d{4}-\d{2}-\d{2}$/.test(parts[2] ?? '') ? parts[2] : undefined };
      return { name: 'lists', view: parts[1] === 'time' ? 'time' : parts[1] === 'matrix' ? 'matrix' : 'list' };
    case 'focus':
      return { name: 'focus', itemId: parts[1] ? decodeURIComponent(parts[1]) : undefined };
    case 'list':
      return parts[1] ? { name: 'list', id: decodeURIComponent(parts[1]) } : { name: 'lists', view: 'list' };
    case 'journal': {
      const date = isDate(parts[2]) ? parts[2] : undefined;
      if (parts[1] === 'write') return { name: 'journal', view: 'write', date };
      if (parts[1] === 'day' && date) return { name: 'journal', view: 'day', date };
      if (parts[1] === 'night') return { name: 'journal', view: 'night' };
      return { name: 'journal', view: 'past' };
    }
    case 'notes':
      return { name: 'notes' };
    case 'note':
      return parts[1] ? { name: 'note', id: decodeURIComponent(parts[1]) } : { name: 'notes' };
    case 'habits':
      return { name: 'habits' };
    case 'review':
      return { name: 'review', tab: parts[1] === 'insights' ? 'insights' : parts[1] === 'week' ? 'week' : 'today' };
    case 'decide':
      return { name: 'decide' };
    case 'progress':
      return { name: 'progress' };
    case 'settings':
      return { name: 'settings', section: SETTINGS_SECTIONS.find((s) => s === parts[1]) };
    default:
      return { name: 'today' };
  }
}

export function href(r: Route): string {
  switch (r.name) {
    case 'today':
      return '#/';
    case 'lists':
      if (r.view === 'calendar') return r.date ? `#/lists/calendar/${r.date}` : '#/lists/calendar';
      return r.view === 'list' ? '#/lists' : `#/lists/${r.view}`;
    case 'focus':
      return r.itemId ? `#/focus/${encodeURIComponent(r.itemId)}` : '#/focus';
    case 'list':
      return `#/list/${encodeURIComponent(r.id)}`;
    case 'journal':
      return r.view === 'past' ? '#/journal' : `#/journal/${r.view}${r.date ? `/${r.date}` : ''}`;
    case 'note':
      return `#/note/${encodeURIComponent(r.id)}`;
    case 'settings':
      return r.section ? `#/settings/${r.section}` : '#/settings';
    case 'review':
      return r.tab === 'today' ? '#/review' : `#/review/${r.tab}`;
    default:
      return `#/${r.name}`;
  }
}

/** Where a day is written: this evening on Tonight, any other time on the plain journal page */
export const writeRoute = (date: string, now = new Date()): Route =>
  date === nightDay(now) && isEvening(now) ? { name: 'journal', view: 'night' } : { name: 'journal', view: 'write', date };

export const go = (r: Route) => {
  window.location.hash = href(r);
};

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parse(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
