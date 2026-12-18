import {
  addDays,
  addMonths,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import {
  AlarmClock,
  Bell,
  ChevronLeft,
  ChevronRight,
  Plus,
  Volume2,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  dayMark,
  entriesOn,
  monthGrid,
  pastDay,
  rateTone,
  type DayEntry,
} from "../lib/calendar";
import { fmt, niceDate, time12, today } from "../lib/logic";
import { href } from "../lib/router";
import { useStore } from "../store";
import type { AlertMode } from "../types";
import { useUI } from "../ui-store";
import { Card, CheckButton, Overline, cx } from "./ui";

const TONE_BAR = {
  good: "bg-emerald-600",
  ok: "bg-amber-500",
  low: "bg-rose-600",
} as const;
const TONE_TEXT = {
  good: "text-emerald-700",
  ok: "text-amber-700",
  low: "text-rose-700",
} as const;

export function AlertIcon({
  mode,
  size = 14,
}: {
  mode?: AlertMode;
  size?: number;
}) {
  if (mode === "alarm")
    return (
      <AlarmClock size={size} className="text-rose-700" aria-label="Alarm" />
    );
  if (mode === "loud")
    return (
      <Volume2 size={size} className="text-brand-dark" aria-label="Loud" />
    );
  return (
    <Bell size={size} className="text-brand-dark" aria-label="Notification" />
  );
}

function useData() {
  const items = useStore((s) => s.items);
  const settings = useStore((s) => s.settings);
  const progress = useStore((s) => s.progress);
  const events = useStore((s) => s.events);
  return useMemo(
    () => ({ items, settings, progress, events }),
    [items, settings, progress, events],
  );
}

/** Lists → Calendar: month grid and the chosen day */
export function MonthCalendar({ initial }: { initial?: string }) {
  const data = useData();
  const now = new Date();
  const t = today(now);
  const [selected, setSelected] = useState(initial ?? t);
  const [month, setMonth] = useState(() =>
    startOfMonth(parseISO(initial ?? t)),
  );
  const weeks = useMemo(() => monthGrid(month), [month]);
  const marks = useMemo(
    () => new Map(weeks.map((d) => [fmt(d), dayMark(fmt(d), data, new Date())])),
    [weeks, data],
  );

  return (
    <>
      <Card className="flex flex-col gap-2 px-2.5 pb-3 pt-3">
        <div className="flex items-center justify-between px-1">
          <button
            aria-label="Previous month"
            onClick={() => setMonth(addMonths(month, -1))}
            className="grid h-10 w-10 place-items-center rounded-xl border border-line"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            onClick={() => {
              setMonth(startOfMonth(now));
              setSelected(t);
            }}
            className="font-display text-lg font-semibold"
          >
            {format(month, "MMMM yyyy")}
          </button>
          <button
            aria-label="Next month"
            onClick={() => setMonth(addMonths(month, 1))}
            className="grid h-10 w-10 place-items-center rounded-xl border border-line"
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <div
          className="grid grid-cols-7 text-center text-[11px] font-semibold text-muted"
          aria-hidden="true"
        >
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div
          className="grid grid-cols-7 gap-[3px]"
          role="grid"
          aria-label={format(month, "MMMM yyyy")}
        >
          {weeks.map((d) => {
            const ds = fmt(d);
            const inMonth = isSameMonth(d, month);
            const sel = ds === selected;
            const isToday = ds === t;
            const m = marks.get(ds);
            return (
              <button
                key={ds}
                onClick={() => {
                  setSelected(ds);
                  if (!inMonth) setMonth(startOfMonth(d));
                }}
                aria-label={`${format(d, "EEEE d MMMM")}${m?.count ? `, ${m.count} planned` : ""}${m?.rate != null ? `, ${Math.round(m.rate * 100)}% done` : ""}`}
                aria-pressed={sel}
                className={cx(
                  "flex h-12 flex-col items-center justify-center gap-1 rounded-xl border-2 text-sm",
                  sel
                    ? "border-brand bg-brand font-bold text-white"
                    : isToday
                      ? "border-brand bg-white font-bold"
                      : "border-transparent",
                  !sel && !inMonth && "text-slate-400",
                  !sel && inMonth && !isToday && "bg-white",
                )}
              >
                {format(d, "d")}
                {m?.rate != null ? (
                  <span className="block h-1 w-5 overflow-hidden rounded bg-slate-200">
                    <span
                      className={cx("block h-1", TONE_BAR[rateTone(m.rate)])}
                      style={{ width: `${Math.max(8, m.rate * 100)}%` }}
                    />
                  </span>
                ) : m?.count ? (
                  <span className="flex gap-0.5">
                    {Array.from({ length: Math.min(3, m.count) }, (_, k) => (
                      <span
                        key={k}
                        className={cx(
                          "h-[5px] w-[5px] rounded-full",
                          sel ? "bg-white" : "bg-brand",
                        )}
                      />
                    ))}
                  </span>
                ) : (
                  <span className="h-[5px]" />
                )}
              </button>
            );
          })}
        </div>
        <div className="flex justify-center gap-4 pt-1 text-[11px] text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-[5px] w-[5px] rounded-full bg-brand" />
            planned
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1 w-4 rounded bg-emerald-600" />
            done (past days)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded border-2 border-brand" />
            today
          </span>
        </div>
      </Card>
      <DayPanel date={selected} />
      <p className="text-xs leading-5 text-muted">
        Tap an item to change its date or reminder. Icons show how it reminds
        you: <Bell size={12} className="inline" /> notification ·{" "}
        <Volume2 size={12} className="inline" /> loud ·{" "}
        <AlarmClock size={12} className="inline" /> alarm.
      </p>
    </>
  );
}

/** One day: what's on it (today and later), or what happened (past days) */
export function DayPanel({ date }: { date: string }) {
  const data = useData();
  const { openEditor } = useUI();
  const now = new Date();
  const t = today(now);
  const label = `${format(parseISO(date), "EEE d MMM")}${date === t ? " · today" : date === fmt(addDays(now, 1)) ? " · tomorrow" : date === fmt(addDays(now, -1)) ? " · yesterday" : ""}`;

  if (date < t) {
    const p = pastDay(date, data.events, data.items, data.progress);
    return (
      <>
        <section className="flex items-center gap-4 rounded-2xl bg-brand-dark p-4 text-white">
          {p.rate != null ? (
            <span
              className="grid h-16 w-16 flex-none place-items-center rounded-full"
              style={{
                background: `conic-gradient(#5EE0B5 0 ${p.rate * 100}%, rgba(255,255,255,0.18) ${p.rate * 100}% 100%)`,
              }}
            >
              <span className="grid h-[50px] w-[50px] place-items-center rounded-full bg-brand-dark text-[15px] font-bold">
                {Math.round(p.rate * 100)}%
              </span>
            </span>
          ) : null}
          <span className="flex flex-col gap-1">
            <span className="text-base font-bold">{label}</span>
            <span className="text-[13px] text-indigo-100">
              {p.rate != null
                ? `${p.done.length} of ${p.done.length + p.missed.length} done · `
                : "Nothing recorded · "}
              Planned: {p.planned ? "yes" : "no"} · Review:{" "}
              {p.reviewed ? "yes" : "no"}
            </span>
          </span>
        </section>
        {p.done.length > 0 && (
          <Card className="flex flex-col px-3.5 py-2">
            <Overline className="py-1.5 text-brand-dark">
              Done · {p.done.length}
            </Overline>
            {p.done.map((e) => (
              <div
                key={e.key}
                className="flex min-h-12 flex-col justify-center border-t border-slate-100 py-1.5"
              >
                <span className="text-sm text-slate-500 line-through">
                  {e.title}
                </span>
                <span className="text-xs text-muted">{e.sub}</span>
              </div>
            ))}
          </Card>
        )}
        {p.missed.length > 0 && (
          <Card className="flex flex-col px-3.5 py-2">
            <Overline className="py-1.5 text-rose-700">
              Missed · {p.missed.length}
            </Overline>
            {p.missed.map((e) => (
              <div
                key={e.key}
                className="flex min-h-12 flex-col justify-center border-t border-slate-100 py-1.5"
              >
                <span className="text-sm">{e.title}</span>
                <span className="text-xs text-rose-700">{e.sub}</span>
              </div>
            ))}
          </Card>
        )}
        {p.rate == null && (
          <Card className="p-4 text-sm text-muted">
            Nothing was finished or reviewed on this day. Items count here once
            you tick them off or go through the evening review.
          </Card>
        )}
      </>
    );
  }

  const entries = entriesOn(date, data, now);
  const counts = {
    items: entries.filter((e) => e.kind === "item").length,
    habits: entries.filter((e) => e.kind === "habit").length,
    talk: entries.filter((e) => e.kind === "talk").length,
  };
  const addHere = () =>
    openEditor({
      draft: {
        title: "",
        due: date,
        horizon:
          date === t
            ? "today"
            : date === fmt(addDays(now, 1))
              ? "tomorrow"
              : "week",
      },
    });

  return (
    <Card className="flex flex-col px-3.5 py-2">
      <div className="flex items-center justify-between py-1.5">
        <Overline className="text-brand-dark">{label}</Overline>
        <button
          onClick={addHere}
          className="flex min-h-9 items-center gap-1 text-[13px] font-semibold text-brand"
        >
          <Plus size={15} /> Add to this day
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5 pb-2">
        <Pill tone="brand">
          {counts.items} item{counts.items === 1 ? "" : "s"}
        </Pill>
        <Pill tone="dark">
          {counts.habits} habit{counts.habits === 1 ? "" : "s"}
        </Pill>
        {counts.talk > 0 && (
          <Pill tone="amber">
            {counts.talk} call{counts.talk === 1 ? "" : "s"}
          </Pill>
        )}
      </div>
      {entries.map((e) => (
        <EntryRow key={e.key} e={e} date={date} />
      ))}
    </Card>
  );
}

function Pill({
  tone,
  children,
}: {
  tone: "brand" | "dark" | "amber";
  children: React.ReactNode;
}) {
  const c = {
    brand: "bg-brand-soft text-brand",
    dark: "bg-slate-100 text-brand-dark",
    amber: "bg-amber-50 text-amber-800",
  }[tone];
  return (
    <span
      className={cx("rounded-full px-2 py-0.5 text-[11px] font-semibold", c)}
    >
      {children}
    </span>
  );
}

function EntryRow({ e, date }: { e: DayEntry; date: string }) {
  const { toggleDone, checkIn } = useStore();
  const { openEditor } = useUI();
  const t = today();
  const canTick = !!e.item && (e.kind === "item" || date === t);
  const tick = () => {
    if (!e.item) return;
    if (e.kind === "habit" || e.kind === "talk") void checkIn(e.item.id, date);
    else void toggleDone(e.item.id);
  };
  const open = () => {
    if (e.item) openEditor({ id: e.item.id });
    else window.location.hash = e.kind === "plan" ? "#/plan" : "#/review";
  };
  return (
    <div className="flex min-h-13 items-center gap-3 border-t border-slate-100 py-1.5">
      {canTick ? (
        <CheckButton
          checked={e.done}
          onClick={tick}
          round={e.kind !== "item"}
          label={e.done ? `Mark ${e.title} not done` : `Mark ${e.title} done`}
        />
      ) : (
        <span
          className={cx(
            "grid h-7 w-7 flex-none place-items-center rounded-full text-[11px] font-bold",
            e.done
              ? "bg-emerald-600 text-white"
              : "bg-slate-100 text-slate-500",
          )}
        >
          {e.done
            ? "✓"
            : e.kind === "plan"
              ? "P"
              : e.kind === "review"
                ? "R"
                : "·"}
        </span>
      )}
      <button
        onClick={open}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={cx(
              "truncate text-sm",
              e.done && "text-slate-500 line-through",
            )}
          >
            {e.title}
          </span>
          <span className="truncate text-xs text-muted">{e.sub}</span>
        </span>
        {e.time && (
          <span className="flex flex-none items-center gap-1 text-xs font-semibold text-brand-dark">
            <AlertIcon mode={e.alert} size={13} />
            {time12(e.time)}
          </span>
        )}
      </button>
    </div>
  );
}

/** Today: Mon–Sun of this week */
export function WeekStrip() {
  const data = useData();
  const now = new Date();
  const t = today(now);
  const start = startOfWeek(now, { weekStartsOn: 1 });
  const days = Array.from({ length: 7 }, (_, k) => addDays(start, k));
  let done = 0;
  let total = 0;
  const cells = days.map((d) => {
    const ds = fmt(d);
    if (ds < t) {
      const p = pastDay(ds, data.events, data.items, data.progress);
      done += p.done.length;
      total += p.done.length + p.missed.length;
      return { ds, d, rate: p.rate, count: 0, todayDone: 0, todayTotal: 0 };
    }
    const es = entriesOn(ds, data, now).filter(
      (e) => e.kind !== "plan" && e.kind !== "review",
    );
    if (ds === t) {
      const dn = es.filter((e) => e.done).length;
      done += dn;
      total += es.length;
      return {
        ds,
        d,
        rate: null,
        count: es.length,
        todayDone: dn,
        todayTotal: es.length,
      };
    }
    return { ds, d, rate: null, count: es.length, todayDone: 0, todayTotal: 0 };
  });
  return (
    <section aria-label="This week" className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Overline className="text-brand-dark">
          This week
          {total ? ` · ${Math.round((done / total) * 100)}% so far` : ""}
        </Overline>
        <a
          href={href({ name: "lists", view: "calendar" })}
          className="flex min-h-9 items-center text-[13px] font-semibold text-brand"
        >
          Calendar <ChevronRight size={15} />
        </a>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((c) => {
          const isToday = c.ds === t;
          return (
            <a
              key={c.ds}
              href={href({ name: "lists", view: "calendar", date: c.ds })}
              aria-label={`${niceDate(c.ds, now)}${c.rate != null ? `, ${Math.round(c.rate * 100)}% done` : c.count ? `, ${c.count} planned` : ""}`}
              className={cx(
                "flex h-[66px] flex-col items-center justify-center gap-0.5 rounded-2xl",
                isToday ? "bg-brand text-white" : "bg-white",
              )}
            >
              <span
                className={cx(
                  "text-[11px] font-semibold",
                  isToday ? "text-indigo-100" : "text-muted",
                )}
              >
                {format(c.d, "EEE")}
              </span>
              <span className="text-base font-bold">{format(c.d, "d")}</span>
              {c.rate != null ? (
                <span
                  className={cx(
                    "text-[10px] font-bold",
                    TONE_TEXT[rateTone(c.rate)],
                  )}
                >
                  {Math.round(c.rate * 100)}%
                </span>
              ) : isToday ? (
                <span className="text-[10px] font-bold">
                  {c.todayTotal ? `${c.todayDone}/${c.todayTotal}` : "–"}
                </span>
              ) : c.count ? (
                <span className="flex gap-0.5">
                  {Array.from({ length: Math.min(3, c.count) }, (_, k) => (
                    <span
                      key={k}
                      className="h-[5px] w-[5px] rounded-full bg-brand"
                    />
                  ))}
                </span>
              ) : (
                <span className="h-[5px]" />
              )}
            </a>
          );
        })}
      </div>
    </section>
  );
}
