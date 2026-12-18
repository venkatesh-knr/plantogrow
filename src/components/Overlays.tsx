import confetti from 'canvas-confetti';
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { useUI } from '../ui-store';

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
