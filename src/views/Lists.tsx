import { ChevronRight, Inbox, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { MonthCalendar } from "../components/Calendar";
import { ItemRow } from "../components/ItemRow";
import { Card, Overline, cx } from "../components/ui";
import { AREAS, AREA_STYLES, listsOfArea } from "../config";
import {
  BUCKET_LABEL,
  bucketOf,
  isRepeating,
  isStale,
  type Bucket,
} from "../lib/logic";
import { href, type Route } from "../lib/router";
import { useStore } from "../store";
import type { Item } from "../types";

const ORDER: Bucket[] = [
  "inbox",
  "overdue",
  "today",
  "tomorrow",
  "week",
  "month",
  "long",
  "undecided",
];

export function Lists({ route }: { route: Extract<Route, { name: "lists" }> }) {
  const { items, settings } = useStore();
  const [q, setQ] = useState("");
  const open = items.filter((i) => i.status === "open");
  const query = q.trim().toLowerCase();
  const results = query
    ? items.filter(
        (i) =>
          i.status !== "dropped" &&
          [i.title, i.note, i.nextStep].some((f) =>
            f?.toLowerCase().includes(query),
          ),
      )
    : [];

  const areas = [
    ...AREAS.filter((a) => settings.areas.includes(a.id)),
    ...AREAS.filter((a) => !settings.areas.includes(a.id)),
  ];

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-5 pb-32 pt-6">
      <h1 className="font-display text-[28px] font-semibold leading-tight">
        Lists
      </h1>
      <div
        role="tablist"
        className="grid grid-cols-3 gap-1 rounded-xl bg-slate-200/70 p-1"
      >
        {(["list", "time", "calendar"] as const).map((v) => (
          <a
            key={v}
            role="tab"
            aria-selected={route.view === v}
            href={href({ name: "lists", view: v })}
            className={cx(
              "grid min-h-10 place-items-center rounded-lg text-sm",
              route.view === v
                ? "bg-white font-bold shadow-sm"
                : "font-medium text-slate-600",
            )}
          >
            {v === "list" ? "By list" : v === "time" ? "By time" : "Calendar"}
          </a>
        ))}
      </div>
      {route.view !== "calendar" && (
        <label className="flex h-12 items-center gap-2 rounded-xl border border-line bg-white px-3">
          <Search size={18} className="text-muted" aria-hidden="true" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search titles and notes"
            aria-label="Search everything"
            className="h-full flex-1 bg-transparent text-[15px] outline-none"
          />
        </label>
      )}

      {route.view === "calendar" ? (
        <MonthCalendar key={route.date ?? "now"} initial={route.date} />
      ) : query ? (
        <section className="flex flex-col gap-2">
          <Overline>
            {results.length} result{results.length === 1 ? "" : "s"}
          </Overline>
          {results.map((i) => (
            <ItemRow key={i.id} item={i} />
          ))}
        </section>
      ) : route.view === "list" ? (
        <>
          {open.some((i) => i.listId === "inbox") && (
            <a
              href={href({ name: "list", id: "inbox" })}
              className="flex items-center gap-3 rounded-2xl border border-dashed border-indigo-300 bg-white p-3.5"
            >
              <Inbox size={20} className="text-brand" />
              <span className="flex-1 text-[15px] font-semibold">
                Inbox · {open.filter((i) => i.listId === "inbox").length} to
                sort
              </span>
              <ChevronRight size={18} className="text-muted" />
            </a>
          )}
          {areas.map((a) => {
            const st = AREA_STYLES[a.color];
            const n = open.filter((i) =>
              listsOfArea(a.id).some((l) => l.id === i.listId),
            ).length;
            return (
              <Card key={a.id} className="flex flex-col gap-2.5 p-3.5">
                <div className="flex items-center gap-2">
                  <span className={cx("h-2.5 w-2.5 rounded-full", st.dot)} />
                  <h2 className="text-[15px] font-bold">{a.name}</h2>
                  <span className="ml-auto text-xs text-muted">{n} open</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {listsOfArea(a.id).map((l) => (
                    <a
                      key={l.id}
                      href={
                        l.kind === "habit"
                          ? href({ name: "habits" })
                          : href({ name: "list", id: l.id })
                      }
                      className={cx(
                        "flex min-h-9 items-center rounded-xl px-2.5 text-[13px] font-semibold",
                        st.chip,
                      )}
                    >
                      {l.name} · {open.filter((i) => i.listId === l.id).length}
                    </a>
                  ))}
                </div>
              </Card>
            );
          })}
        </>
      ) : (
        <ByTime items={items} staleDays={settings.staleDays} />
      )}
    </main>
  );
}

function ByTime({ items, staleDays }: { items: Item[]; staleDays: number }) {
  const now = new Date();
  const groups = useMemo(() => {
    const g = new Map<Bucket, Item[]>();
    for (const i of items) {
      const b = bucketOf(i, now);
      if (!b) continue;
      g.set(b, [...(g.get(b) ?? []), i]);
    }
    for (const [k, v] of g)
      g.set(
        k,
        v.sort(
          (a, b) =>
            (a.due ?? "9999").localeCompare(b.due ?? "9999") ||
            a.createdAt.localeCompare(b.createdAt),
        ),
      );
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);
  const stale = items.filter(
    (i) => isStale(i, staleDays, now) && !isRepeating(i),
  );

  if (![...groups.values()].some((v) => v.length)) {
    return (
      <Card className="p-5 text-sm text-muted">
        Nothing open. Tap + to capture what's on your mind.
      </Card>
    );
  }

  return (
    <>
      {stale.length > 0 && (
        <a
          href={href({ name: "decide" })}
          className="flex items-center gap-3 rounded-2xl bg-orange-50 p-3.5 text-orange-950"
        >
          <span className="flex flex-1 flex-col">
            <span className="text-[15px] font-semibold">
              {stale.length} {stale.length === 1 ? "item needs" : "items need"}{" "}
              a decision
            </span>
            <span className="text-[13px]">
              Waiting {staleDays}+ days or moved 3+ times. Decide once and feel
              lighter.
            </span>
          </span>
          <ChevronRight size={18} />
        </a>
      )}
      {ORDER.map((b) => {
        const list = groups.get(b) ?? [];
        if (!list.length) return null;
        return (
          <section
            key={b}
            className="flex flex-col rounded-2xl bg-white px-1.5 py-2"
          >
            <div className="flex items-center justify-between px-2 pb-1">
              <Overline
                className={
                  b === "overdue"
                    ? "text-rose-700"
                    : b === "inbox"
                      ? "text-indigo-800"
                      : undefined
                }
              >
                {BUCKET_LABEL[b]} · {list.length}
              </Overline>
              {b === "inbox" && (
                <span className="text-xs text-muted">
                  Tap one to give it a list
                </span>
              )}
            </div>
            {list.map((i) => (
              <div
                key={i.id}
                className="border-t border-slate-100 first:border-0"
              >
                <ItemRow item={i} flat />
              </div>
            ))}
          </section>
        );
      })}
    </>
  );
}
