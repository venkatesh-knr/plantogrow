import { useJournal } from '../journal-store';
import { useStore, type BackupFile } from '../store';
import type { JournalEntry, Note } from '../types';
import { useLock } from './lock';
import { seal, unseal, type Sealed } from './crypto';

export interface FullBackup extends BackupFile {
  notes?: Note[];
  /** plain when the journal has no lock */
  journal?: JournalEntry[];
  /** encrypted with a password the person chose */
  journalSealed?: Sealed;
}

/** journal: 'plain', a password to encrypt it with, or 'leave-out' */
export async function makeBackup(journal: { mode: 'plain' } | { mode: 'sealed'; password: string } | { mode: 'leave-out' }): Promise<FullBackup> {
  const { entries, notes } = useJournal.getState();
  const file: FullBackup = { ...useStore.getState().exportData(), notes };
  if (journal.mode === 'plain') file.journal = entries;
  if (journal.mode === 'sealed') file.journalSealed = await seal(entries, journal.password);
  return file;
}

/**
 * Restores everything in the file. A part the file does not have (an older
 * backup, or a journal left out) is not touched on this phone.
 * Throws before changing anything when the password is wrong.
 */
export async function restoreBackup(file: FullBackup, password?: string): Promise<{ journal: boolean }> {
  const entries = file.journalSealed && password ? await unseal<JournalEntry[]>(file.journalSealed, password) : file.journal;
  await useStore.getState().importData(file);
  await useJournal.getState().replaceAll({ entries, notes: file.notes });
  return { journal: !!entries };
}

/** Removes everything from this phone, the journal and its lock included */
export async function eraseEverything() {
  await useJournal.getState().clear();
  await useStore.getState().eraseAll();
  await useLock.getState().remove();
}
