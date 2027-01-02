import { ChevronRight, LockKeyhole, Moon, NotebookPen, Pin } from 'lucide-react';
import { hasDay, lineDone, noteTitle, useJournal } from '../journal-store';
import { isLocked, notesLocked, useLock } from '../lib/lock';
import { isEvening, nightDay } from '../lib/logic';
import { href } from '../lib/router';
import { useStore } from '../store';
import { MOODS } from '../lib/mood';
import { MoodFace, MoodPicker } from './Mood';
import { Card } from './ui';

/** Today: how was today, and a way into the journal. Shows no journal text while locked. */
export function JournalCard() {
  const day = nightDay();
  const e = useJournal((s) => s.entries.find((x) => x.date === day));
  const saveEntry = useJournal((s) => s.saveEntry);
  const locked = useLock(isLocked);
  const written = hasDay(e);
  const evening = isEvening();
  const done = useStore((s) => !!s.settings.nightLog?.some((n) => n.date === day));
  return (
    <section className="flex flex-col gap-2.5 rounded-2xl bg-brand-soft p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold text-brand-dark">How was today?</span>
        <a href={href({ name: 'journal', view: 'past' })} className="flex min-h-9 items-center text-[13px] font-semibold text-brand">
          Past days
        </a>
      </div>
      {!(locked && written) && <MoodPicker value={e?.mood} onChange={(mood) => void saveEntry(day, { mood })} />}
      {evening ? (
        <a href={href({ name: 'journal', view: 'night' })} className="flex min-h-15 items-center gap-3 rounded-2xl bg-brand px-3.5 py-2 text-white">
          <Moon size={21} className="flex-none" aria-hidden="true" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-bold">Tonight</span>
            <span className="text-[13px]">{done ? 'Done. Open it again any time' : 'Write a line, put down what is open'}</span>
          </span>
          <ChevronRight size={18} className="flex-none" aria-hidden="true" />
        </a>
      ) : (
      <a href={href({ name: 'journal', view: 'write', date: day })} className="flex min-h-12 items-center gap-2.5 rounded-xl bg-white px-3.5 text-[15px] text-muted">
        {locked && written ? <LockKeyhole size={17} className="flex-none" aria-hidden="true" /> : <NotebookPen size={17} className="flex-none" aria-hidden="true" />}
        <span className="min-w-0 truncate">{written && locked ? 'Today’s entry is saved' : e?.text ? e.text : 'Write a few lines about today'}</span>
      </a>
      )}
    </section>
  );
}

export function PinnedNotes() {
  const all = useJournal((s) => s.notes);
  const items = useStore((s) => s.items);
  const shut = useLock(notesLocked);
  const notes = all.filter((n) => n.pinned).slice(0, 3);
  if (!notes.length) return null;
  if (shut)
    return (
      <a href={href({ name: 'notes' })} className="flex min-h-14 items-center gap-3 rounded-2xl bg-white px-3.5">
        <LockKeyhole size={18} className="flex-none text-brand" aria-hidden="true" />
        <span className="text-[15px] font-semibold">Pinned notes are locked</span>
      </a>
    );
  return (
    <Card className="flex flex-col px-3.5">
      {notes.map((n) => (
        <a key={n.id} href={href({ name: 'note', id: n.id })} className="flex min-h-14 items-center gap-3 border-t border-slate-100 first:border-0">
          <Pin size={18} className="flex-none text-brand" aria-hidden="true" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[15px] font-semibold">{noteTitle(n)}</span>
            <span className="text-xs text-muted">Pinned note{n.lines.length ? ` · ${n.lines.filter((l) => lineDone(l, items)).length} of ${n.lines.length} ticked` : ''}</span>
          </span>
        </a>
      ))}
    </Card>
  );
}

/** After the evening review */
export function AfterReview() {
  return (
    <Card className="flex flex-col px-3.5">
      {[
        { to: href({ name: 'journal', view: 'night' }), icon: <Moon size={18} />, t: 'Tonight', s: 'A line about today, and put down what is still open. 3 minutes.' },
      ].map((x) => (
        <a key={x.to} href={x.to} className="flex min-h-15 items-center gap-3 border-t border-slate-100 first:border-0">
          <span className="flex-none text-brand">{x.icon}</span>
          <span className="flex flex-1 flex-col">
            <span className="text-[15px] font-semibold">{x.t}</span>
            <span className="text-xs text-muted">{x.s}</span>
          </span>
          <ChevronRight size={18} className="text-muted" />
        </a>
      ))}
    </Card>
  );
}

/** Calendar: a past day's journal, without its text while locked */
export function JournalPeek({ date }: { date: string }) {
  const e = useJournal((s) => s.entries.find((x) => x.date === date));
  const locked = useLock(isLocked);
  return (
    <a href={href({ name: 'journal', view: e ? 'day' : 'write', date })} className="flex min-h-14 items-center gap-3 rounded-2xl bg-white px-3.5 py-2.5">
      {e && locked ? (
        <LockKeyhole size={20} className="flex-none text-brand" aria-hidden="true" />
      ) : e?.mood !== undefined ? (
        <MoodFace mood={e.mood} />
      ) : (
        <NotebookPen size={20} className="flex-none text-brand" aria-hidden="true" />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px] font-semibold">{e ? 'Journal' : 'Write about this day'}</span>
        {e && <span className="truncate text-xs text-muted">{locked ? 'An entry is here. Unlock to read it.' : e.text || (e.mood !== undefined ? `${MOODS[e.mood].label} day` : 'Open the entry')}</span>}
      </span>
      <ChevronRight size={18} className="text-muted" />
    </a>
  );
}
