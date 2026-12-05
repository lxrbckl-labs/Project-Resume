/**
 * Activity on the shared resumes, a week at a time: each day is a rectangle, hotter the more the
 * resumes were viewed, and beside it the same views as a dated list. A viewer is the share link a
 * view came through (a link is named for the person or company it was sent to).
 */
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, ChevronLeft, ChevronRight, Eye } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { fullDateTime, plural } from "@/app/format";
import CountUp from "@/components/bits/CountUp";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

/** How far back the server is asked for, and so how far back the arrows go. */
const HISTORY_DAYS = 365;
/** Badges that fit in a day before the rest fold into "+N more". */
const MAX_BADGES = 4;
const MAX_BACK = Math.floor(HISTORY_DAYS / 7) - 1;

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const shortDay = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const longDay = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "short",
  day: "numeric",
});
const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

/** One hue, light to strong: the fill for a day by how busy it was against the week's busiest. */
const HEAT = [
  "bg-muted/60 text-muted-foreground",
  "bg-brand/25 text-foreground",
  "bg-brand/50 text-foreground",
  "bg-brand/75 text-background",
  "bg-brand text-background",
] as const;

export function ViewsChart() {
  /** Whole weeks back from the current one. */
  const [back, setBack] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  /** Which way the last move went, so the new week slides in from that side. */
  const [slide, setSlide] = useState<"earlier" | "later" | null>(null);

  const stats = useQuery({
    queryKey: ["share-views", HISTORY_DAYS],
    queryFn: () => api.shares.stats(HISTORY_DAYS),
    refetchInterval: 60_000,
  });

  const model = useMemo(() => {
    const data = stats.data;
    if (!data) return null;
    const names = new Map(data.links.map((link) => [link.id, link]));

    // The week runs Sunday to Saturday.
    const today = new Date();
    const todayKey = dayKey(today);
    const days: Array<{
      key: string;
      date: Date;
      future: boolean;
      views: Array<{ linkId: string; at: string }>;
    }> = [];
    const index = new Map<string, number>();
    for (let day = 0; day < 7; day++) {
      const date = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - today.getDay() - back * 7 + day,
      );
      const key = dayKey(date);
      index.set(key, days.length);
      days.push({ key, date, future: key > todayKey, views: [] });
    }
    for (const view of data.views) {
      const at = index.get(dayKey(new Date(view.viewedAt)));
      if (at !== undefined) days[at]?.views.push({ linkId: view.linkId, at: view.viewedAt });
    }
    const busiest = Math.max(...days.map((day) => day.views.length), 0);
    const total = days.reduce((sum, day) => sum + day.views.length, 0);
    const first = days[0]?.date ?? today;
    const last = days[days.length - 1]?.date ?? today;
    const when =
      back === 0
        ? "this week"
        : back === 1
          ? "last week"
          : `${shortDay.format(first)} – ${shortDay.format(last)}`;
    return { names, days, busiest, total, when, todayKey, links: data.links };
  }, [stats.data, back]);

  if (stats.isPending || !model) {
    return stats.isError ? null : <Skeleton className="h-64 rounded-xl" />;
  }
  // Nothing has ever been shared: the heatmap would be an empty box.
  if (model.links.length === 0) return null;

  const { days, names, busiest, total, when, todayKey } = model;
  // The list shows one day: the one clicked, else the latest day that week with any activity
  // (today, when today has some), else today or the week's last day.
  const shownDay =
    days.find((day) => day.key === picked) ??
    days.findLast((day) => day.views.length > 0) ??
    days.find((day) => day.key === todayKey) ??
    days[days.length - 1];
  const heat = (count: number) =>
    count === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((count / busiest) * 4)));
  const listed = (shownDay?.views ?? []).slice().sort((a, b) => b.at.localeCompare(a.at));
  const move = (to: number) => {
    const next = Math.min(MAX_BACK, Math.max(0, to));
    if (next === back) return;
    setSlide(next > back ? "earlier" : "later");
    setBack(next);
    setPicked(null);
  };

  return (
    <section
      aria-label="Resume views by day"
      className="grid gap-4 rounded-xl border bg-card p-4 shadow-xs lg:grid-cols-[minmax(0,1fr)_16rem]"
    >
      <div className="flex min-w-0 flex-col gap-3">
        {/* The tally for the week, then the week arrows at the far end, by the divider. */}
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex min-w-0 items-baseline gap-2">
            {/* Counts up from zero each time the week (or its total) changes. */}
            <CountUp
              key={`${back}-${total}`}
              to={total}
              duration={0.7}
              trigger="load"
              className="font-heading text-3xl font-semibold tracking-tight tabular-nums"
            />
            <span className="truncate text-sm text-muted-foreground">
              {total === 1 ? "view" : "views"} {when}
            </span>
          </h2>
          <div className="flex shrink-0 items-center gap-0.5 rounded-lg border bg-background p-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-7"
              aria-label="Previous week"
              disabled={back >= MAX_BACK}
              onClick={() => move(back + 1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-7"
              aria-label="Next week"
              disabled={back === 0}
              onClick={() => move(back - 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>

        {/* The heatmap: seven rectangles, Sunday first. Click a day to list its activity. */}
        {/* Keyed by week, so each move mounts a new grid that slides in: an earlier week from the
            left, a later one from the right. The wrapper clips the slide (and leaves room for the
            outline on the chosen day). */}
        <div className="-m-1 overflow-hidden p-1">
          <div
            key={back}
            className={cn(
              "grid h-48 grid-cols-7 grid-rows-[auto_minmax(0,1fr)] gap-1",
              slide && "animate-in duration-300 ease-out fade-in motion-reduce:animate-none",
              slide === "earlier" && "slide-in-from-left-16",
              slide === "later" && "slide-in-from-right-16",
            )}
          >
            {days.map((day) => (
              <span
                key={day.key}
                aria-hidden="true"
                className="px-1 text-[0.6875rem] leading-none text-muted-foreground"
              >
                {weekday.format(day.date)}
              </span>
            ))}
            {days.map((day) => {
              const count = day.views.length;
              const chosen = day.key === shownDay?.key;
              const perViewer = new Map<string, number>();
              for (const view of day.views)
                perViewer.set(view.linkId, (perViewer.get(view.linkId) ?? 0) + 1);
              const badges = [...perViewer.entries()]
                .map(([id, n]) => ({ id, count: n, name: names.get(id)?.name ?? "A removed link" }))
                .sort((a, b) => b.count - a.count);
              return (
                <button
                  key={day.key}
                  type="button"
                  disabled={day.future}
                  aria-pressed={chosen}
                  aria-label={`${longDay.format(day.date)}: ${plural(count, "view")}`}
                  title={`${longDay.format(day.date)}: ${plural(count, "view")}`}
                  onClick={() => setPicked(day.key)}
                  className={cn(
                    "flex min-h-0 min-w-0 flex-col justify-between overflow-hidden rounded-md px-2 py-1.5 text-left outline-none transition-[background-color,box-shadow,opacity] duration-300 focus-visible:ring-2 focus-visible:ring-ring/60",
                    day.future
                      ? "bg-transparent text-muted-foreground/50 ring-1 ring-border/60 ring-inset"
                      : HEAT[heat(count)],
                    !day.future && "hover:ring-2 hover:ring-foreground/30",
                    chosen && "ring-2 ring-foreground",
                  )}
                >
                  <span className="flex items-center gap-1 text-[0.6875rem] leading-none">
                    {day.date.getDate() === 1 || day.key === days[0]?.key
                      ? shortDay.format(day.date)
                      : day.date.getDate()}
                    {day.key === todayKey ? (
                      <span className="rounded-full bg-current/15 px-1 py-px text-[0.625rem]">
                        Today
                      </span>
                    ) : null}
                  </span>
                  {/* What happened that day, as small badges: one per viewer, busiest first. */}
                  <span className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden py-1.5">
                    {badges.slice(0, MAX_BADGES).map((badge) => (
                      <span
                        key={badge.id}
                        className="flex h-[1.125rem] min-w-0 shrink-0 items-center gap-1 rounded-sm bg-current/10 px-1 text-[0.6875rem] leading-none"
                      >
                        <Eye className="size-2.5 shrink-0 opacity-70" aria-hidden="true" />
                        <span className="truncate">{badge.name}</span>
                        {badge.count > 1 ? (
                          <span className="ml-auto shrink-0 tabular-nums opacity-70">
                            {badge.count}
                          </span>
                        ) : null}
                      </span>
                    ))}
                    {badges.length > MAX_BADGES ? (
                      <span className="px-1 text-[0.625rem] leading-none opacity-70">
                        +{badges.length - MAX_BADGES} more
                      </span>
                    ) : null}
                  </span>
                  {count > 0 ? (
                    <span className="font-heading text-2xl leading-none font-semibold tabular-nums">
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* On a wide screen the list takes the heatmap's height and scrolls inside it. */}
      {/* The divider runs the card's full height: the column cancels the card's padding. */}
      <div className="relative min-w-0 lg:-my-4 lg:border-l">
        <div className="flex min-w-0 flex-col gap-1 lg:absolute lg:inset-y-4 lg:right-0 lg:left-4">
          {/* The outlined day is the one listed; each row's icon says what kind of activity. */}
          <h3 className="pb-1 text-sm font-medium text-muted-foreground">My Activity</h3>
          {/* A day with nothing is left blank. The key restarts the rows' entrance per day. */}
          {listed.length === 0 ? null : (
            <ol
              key={shownDay?.key}
              className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto [scrollbar-width:none] max-lg:max-h-56 [&::-webkit-scrollbar]:hidden"
            >
              {listed.map((view, at) => {
                const link = names.get(view.linkId);
                const viewed = new Date(view.at);
                return (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: two views can share a link and a second
                    key={`${view.linkId}-${view.at}-${at}`}
                    className="group/row flex animate-in items-center gap-2.5 border-b py-1.5 duration-300 ease-out fade-in slide-in-from-right-3 last:border-b-0 motion-reduce:animate-none"
                    // Each row follows the one above it by a beat.
                    style={{
                      animationDelay: `${Math.min(at, 12) * 45}ms`,
                      animationFillMode: "backwards",
                    }}
                    title={`Viewed ${fullDateTime(view.at)}`}
                  >
                    <span
                      className="grid size-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"
                      aria-hidden="true"
                    >
                      <Eye className="size-3.5" />
                    </span>
                    <span className="sr-only">Viewed by </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">
                        {link?.name ?? "A removed link"}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {link?.resumeTitle ?? "A resume"}
                      </span>
                    </span>
                    {/* While the row is hovered or holds focus the time slides aside and fades, and
                        the open button eases in over the same spot. Touch screens have no hover,
                        so there both show. */}
                    <span className="relative flex shrink-0 items-center gap-2">
                      <time
                        dateTime={view.at}
                        className={cn(
                          "text-xs text-muted-foreground tabular-nums transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none",
                          link &&
                            "group-focus-within/row:-translate-x-1.5 group-focus-within/row:opacity-0 group-hover/row:-translate-x-1.5 group-hover/row:opacity-0 [@media(hover:none)]:translate-x-0! [@media(hover:none)]:opacity-100!",
                        )}
                      >
                        {clock.format(viewed)}
                      </time>
                      {link ? (
                        <Button
                          asChild
                          variant="outline"
                          size="icon-sm"
                          className="pointer-events-none absolute right-0 size-7 translate-x-1.5 scale-90 opacity-0 transition-[opacity,transform,background-color] duration-200 ease-out group-focus-within/row:pointer-events-auto group-focus-within/row:translate-x-0 group-focus-within/row:scale-100 group-focus-within/row:opacity-100 group-hover/row:pointer-events-auto group-hover/row:translate-x-0 group-hover/row:scale-100 group-hover/row:opacity-100 motion-reduce:transition-none [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:static [@media(hover:none)]:translate-x-0 [@media(hover:none)]:scale-100 [@media(hover:none)]:opacity-100"
                        >
                          <Link
                            to={`/resumes/${link.resumeId}`}
                            aria-label={`Open ${link.resumeTitle}`}
                            title={`Open ${link.resumeTitle}`}
                          >
                            <ArrowUpRight aria-hidden="true" />
                          </Link>
                        </Button>
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}
