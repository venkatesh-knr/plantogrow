import type { Note } from '../types';

export const noteTags = (notes: Note[]) => [...new Set(['Home', 'Work', 'Ideas', ...notes.flatMap((n) => n.tags)])];
