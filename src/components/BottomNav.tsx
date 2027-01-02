import { BarChart3, Clock3, List, Plus, Repeat } from 'lucide-react';
import { href, type Route } from '../lib/router';
import { useUI } from '../ui-store';
import { cx } from './ui';

export function BottomNav({ route }: { route: Route }) {
  const openCapture = useUI((s) => s.openCapture);
  const tab = (name: string) =>
    route.name === name || (name === 'lists' && ['list', 'progress'].includes(route.name)) || (name === 'today' && ['plan', 'focus', 'journal', 'notes', 'note'].includes(route.name));
  const Item = ({ to, name, label, icon }: { to: Route; name: string; label: string; icon: React.ReactNode }) => (
    <a
      href={href(to)}
      aria-current={tab(name) ? 'page' : undefined}
      className={cx('flex flex-col items-center gap-1 pt-2.5 text-[11px]', tab(name) ? 'font-semibold text-brand' : 'font-medium text-muted')}
    >
      {icon}
      {label}
    </a>
  );
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur" aria-label="Main">
      <div className="mx-auto grid max-w-2xl grid-cols-5">
        <Item to={{ name: 'today' }} name="today" label="Today" icon={<Clock3 size={22} />} />
        <Item to={{ name: 'lists', view: 'list' }} name="lists" label="Lists" icon={<List size={22} />} />
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => openCapture()}
            aria-label="Add something"
            className="-mt-4 grid h-[54px] w-[54px] place-items-center rounded-[18px] bg-brand text-white shadow-lg shadow-emerald-700/30 active:scale-95"
          >
            <Plus size={28} strokeWidth={2.4} />
          </button>
        </div>
        <Item to={{ name: 'habits' }} name="habits" label="Habits" icon={<Repeat size={22} />} />
        <Item to={{ name: 'review', tab: 'today' }} name="review" label="Review" icon={<BarChart3 size={22} />} />
      </div>
    </nav>
  );
}
