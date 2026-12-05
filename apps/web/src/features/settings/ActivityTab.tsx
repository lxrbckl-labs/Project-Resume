import type { AuditEntry } from "@resume/schema";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  BookOpenText,
  Bot,
  FileText,
  Folder,
  History,
  KeyRound,
  Link2,
  ListChecks,
  LogIn,
  RotateCw,
  Search,
  User,
} from "lucide-react";
import { useState } from "react";
import { fullDateTime, timeAgo } from "@/app/format";
import { EmptyState, ErrorState } from "@/components/blocks/States";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { api } from "@/lib/api";

type Who = "all" | "agent" | "user";

const PAGE = 40;

const TARGET_ICONS: Record<AuditEntry["targetType"], typeof FileText> = {
  resume: FileText,
  kb_entry: BookOpenText,
  kb_folder: Folder,
  instruction: ListChecks,
  share: Link2,
  token: KeyRound,
  session: LogIn,
};

const dayFormat = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
});

function dayLabel(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return dayFormat.format(date);
}

/** The audit log: what you and your agents did, newest first. */
export function ActivityTab() {
  const [who, setWho] = useState<Who>("all");
  const [search, setSearch] = useState("");

  const log = useInfiniteQuery({
    queryKey: ["audit", who],
    queryFn: ({ pageParam }) => api.audit.list({ actor: who, limit: PAGE, before: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next ?? undefined,
  });

  const loaded = log.data?.pages.flatMap((page) => page.entries) ?? [];
  const needle = search.trim().toLowerCase();
  const entries = needle
    ? loaded.filter((entry) =>
        `${entry.summary} ${entry.actor.label} ${entry.action}`.toLowerCase().includes(needle),
      )
    : loaded;
  // Group by calendar day, keeping the order the server gave.
  const days: Array<{ label: string; entries: AuditEntry[] }> = [];
  for (const entry of entries) {
    const label = dayLabel(entry.at);
    const last = days[days.length - 1];
    if (last && last.label === label) last.entries.push(entry);
    else days.push({ label, entries: [entry] });
  }

  return (
    <section className="grid gap-4" aria-labelledby="activity-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 id="activity-heading" className="font-heading text-base font-medium">
            Activity
          </h2>
          <p className="max-w-xl text-sm text-muted-foreground">
            Every change, and who made it. Nothing here can be edited.
          </p>
        </div>
      </div>

      {/* One box of a fixed height: a bar to search and filter, and the log scrolling under it. */}
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center gap-1 border-b p-1">
          <label className="flex h-7 min-w-0 flex-1 items-center gap-2 px-2 text-muted-foreground">
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search activity"
              aria-label="Search activity"
              className="h-7 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
          </label>
          <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
          <ToggleGroup
            type="single"
            size="sm"
            value={who}
            aria-label="Whose activity to show"
            onValueChange={(value) => (value ? setWho(value as Who) : undefined)}
          >
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="agent">
              <Bot />
              <span className="max-sm:sr-only">Agents</span>
            </ToggleGroupItem>
            <ToggleGroupItem value="user">
              <User />
              <span className="max-sm:sr-only">You</span>
            </ToggleGroupItem>
          </ToggleGroup>
          <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Refresh the activity log"
            disabled={log.isFetching}
            onClick={() => log.refetch()}
          >
            {log.isFetching && !log.isFetchingNextPage ? <Spinner /> : <RotateCw />}
          </Button>
        </div>
        <div className="h-80 overflow-y-auto overscroll-contain">
          {log.isPending ? (
            <div className="divide-y" aria-busy="true">
              {["a", "b", "c", "d", "e"].map((key) => (
                <div key={key} className="flex items-center gap-3 p-4">
                  <Skeleton className="size-8 rounded-lg" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-3/5" />
                    <Skeleton className="h-3 w-1/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : log.isError ? (
            <ErrorState
              error={log.error}
              title="The activity log could not be loaded"
              onRetry={() => log.refetch()}
            />
          ) : entries.length === 0 && needle ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              Nothing in the loaded activity matches “{search.trim()}”.
              {log.hasNextPage ? " Older entries are not loaded yet." : ""}
            </p>
          ) : entries.length === 0 ? (
            <EmptyState
              icon={<History />}
              title={who === "agent" ? "No agent activity yet" : "Nothing has happened yet"}
              description={
                who === "agent"
                  ? "When an agent reads or changes something through MCP, it shows up here."
                  : "Changes to resumes, the knowledge base, instructions and tokens show up here."
              }
            />
          ) : (
            <div className="grid gap-3 pb-3">
              {days.map((day) => (
                <div key={day.label}>
                  <h3 className="sticky top-0 z-[1] border-b bg-card/95 px-4 py-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase backdrop-blur-sm">
                    {day.label}
                  </h3>
                  <ol className="divide-y">
                    {day.entries.map((entry) => {
                      const Icon = TARGET_ICONS[entry.targetType] ?? History;
                      const agent = entry.actor.type === "agent";
                      return (
                        <li
                          key={entry.id}
                          className="flex animate-in items-start gap-3 px-4 py-2.5 duration-300 fade-in slide-in-from-bottom-1 motion-reduce:animate-none"
                        >
                          <span
                            className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"
                            aria-hidden="true"
                          >
                            <Icon className="size-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm text-pretty">{entry.summary}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                              {agent ? (
                                <Badge className="bg-brand/10 text-brand">
                                  <Bot aria-hidden="true" />
                                  <span className="sr-only">Agent: </span>
                                  {entry.actor.label}
                                </Badge>
                              ) : (
                                <Badge variant="outline">
                                  <User aria-hidden="true" />
                                  {entry.actor.label}
                                </Badge>
                              )}
                              <time dateTime={entry.at} title={fullDateTime(entry.at)}>
                                {timeAgo(entry.at)}
                              </time>
                              <span className="font-mono text-[0.6875rem] max-sm:hidden">
                                {entry.action}
                              </span>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ))}
              {log.hasNextPage ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="mx-auto"
                  disabled={log.isFetchingNextPage}
                  onClick={() => log.fetchNextPage()}
                >
                  {log.isFetchingNextPage ? <Spinner data-icon="inline-start" /> : null}
                  Load more
                </Button>
              ) : (
                <p className="text-center text-xs text-muted-foreground">
                  {needle ? "No more matches." : "That is everything."} {entries.length}{" "}
                  {entries.length === 1 ? "entry" : "entries"}.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
