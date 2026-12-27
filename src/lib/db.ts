import Dexie, { type EntityTable } from 'dexie';
import type { HistoryEvent, Item, JournalEntry, Note } from '../types';

interface KV {
  key: string;
  value: unknown;
}

/**
 * All data lives in the browser's IndexedDB on this device.
 * Bump the version and add an upgrade() when the shape changes,
 * so existing data is carried forward.
 */
export class PADatabase extends Dexie {
  items!: EntityTable<Item, 'id'>;
  events!: EntityTable<HistoryEvent, 'id'>;
  kv!: EntityTable<KV, 'key'>;
  journal!: EntityTable<JournalEntry, 'date'>;
  notes!: EntityTable<Note, 'id'>;

  constructor(name = 'personal-assist') {
    super(name);
    this.version(1).stores({
      items: 'id, listId, status, due, plannedFor, updatedAt',
      events: '++id, date, type, itemId',
      kv: 'key',
    });
    // journal and notes; existing tables are carried forward unchanged
    this.version(2).stores({ journal: 'date', notes: 'id, updatedAt' });
  }
}

export const db = new PADatabase();
