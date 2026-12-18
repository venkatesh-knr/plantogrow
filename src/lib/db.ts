import Dexie, { type EntityTable } from 'dexie';
import type { HistoryEvent, Item } from '../types';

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

  constructor(name = 'personal-assist') {
    super(name);
    this.version(1).stores({
      items: 'id, listId, status, due, plannedFor, updatedAt',
      events: '++id, date, type, itemId',
      kv: 'key',
    });
  }
}

export const db = new PADatabase();
