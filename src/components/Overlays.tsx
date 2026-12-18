import confetti from 'canvas-confetti';
import { Pause, Play, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { useUI } from '../ui-store';
import { Button } from './ui';

const FOCUS_MIN = 25;

export function FocusTimer() {
  const focusId = useUI((s) => s.focusId);
  const stopFocus = useUI((s) => s.stopFocus);
  const item = useStore((s) => s.items.find((i) => i.id === focusId));
  const toggleDone = useStore((s) => s.toggleDone);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [left, setLeft] = useState(FOCUS_MIN * 60);
  const [, tick] = useState(0);

  useEffect(() => {
    setEndAt(null);
    setLeft(FOCUS_MIN * 60);
  }, [focusId]);

  useEffect(() => {
    if (!endAt) return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((endAt - Date.now()) / 1000));
      setLeft(s);
      tick((n) => n + 1);
      if (s === 0) {
        setEndAt(null);
        navigator.vibrate?.([200, 100, 200]);
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Focus session done', { body: item?.title ?? '' });
        }
      }
    }, 500);
    return () => clearInterval(t);
  }, [endAt, item?.title]);

  if (!focusId || !item) return null;
  const running = !!endAt;
  const finished = left === 0;
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');
  const pct = 1 - left / (FOCUS_MIN * 60);

  return (
    <div className="anim-fade fixed inset-0 z-50 flex flex-col bg-brand-dark text-white" role="dialog" aria-modal="true" aria-label="Focus session">
      <div className="flex justify-end p-4">
        <button onClick={stopFocus} aria-label="Close focus session" className="grid h-11 w-11 place-items-center rounded-xl bg-white/10">
          <X size={20} />
        </button>
      </div>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
        <span className="text-sm font-semibold uppercase tracking-wider text-indigo-200">Focus on one thing</span>
        <h2 className="font-display text-2xl font-semibold leading-tight">{item.title}</h2>
        {item.nextStep && <p className="text-indigo-100">Start with: {item.nextStep}</p>}
        <div className="relative grid h-60 w-60 place-items-center">
          <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
            <circle cx="50" cy="50" r="45" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="6" />
            <circle cx="50" cy="50" r="45" fill="none" stroke="#A5F3C9" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${pct * 283} 283`} />
          </svg>
          <span className="font-display text-6xl font-bold tabular-nums" aria-live="polite">
            {mm}:{ss}
          </span>
        </div>
        {finished ? (
          <p className="text-lg">Well done. 25 minutes of real focus.</p>
        ) : (
          <p className="text-indigo-200">Phone face down. Just this one thing.</p>
        )}
        <div className="flex gap-3">
          {!finished && (
            <Button
              variant="secondary"
              className="min-w-36 border-0"
              onClick={() => (running ? (setEndAt(null), undefined) : setEndAt(Date.now() + left * 1000))}
            >
              {running ? <Pause size={18} /> : <Play size={18} />}
              {running ? 'Pause' : left === FOCUS_MIN * 60 ? 'Start' : 'Resume'}
            </Button>
          )}
          <Button
            variant="ghost"
            className="text-white hover:bg-white/10"
            aria-label="Reset timer"
            onClick={() => {
              setEndAt(null);
              setLeft(FOCUS_MIN * 60);
            }}
          >
            <RotateCcw size={18} />
          </Button>
        </div>
        <Button
          variant="success"
          className="w-full max-w-xs"
          onClick={async () => {
            if (item.status !== 'done') await toggleDone(item.id);
            stopFocus();
          }}
        >
          I finished it
        </Button>
      </div>
    </div>
  );
}

export function Toast() {
  const toast = useUI((s) => s.toast);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!toast) return;
    setShow(true);
    const t = setTimeout(() => setShow(false), 2200);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast || !show) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-28 z-[60] flex justify-center px-4" role="status" aria-live="polite">
      <div className="anim-sheet rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-white shadow-lg">{toast.text}</div>
    </div>
  );
}

/** Small burst on every win, a bigger one when today's focus is all done */
export function Celebrate() {
  const lastWin = useStore((s) => s.lastWin);
  const say = useUI((s) => s.say);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!lastWin) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (lastWin.big) say('All focus items done. You won the day!');
    if (reduce) return;
    confetti({
      particleCount: lastWin.big ? 160 : 40,
      spread: lastWin.big ? 100 : 55,
      startVelocity: lastWin.big ? 45 : 30,
      origin: { y: 0.75 },
      colors: ['#0B7D63', '#0BB04B', '#F59E0B', '#F97316', '#0B4A5C'],
      disableForReducedMotion: true,
    });
  }, [lastWin, say]);
  return null;
}
