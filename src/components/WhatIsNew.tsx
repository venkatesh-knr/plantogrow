import { ChartNoAxesColumnIncreasing, CheckCheck, LockKeyhole, Moon, NotebookPen, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { NEWS } from '../config';
import { useLock } from '../lib/lock';
import { go } from '../lib/router';
import { useStore } from '../store';
import { useUI } from '../ui-store';
import { LONG_MOCK, NIGHT_MOCK, NOTES_MOCK, PIN_MOCK, Slides, type Slide } from './Tour';
import { Button, Card } from './ui';

interface News {
  /** the NEWS number of the release it came with */
  n: number;
  icon: (size: number) => ReactNode;
  title: string;
  text: string;
  /** its screen in "Show me" */
  slide?: Omit<Slide, 'icon'>;
}

const MOST = 6;

/** Newest first. To announce something: add it here with the next number and raise NEWS in config.ts. */
function useNews(): News[] {
  const { closeNews, openEditor } = useUI();
  const lock = useLock((s) => s.config);
  const to = (f: () => void) => () => {
    closeNews();
    f();
  };
  const toLock = to(() => go({ name: 'settings', section: 'privacy' }));
  return [
    {
      n: 2,
      icon: (s) => <Moon size={s} />,
      title: 'Tonight: one page for the evening',
      text: 'The journal and “Clear your mind” are together now.',
      slide: {
        title: 'Tonight: one page for the evening',
        body: 'Say how the day was, give each loose end a place to go, and tap a prompt if one fits. “Good night” closes the day. What you wrote before is all still there.',
        mock: NIGHT_MOCK,
        link: { text: 'Open Tonight', go: to(() => go({ name: 'journal', view: 'night' })) },
      },
    },
    { n: 2, icon: (s) => <SlidersHorizontal size={s} />, title: 'Settings in sections', text: 'A short page, with one page for each topic.' },
    {
      n: 1,
      icon: (s) => <ChartNoAxesColumnIncreasing size={s} />,
      title: 'Progress on long tasks',
      text: 'See 25%, 50%, 75% build up over days.',
      slide: {
        title: 'Progress on long tasks',
        body: 'Some things take days. Turn on “Takes more than a day” in a task and move the bar as you go. “Done for today” counts as a win.',
        mock: LONG_MOCK,
        link: { text: 'Try it on a task', go: to(() => openEditor({ draft: { title: '', track: 'percent' } })) },
      },
    },
    {
      n: 1,
      icon: (s) => <NotebookPen size={s} />,
      title: 'Notes with checklists',
      text: 'Ideas, lists and details, with tags. Pin one to Today.',
      slide: {
        title: 'Notes, and tasks from them',
        body: 'Keep a note with a checklist. Tap “Make task” on a line and it goes to your lists with a date and reminder. Tick it in one place and it is ticked in both.',
        mock: NOTES_MOCK,
        link: { text: 'Open notes', go: to(() => go({ name: 'notes' })) },
      },
    },
    { n: 1, icon: (s) => <CheckCheck size={s} />, title: 'Turn a note line into a task', text: 'Tap “Make task” and give it a date and reminder.' },
    {
      n: 1,
      icon: (s) => <LockKeyhole size={s} />,
      title: 'Keep it private with a PIN',
      text: 'For your journal, and your notes if you like. Your own question lets you back in if you forget it.',
      slide: {
        title: 'Keep it private with a PIN',
        body: 'Set a PIN so only you can open your journal. Turn on “Lock notes too” to cover your notes as well. Your fingerprint works too.',
        mock: PIN_MOCK,
        link: !lock ? { text: 'Set a PIN now', go: toLock } : !lock.question && !lock.code ? { text: 'Add a recovery question', go: toLock } : undefined,
      },
    },
  ];
}

/** Opens once after an update, on Today only, so it never covers what a reminder opened */
export function WhatIsNew({ onToday }: { onToday: boolean }) {
  const { news, tour, openNews, closeNews } = useUI();
  const seen = useStore((s) => s.settings.seenNews ?? 0);
  const updateSettings = useStore((s) => s.updateSettings);
  const all = useNews();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!onToday || tour || seen >= NEWS) return;
    openNews(seen);
    void updateSettings({ seenNews: NEWS });
  }, [onToday, tour, seen, openNews, updateSettings]);
  useEffect(() => {
    setShow(false);
  }, [news]);

  if (!news) return null;
  const list = all.filter((x) => x.n > news.from).slice(0, MOST);
  const slides = list.flatMap((x) => (x.slide ? [{ ...x.slide, icon: x.icon(28) }] : []));
  if (show) return <Slides slides={slides} label="What is new" tag="New · " last="Done" onClose={closeNews} onBack={() => setShow(false)} />;

  return (
    <div className="anim-fade fixed inset-0 z-[55] overflow-y-auto bg-ground" role="dialog" aria-modal="true" aria-label="What is new">
      <div className="mx-auto flex min-h-full max-w-lg flex-col gap-4 px-5 pb-6 pt-5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-semibold text-muted">PlanToGrow was updated</span>
          <button onClick={closeNews} className="min-h-11 text-sm font-semibold text-brand">
            Close
          </button>
        </div>
        <h2 className="font-display text-[30px] font-semibold leading-tight">What is new</h2>
        <Card className="flex flex-col px-3.5">
          {list.map((x) => (
            <div key={x.title} className="flex gap-3.5 border-t border-slate-100 py-3.5 first:border-0">
              <span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-brand-soft text-brand">{x.icon(21)}</span>
              <span className="flex flex-col gap-0.5">
                <span className="text-base font-semibold leading-snug">{x.title}</span>
                <span className="text-sm leading-5 text-muted">{x.text}</span>
              </span>
            </div>
          ))}
        </Card>
        <div className="mt-auto flex flex-col gap-2.5 pt-2">
          <Button className="min-h-12" onClick={() => setShow(true)}>
            {`Show me, ${slides.length > 2 ? '30 seconds' : '10 seconds'}`}
          </Button>
          <Button variant="secondary" className="min-h-12" onClick={closeNews}>
            Not now
          </Button>
          <p className="text-center text-[13px] text-muted">Find it later in Settings → What is new</p>
        </div>
      </div>
    </div>
  );
}
