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
  /** the notes, encrypted with the same password when they are locked too */
  notesSealed?: Sealed;
}

/** journal: 'plain', a password to encrypt it with, or 'leave-out' */
export async function makeBackup(journal: { mode: 'plain' } | { mode: 'sealed'; password: string } | { mode: 'leave-out' }): Promise<FullBackup> {
  const { entries, notes } = useJournal.getState();
  const lockNotes = !!useLock.getState().config?.notes;
  const file: FullBackup = { ...useStore.getState().exportData() };
  // locked notes never go into a backup as readable text
  if (!lockNotes) file.notes = notes;
  else if (journal.mode === 'sealed') file.notesSealed = await seal(notes, journal.password);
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
  const notes = file.notesSealed && password ? await unseal<Note[]>(file.notesSealed, password) : file.notes;
  await useStore.getState().importData(file);
  await useJournal.getState().replaceAll({ entries, notes });
  return { journal: !!entries };
}

/** Removes everything from this phone, the journal and its lock included */
export async function eraseEverything() {
  await useJournal.getState().clear();
  await useStore.getState().eraseAll();
  await useLock.getState().remove();
}
