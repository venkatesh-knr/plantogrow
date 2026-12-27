import type { Mood } from '../types';

export const MOODS: { id: Mood; label: string; text: string; dot: string; mouth: string[] }[] = [
  { id: 0, label: 'Great', text: 'mood-0', dot: 'mood-bg-0', mouth: ['M7.5 13.5a4.8 4.8 0 0 0 9 0z'] },
  { id: 1, label: 'Good', text: 'mood-1', dot: 'mood-bg-1', mouth: ['M8 14.2a5 5 0 0 0 8 0'] },
  { id: 2, label: 'Okay', text: 'mood-2', dot: 'mood-bg-2', mouth: ['M8.5 15h7'] },
  { id: 3, label: 'Low', text: 'mood-3', dot: 'mood-bg-3', mouth: ['M8.5 16a4.6 4.6 0 0 1 7 0'] },
  { id: 4, label: 'Hard', text: 'mood-4', dot: 'mood-bg-4', mouth: ['M8 16.6a5 5 0 0 1 8 0', 'M7 8.6l2.4-1.2M17 8.6l-2.4-1.2'] },
];
