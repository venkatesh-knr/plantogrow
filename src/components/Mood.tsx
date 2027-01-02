import type { Mood } from '../types';
import { MOODS } from '../lib/mood';
import { cx } from './ui';

export function MoodFace({ mood, size = 28, muted, plain }: { mood: Mood; size?: number; muted?: boolean; plain?: boolean }) {
  const m = MOODS[mood];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx('flex-none', plain ? '' : muted ? 'text-slate-400' : m.text)}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9 10v.01M15 10v.01" />
      {m.mouth.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** `night`: on the always dark Tonight page */
export function MoodPicker({ value, onChange, night }: { value?: Mood; onChange: (m: Mood | undefined) => void; night?: boolean }) {
  return (
    <div role="group" aria-label="Mood" className="grid grid-cols-5 gap-1">
      {MOODS.map((m) => {
        const on = value === m.id;
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? undefined : m.id)}
            className={cx('flex h-16 flex-col items-center justify-center gap-1 rounded-2xl border-2 text-xs', night ? (on ? 'border-[#7FD3B8] bg-[#0D1412] font-bold text-[#7FD3B8]' : 'border-transparent font-medium text-[#9DB0A9]') : on ? cx('border-current bg-white font-bold', m.text) : 'border-transparent font-medium text-muted')}
          >
            <MoodFace mood={m.id} muted={value !== undefined && !on} plain={night} />
            {m.label}
          </button>
        );
      })}
    </div>
  );
}
