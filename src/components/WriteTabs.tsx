import { cx } from './ui';

export function WriteTabs({ active }: { active: 'journal' | 'notes' }) {
  return (
    <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1">
      {(['journal', 'notes'] as const).map((v) => (
        <a
          key={v}
          role="tab"
          aria-selected={active === v}
          href={`#/${v}`}
          className={cx('grid min-h-10 place-items-center rounded-lg text-sm', active === v ? 'bg-white font-bold shadow-sm' : 'font-medium text-slate-600')}
        >
          {v === 'journal' ? 'Journal' : 'Notes'}
        </a>
      ))}
    </div>
  );
}
