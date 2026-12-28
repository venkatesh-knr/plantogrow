import { Check, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { listLabel, listStyle } from '../config';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-2xl bg-white', className)}>{children}</div>;
}

export function Button({
  children,
  onClick,
  variant = 'primary',
  className,
  type = 'button',
  disabled,
  ...rest
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark' | 'success';
  className?: string;
  type?: 'button' | 'submit';
  disabled?: boolean;
  'aria-label'?: string;
}) {
  const styles = {
    primary: 'bg-brand text-white hover:bg-indigo-700',
    secondary: 'border border-line bg-white text-ink hover:bg-slate-50',
    ghost: 'text-brand hover:bg-brand-soft',
    danger: 'border border-line bg-white text-rose-700 hover:bg-rose-50',
    dark: 'bg-ink text-white hover:bg-black',
    success: 'bg-emerald-600 text-white hover:bg-emerald-700',
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition disabled:opacity-40',
        styles,
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Chip({
  active,
  children,
  onClick,
  className,
}: {
  active?: boolean;
  children: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'min-h-9 rounded-full px-3.5 text-[13px] transition',
        active ? 'bg-brand font-semibold text-white' : 'border border-line bg-white text-slate-700 hover:border-indigo-300',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx('relative h-7 w-12 flex-none rounded-full transition', on ? 'bg-brand' : 'bg-slate-300')}
    >
      <span className={cx('absolute top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow transition-all', on ? 'left-[23px]' : 'left-[3px]')} />
    </button>
  );
}

export function CheckButton({
  checked,
  onClick,
  round,
  label,
  strong,
}: {
  checked: boolean;
  onClick: () => void;
  round?: boolean;
  label: string;
  strong?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={checked}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cx(
        'grid h-11 w-11 flex-none place-items-center -m-2',
      )}
    >
      <span
        className={cx(
          'grid h-7 w-7 place-items-center border-2 transition',
          round ? 'rounded-full' : 'rounded-[9px]',
          checked ? 'border-emerald-600 bg-emerald-600 text-white' : strong ? 'border-brand bg-white' : 'border-slate-400 bg-white',
        )}
      >
        {checked && <Check size={16} strokeWidth={3} />}
      </span>
    </button>
  );
}

export function ListTag({ listId }: { listId: string }) {
  return <span className={cx('rounded-md px-2 py-0.5 text-xs font-semibold', listStyle(listId).chip)}>{listLabel(listId)}</span>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="font-display text-lg font-semibold">{children}</h2>
      {action}
    </div>
  );
}

export function Overline({ children, className }: { children: ReactNode; className?: string }) {
  return <h3 className={cx('text-xs font-bold uppercase tracking-wider', className ?? 'text-muted')}>{children}</h3>;
}

/** Bottom sheet on phones, centred dialog on wide screens */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close" className="anim-fade absolute inset-0 bg-slate-900/45" onClick={onClose} />
      <div
        ref={ref}
        className="anim-sheet relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white sm:rounded-3xl"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden" />
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-3">
          <h2 className="font-display text-xl font-semibold">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-600">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div data-footer className="pb-safe border-t border-slate-100 px-5 pt-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children, hint, htmlFor }: { label: string; children: ReactNode; hint?: string; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold">
        {label}
      </label>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

export const inputCls =
  'h-12 w-full rounded-xl border border-line bg-white px-3 text-[15px] outline-none focus:border-brand focus:ring-2 focus:ring-indigo-100';

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-8 text-center">
      <p className="font-semibold">{title}</p>
      {text && <p className="text-sm text-muted">{text}</p>}
      {action}
    </div>
  );
}

export function ProgressBar({ value, className, barClass }: { value: number; className?: string; barClass?: string }) {
  return (
    <div className={cx('h-2 overflow-hidden rounded-full', className ?? 'bg-slate-200')}>
      <div className={cx('h-full rounded-full transition-all', barClass ?? 'bg-emerald-500')} style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }} />
    </div>
  );
}
