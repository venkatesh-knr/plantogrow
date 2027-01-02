import { format, parseISO } from 'date-fns';
import { Pin, Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { WriteTabs } from '../components/WriteTabs';
import { Button, Card, CheckButton, Chip, cx } from '../components/ui';
import { lineDone, noteTitle, useJournal } from '../journal-store';
import { useLock } from '../lib/lock';
import { useAutosave } from '../lib/autosave';
import { niceDate, uid } from '../lib/logic';
import { noteTags } from '../lib/tags';
import { go, href } from '../lib/router';
import { useStore } from '../store';
import type { Note, NoteLine } from '../types';
import { useUI } from '../ui-store';

export function Notes() {
  const { notes, addNote, deleteNote } = useJournal();
  // a new note left blank (closed with the back button) is not kept
  useEffect(() => {
    for (const n of useJournal.getState().notes) if (!n.pinned && !n.title.trim() && !n.text.trim() && !n.lines.length) void deleteNote(n.id);
  }, [deleteNote]);
  const items = useStore((s) => s.items);
  const [q, setQ] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const tags = noteTags(notes).filter((t) => notes.some((n) => n.tags.includes(t)));
  const query = q.trim().toLowerCase();
  const list = notes.filter((n) => (!tag || n.tags.includes(tag)) && (!query || [n.title, n.text, ...n.tags, ...n.lines.map((l) => l.text)].some((x) => x.toLowerCase().includes(query))));

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-5 pb-32 pt-6">
      <h1 className="font-display text-[28px] font-semibold leading-tight">Journal and notes</h1>
      <WriteTabs active="notes" />
      <Button className="min-h-12" onClick={async () => go({ name: 'note', id: (await addNote({ tags: tag ? [tag] : [] })).id })}>
        New note
      </Button>
      {notes.length > 0 && (
        <label className="flex h-12 items-center gap-2 rounded-xl border border-line bg-white px-3">
          <Search size={18} className="text-muted" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your notes" aria-label="Search your notes" className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
        </label>
      )}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <Chip active={!tag} onClick={() => setTag(null)}>
            All {notes.length}
          </Chip>
          {tags.map((t) => (
            <Chip key={t} active={tag === t} onClick={() => setTag(tag === t ? null : t)}>
              {t}
            </Chip>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-2">
        {list.map((n) => {
          const ticked = n.lines.filter((l) => lineDone(l, items)).length;
          const body = n.title.trim() ? n.text.trim() : n.text.trim().split('\n').slice(1).join(' ');
          const sub = body || n.lines.filter((l) => !lineDone(l, items)).map((l) => l.text).join(', ');
          return (
            <a key={n.id} href={href({ name: 'note', id: n.id })} className="flex flex-col gap-1 rounded-2xl bg-white p-3.5">
              <span className="flex justify-between gap-2">
                <span className="min-w-0 truncate text-[15px] font-bold">{noteTitle(n)}</span>
                {n.pinned && <Pin size={16} className="mt-0.5 flex-none text-brand" aria-label="Pinned" />}
              </span>
              {sub && <span className="line-clamp-2 text-sm leading-5 text-slate-700">{sub}</span>}
              <span className="text-xs text-muted">
                {[n.lines.length ? `${ticked} of ${n.lines.length} ticked` : '', ...n.tags, niceDate(format(parseISO(n.updatedAt), 'yyyy-MM-dd'))].filter(Boolean).join(' · ')}
              </span>
            </a>
          );
        })}
      </div>
      {!list.length && (
        <p className="rounded-2xl bg-white p-4 text-sm leading-6 text-muted">
          {notes.length ? 'No note matches.' : 'Keep anything here: ideas, lists, details you look up often. When a line needs doing, turn it into a task with a reminder.'}
        </p>
      )}
    </main>
  );
}

export function NoteView({ id }: { id: string }) {
  const note = useJournal((s) => s.notes.find((n) => n.id === id));
  if (!note)
    return (
      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-5 pt-6">
        <p className="text-sm text-muted">This note is no longer here.</p>
        <a href="#/notes" className="min-h-11 text-sm font-semibold text-brand">
          ‹ Notes
        </a>
      </main>
    );
  return <Editor note={note} />;
}

function Editor({ note }: { note: Note }) {
  const { updateNote, deleteNote, notes } = useJournal();
  const { items, addItem, toggleDone } = useStore();
  const { openEditor, say } = useUI();
  const [d, setD] = useState({ title: note.title, text: note.text, tags: note.tags, lines: note.lines });
  const [line, setLine] = useState('');
  const [newTag, setNewTag] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const gone = useRef(false);
  useAutosave(d, (v) => {
    if (!gone.current) void updateNote(note.id, v);
  });
  const tags = useMemo(() => [...new Set([...noteTags(notes), ...d.tags])], [notes, d.tags]);
  const empty = !d.title.trim() && !d.text.trim() && !d.lines.length;
  const setLines = (lines: NoteLine[]) => setD({ ...d, lines });

  const leave = async () => {
    if (empty && !note.pinned) {
      gone.current = true;
      await deleteNote(note.id);
    }
    go({ name: 'notes' });
  };
  const addLine = () => {
    if (!line.trim()) return;
    setLines([...d.lines, { id: uid(), text: line.trim(), done: false }]);
    setLine('');
  };
  const makeTask = async (l: NoteLine) => {
    const item = await addItem({ title: l.text, listId: 'inbox', note: useLock.getState().config?.notes ? 'From one of your notes' : `From the note “${d.title.trim() || noteTitle({ ...note, ...d })}”` });
    setD((c) => ({ ...c, lines: c.lines.map((x) => (x.id === l.id ? { ...x, itemId: item.id } : x)) }));
    openEditor({ id: item.id });
  };
  const addTag = () => {
    const t = newTag?.trim().slice(0, 24);
    if (t && !d.tags.includes(t)) setD({ ...d, tags: [...d.tags, t] });
    setNewTag(null);
  };
  const ticked = d.lines.filter((l) => lineDone(l, items)).length;

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-4 px-5 pb-10 pt-4">
      <div className="flex items-center justify-between">
        <button onClick={() => void leave()} className="min-h-11 text-sm font-semibold text-brand">
          ‹ Notes
        </button>
        <div className="flex gap-1.5">
          <button
            aria-label={note.pinned ? 'Unpin' : 'Pin to the top and to Today'}
            aria-pressed={note.pinned}
            onClick={() => void updateNote(note.id, { pinned: !note.pinned })}
            className={cx('grid h-11 w-11 place-items-center rounded-xl', note.pinned ? 'bg-brand text-white' : 'bg-white text-slate-600')}
          >
            <Pin size={19} />
          </button>
          <button aria-label="Delete note" onClick={() => setSure(!sure)} className="grid h-11 w-11 place-items-center rounded-xl bg-white text-rose-700">
            <Trash2 size={19} />
          </button>
        </div>
      </div>
      {sure && (
        <Card className="flex flex-col gap-3 p-4">
          <span className="text-[15px]">Delete this note? This can’t be undone. Tasks made from it stay in your lists.</span>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setSure(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                gone.current = true;
                await deleteNote(note.id);
                say('Note deleted');
                go({ name: 'notes' });
              }}
            >
              Delete
            </Button>
          </div>
        </Card>
      )}
      <input
        aria-label="Title"
        autoFocus={empty}
        value={d.title}
        onChange={(e) => setD({ ...d, title: e.target.value })}
        placeholder="Title"
        className="w-full bg-transparent font-display text-[26px] font-semibold leading-tight outline-none"
      />
      <div className="flex flex-wrap items-center gap-1.5">
        {tags.map((t) => (
          <Chip key={t} active={d.tags.includes(t)} onClick={() => setD({ ...d, tags: d.tags.includes(t) ? d.tags.filter((x) => x !== t) : [...d.tags, t] })}>
            {t}
          </Chip>
        ))}
        {newTag === null ? (
          <Chip onClick={() => setNewTag('')}>+ Tag</Chip>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addTag();
            }}
          >
            <input autoFocus aria-label="New tag" value={newTag} onChange={(e) => setNewTag(e.target.value)} onBlur={addTag} className="h-9 w-28 rounded-full border border-line bg-white px-3 text-[13px] outline-none focus:border-brand" />
          </form>
        )}
      </div>
      <Card className="p-3.5">
        <textarea
          aria-label="Note text"
          rows={4}
          value={d.text}
          onChange={(e) => setD({ ...d, text: e.target.value })}
          placeholder="Write anything"
          className="field-sizing-content min-h-24 w-full resize-none bg-transparent text-base leading-[25px] outline-none"
        />
      </Card>
      <Card className="flex flex-col px-3.5 pb-1 pt-3">
        <span className="pb-2 text-sm font-bold text-brand-dark">{d.lines.length ? `Checklist · ${ticked} of ${d.lines.length}` : 'Checklist'}</span>
        {d.lines.map((l) => {
          const item = l.itemId ? items.find((i) => i.id === l.itemId) : undefined;
          const on = lineDone(l, items);
          return (
            <div key={l.id} className="flex min-h-12 items-center gap-3 border-t border-slate-100 py-1">
              <CheckButton
                checked={on}
                label={on ? `Untick ${l.text}` : `Tick ${l.text}`}
                onClick={() => (item ? void toggleDone(item.id) : setLines(d.lines.map((x) => (x.id === l.id ? { ...x, done: !x.done } : x))))}
              />
              <input
                aria-label="Checklist line"
                value={l.text}
                onChange={(e) => setLines(d.lines.map((x) => (x.id === l.id ? { ...x, text: e.target.value } : x)))}
                className={cx('min-h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none', on && 'text-slate-500 line-through')}
              />
              {item ? (
                <button onClick={() => openEditor({ id: item.id })} className="min-h-11 flex-none text-xs font-semibold text-brand">
                  Task{item.due ? ` · ${niceDate(item.due)}` : ''}
                </button>
              ) : (
                !on && (
                  <button onClick={() => void makeTask(l)} className="min-h-11 flex-none text-[13px] font-semibold text-brand">
                    Make task
                  </button>
                )
              )}
              <button aria-label={`Remove ${l.text}`} onClick={() => setLines(d.lines.filter((x) => x.id !== l.id))} className="grid h-11 w-7 flex-none place-items-center text-muted">
                <X size={15} />
              </button>
            </div>
          );
        })}
        <form
          className="flex min-h-12 items-center gap-2 border-t border-slate-100"
          onSubmit={(e) => {
            e.preventDefault();
            addLine();
          }}
        >
          <Plus size={18} className="flex-none text-muted" aria-hidden="true" />
          <input value={line} onChange={(e) => setLine(e.target.value)} onBlur={addLine} aria-label="Add a line" placeholder="Add a line" className="h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
        </form>
      </Card>
      {d.lines.length > 0 && <p className="text-[13px] leading-5 text-muted">“Make task” puts that line in your lists with a date and reminder. Ticking it in either place ticks both.</p>}
    </main>
  );
}
