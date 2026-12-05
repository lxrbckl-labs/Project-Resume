/**
 * The Guide: the user manual as one long page. The content is data (guide-content.tsx); this file
 * draws it, filters it by the search, and keeps the "On this page" list in step with the scroll.
 */
import { Info, Lightbulb, Route, Search, SearchX, X } from "lucide-react";
import { Fragment, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router";
import { PageAside } from "@/app/page-aside";
import { PageHeader } from "@/components/blocks/PageHeader";
import { EmptyState } from "@/components/blocks/States";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { startTour, tourActive } from "@/features/tour/tour-store";
import { cn } from "@/lib/utils";
import { GUIDE, type GuideBlock, type GuideSection, type GuideSubsection } from "./guide-content";

const scroller = () => document.querySelector<HTMLElement>("[data-app-scroller]");

/* ---- Text: inline marks, plain text for the search, highlighting ---- */

const INLINE = /(\[\[.+?\]\]|`[^`]+`)/g;

/** The text without its inline marks: what the search looks in. */
const plain = (text: string) => text.replace(/\[\[(.+?)\]\]/g, "$1").replace(/`/g, "");

function blockText(block: GuideBlock): string {
  switch (block.type) {
    case "p":
    case "tip":
    case "note":
    case "code":
      return plain(block.text);
    case "steps":
    case "list":
      return block.items.map(plain).join(" ");
    case "where":
      return block.rows.map((row) => `${plain(row.label)} ${plain(row.text)}`).join(" ");
  }
}

/** What each subsection says, lower-cased, by its ID: its section's title, its own, its body. */
const HAYSTACK = new Map<string, string>(
  GUIDE.flatMap((section) =>
    section.subsections.map((sub): [string, string] => [
      sub.id,
      [section.title, sub.title, ...sub.blocks.map(blockText)].join(" ").toLowerCase(),
    ]),
  ),
);

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Wrap each occurrence of the search words in <mark>. */
function highlight(text: string, words: string[]): ReactNode {
  if (words.length === 0 || text === "") return text;
  const pattern = new RegExp(
    `(${[...words]
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp)
      .join("|")})`,
    "gi",
  );
  const parts = text.split(pattern);
  if (parts.length === 1) return text;
  return parts.map((part, at) =>
    at % 2 === 1 ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: pieces of one fixed string, in order
      <mark key={at} className="rounded-[3px] bg-brand/25 text-foreground">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

/** Text with its inline marks drawn: on-screen names as chips, technical names as code. */
function Rich({ text, words }: { text: string; words: string[] }) {
  return (
    <>
      {text.split(INLINE).map((part, at) => {
        const key = `${at}:${part}`;
        if (part.startsWith("[[") && part.endsWith("]]")) {
          return (
            <span
              key={key}
              data-guide-chip
              className="rounded-md border bg-muted/60 box-decoration-clone px-1.5 py-px text-[0.8125rem] font-medium text-foreground"
            >
              {highlight(part.slice(2, -2), words)}
            </span>
          );
        }
        if (part.length > 1 && part.startsWith("`") && part.endsWith("`")) {
          return (
            <code
              key={key}
              className="rounded bg-muted px-1 py-px font-mono text-[0.8125rem] break-words text-foreground"
            >
              {highlight(part.slice(1, -1), words)}
            </code>
          );
        }
        return <Fragment key={key}>{highlight(part, words)}</Fragment>;
      })}
    </>
  );
}

/* ---- Blocks ---- */

function Callout({ kind, text, words }: { kind: "tip" | "note"; text: string; words: string[] }) {
  const Icon = kind === "tip" ? Lightbulb : Info;
  return (
    <div className="flex gap-3 rounded-xl border bg-muted/40 px-3.5 py-3 text-sm/relaxed">
      <Icon
        aria-hidden="true"
        className={cn(
          "mt-0.5 size-4 shrink-0",
          kind === "tip" ? "text-brand" : "text-muted-foreground",
        )}
      />
      <p className="min-w-0 text-foreground/85">
        <span className="font-medium text-foreground">{kind === "tip" ? "Tip. " : "Note. "}</span>
        <Rich text={text} words={words} />
      </p>
    </div>
  );
}

function Block({ block, words }: { block: GuideBlock; words: string[] }) {
  switch (block.type) {
    case "p":
      return (
        <p className="text-sm/relaxed text-pretty text-foreground/85">
          <Rich text={block.text} words={words} />
        </p>
      );
    case "steps":
      return (
        <ol className="flex flex-col gap-2.5">
          {block.items.map((item, at) => (
            <li key={item} className="flex gap-3 text-sm/relaxed text-foreground/85">
              <span
                aria-hidden="true"
                className="mt-px grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-medium text-foreground tabular-nums"
              >
                {at + 1}
              </span>
              <span className="min-w-0 pt-px">
                <Rich text={item} words={words} />
              </span>
            </li>
          ))}
        </ol>
      );
    case "list":
      return (
        <ul className="flex flex-col gap-1.5">
          {block.items.map((item) => (
            <li key={item} className="flex gap-3 text-sm/relaxed text-foreground/85">
              <span
                aria-hidden="true"
                className="mt-[0.6rem] ml-2 size-1.5 shrink-0 rounded-full bg-muted-foreground/60"
              />
              <span className="min-w-0">
                <Rich text={item} words={words} />
              </span>
            </li>
          ))}
        </ul>
      );
    case "tip":
    case "note":
      return <Callout kind={block.type} text={block.text} words={words} />;
    case "where":
      return (
        <dl className="divide-y rounded-xl border bg-card">
          {block.rows.map((row) => (
            <div
              key={row.label}
              className="grid gap-x-4 gap-y-0.5 px-4 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)]"
            >
              <dt className="min-w-0 text-sm font-medium break-words">
                {highlight(plain(row.label), words)}
              </dt>
              <dd className="min-w-0 text-sm/relaxed text-muted-foreground">
                <Rich text={row.text} words={words} />
              </dd>
            </div>
          ))}
        </dl>
      );
    case "code":
      return (
        <pre className="rounded-lg border bg-muted/50 px-3 py-2 font-mono text-xs/relaxed break-words whitespace-pre-wrap select-all">
          {highlight(block.text, words)}
        </pre>
      );
  }
}

/* ---- Where you are ---- */

/**
 * Which heading is at the top of the page body as it scrolls. `ids` are the headings in page
 * order. A heading just jumped to stays marked until you scroll yourself: near the bottom of the
 * page several fit on screen at once and the scroll position cannot tell them apart.
 */
function useActiveHeading(ids: string[]): [string | undefined, (id: string) => void] {
  const [active, setActive] = useState<string | undefined>(ids[0]);
  const pinned = useRef<string | null>(null);
  const key = ids.join("|");
  useEffect(() => {
    const box = scroller();
    if (!box) return;
    const list = key === "" ? [] : key.split("|");
    if (pinned.current && !list.includes(pinned.current)) pinned.current = null;
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (pinned.current) {
        setActive(pinned.current);
        return;
      }
      // A heading counts once its top has passed a line a little below the app header.
      const line = box.getBoundingClientRect().top + 120;
      let found = list[0];
      for (const id of list) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= line) found = id;
      }
      // At the very bottom the last heading may never reach the line.
      const scrolled = box.scrollTop > 0;
      if (scrolled && box.scrollTop + box.clientHeight >= box.scrollHeight - 2)
        found = list[list.length - 1];
      setActive(found);
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const release = () => {
      pinned.current = null;
    };
    measure();
    box.addEventListener("scroll", queue, { passive: true });
    box.addEventListener("wheel", release, { passive: true });
    box.addEventListener("touchmove", release, { passive: true });
    window.addEventListener("keydown", release);
    const resized = new ResizeObserver(queue);
    resized.observe(box);
    if (box.firstElementChild) resized.observe(box.firstElementChild);
    return () => {
      box.removeEventListener("scroll", queue);
      box.removeEventListener("wheel", release);
      box.removeEventListener("touchmove", release);
      window.removeEventListener("keydown", release);
      resized.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [key]);
  const pin = useCallback((id: string) => {
    pinned.current = id;
    setActive(id);
  }, []);
  return [active, pin];
}

function goTo(id: string, smooth = true) {
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: smooth && !calm ? "smooth" : "auto", block: "start" });
}

/** The sections for the right sidebar: where you are, and a click jumps there. */
function SectionNav({
  sections,
  activeSection,
  activeHeading,
  onPick,
}: {
  sections: GuideSection[];
  activeSection: string | undefined;
  activeHeading: string | undefined;
  onPick: (id: string) => void;
}) {
  const here = useRef<HTMLButtonElement>(null);
  // Keep the marked section in view when the list is longer than the sidebar.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the marked section changes
  useEffect(() => {
    here.current?.scrollIntoView({ block: "nearest" });
  }, [activeSection]);
  return (
    <nav aria-label="Guide sections" className="flex flex-col">
      <p className="px-2 pt-2 pb-2 text-xs font-medium text-sidebar-foreground/70">On this page</p>
      {sections.length === 0 ? (
        <p className="px-2 text-sm text-sidebar-foreground/70">Nothing matches the search.</p>
      ) : null}
      {sections.map((section) => {
        const current = section.id === activeSection;
        return (
          <Fragment key={section.id}>
            <button
              ref={current ? here : undefined}
              type="button"
              aria-current={current ? "location" : undefined}
              onClick={() => onPick(section.id)}
              className={cn(
                "relative mt-0.5 flex min-h-8 items-center gap-2 rounded-md px-2 py-1 text-left text-sm outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring/50 [&_svg]:size-4 [&_svg]:shrink-0",
                current
                  ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/70",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-brand transition-opacity",
                  current ? "opacity-100" : "opacity-0",
                )}
              />
              <section.icon />
              <span className="min-w-0">{section.title}</span>
            </button>
            {/* Every section's list stays mounted so it can open and close smoothly: the row grows
                from nothing to its own height. A closed one is out of reach of keyboard and
                screen readers. */}
            <div
              inert={!current}
              className={cn(
                "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
                current ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
              )}
            >
              <div className="ml-4 flex min-h-0 flex-col overflow-hidden border-l pl-2">
                {section.subsections.map((sub) => {
                  const at = sub.id === activeHeading;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      aria-current={at ? "location" : undefined}
                      onClick={() => onPick(sub.id)}
                      className={cn(
                        "rounded-md px-2 py-1 text-left text-[0.8125rem]/snug last:mb-1 outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring/50",
                        at ? "font-medium text-sidebar-foreground" : "text-sidebar-foreground/60",
                      )}
                    >
                      {sub.title}
                    </button>
                  );
                })}
              </div>
            </div>
          </Fragment>
        );
      })}
    </nav>
  );
}

/* ---- The page ---- */

function TourCard() {
  return (
    <section
      aria-labelledby="guide-tour-heading"
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border bg-card p-4 shadow-xs"
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-brand"
      >
        <Route className="size-5" />
      </span>
      <div className="min-w-0 flex-1 basis-64">
        <h2 id="guide-tour-heading" className="font-heading text-base font-medium">
          Tour
        </h2>
        <p className="text-sm text-muted-foreground">
          The tour points at the main parts of the app one at a time and says what each is for. It
          takes about a minute, and you can leave it at any step.
        </p>
      </div>
      <Button onClick={() => startTour()}>Take the tour</Button>
    </section>
  );
}

function Subsection({ sub, words }: { sub: GuideSubsection; words: string[] }) {
  return (
    <div id={sub.id} className="flex scroll-mt-20 flex-col gap-3">
      <h3 className="font-heading text-base font-medium tracking-tight">
        {highlight(sub.title, words)}
      </h3>
      {sub.blocks.map((block, at) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the blocks of a subsection never reorder
        <Block key={at} block={block} words={words} />
      ))}
    </div>
  );
}

export default function GuidePage() {
  const location = useLocation();
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const words = useMemo(() => query.toLowerCase().split(/\s+/).filter(Boolean), [query]);
  const searching = words.length > 0;

  // The guide narrowed to the subsections that mention every word.
  const sections = useMemo(() => {
    if (words.length === 0) return GUIDE;
    return GUIDE.map((section) => ({
      ...section,
      subsections: section.subsections.filter((sub) => {
        const text = HAYSTACK.get(sub.id) ?? "";
        return words.every((word) => text.includes(word));
      }),
    })).filter((section) => section.subsections.length > 0);
  }, [words]);
  const matches = sections.reduce((count, section) => count + section.subsections.length, 0);

  const headings = useMemo(
    () => sections.flatMap((section) => [section.id, ...section.subsections.map((sub) => sub.id)]),
    [sections],
  );
  const [activeHeading, pin] = useActiveHeading(headings);
  const activeSection = sections.find(
    (section) =>
      section.id === activeHeading || section.subsections.some((sub) => sub.id === activeHeading),
  )?.id;

  const jump = useCallback(
    (id: string) => {
      pin(id);
      goTo(id);
    },
    [pin],
  );

  // A link such as /guide#sharing opens at that section.
  const hash = decodeURIComponent(location.hash.replace(/^#/, ""));
  useEffect(() => {
    if (!hash || !document.getElementById(hash)) return;
    setQuery("");
    pin(hash);
    goTo(hash, false);
  }, [hash, pin]);

  // A new search starts from the top of what it found.
  useEffect(() => {
    if (query === "") return;
    const box = scroller();
    if (box) box.scrollTop = 0;
  }, [query]);

  // "/" moves to the search box, unless you are typing somewhere or the tour is open.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (tourActive()) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
      )
        return;
      event.preventDefault();
      input.current?.focus();
      input.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      {/* The header, the search and the text share one centred column. */}
      <PageHeader
        className="mx-auto w-full max-w-3xl"
        title="Guide"
        description="How Resume works, screen by screen. Search it, or pick a section."
      />
      <PageAside>
        <SectionNav
          sections={sections}
          activeSection={activeSection}
          activeHeading={activeHeading}
          onPick={jump}
        />
      </PageAside>

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <div className="flex flex-col gap-2">
          {/* Search and, where there is no right sidebar, the jump list, as one bar. */}
          <div
            data-guide-bar
            className="flex items-center gap-1 rounded-xl border bg-card p-1 shadow-xs"
          >
            <InputGroup className="min-w-0 flex-1 border-transparent bg-transparent shadow-none dark:bg-transparent">
              <InputGroupAddon>
                <Search />
              </InputGroupAddon>
              <InputGroupInput
                ref={input}
                // Plain text, not "search": the browser's own clear button would sit beside ours.
                type="text"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                aria-label="Search the guide"
                placeholder="Search the guide"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && query) setQuery("");
                }}
              />
              <InputGroupAddon align="inline-end">
                {query ? (
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="Clear the search"
                    onClick={() => {
                      setQuery("");
                      input.current?.focus();
                    }}
                  >
                    <X />
                  </InputGroupButton>
                ) : (
                  <Kbd className="max-sm:hidden" title="Press / to search">
                    /
                  </Kbd>
                )}
              </InputGroupAddon>
            </InputGroup>
            <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border lg:hidden" />
            <Select value="" onValueChange={jump} disabled={sections.length === 0}>
              <SelectTrigger
                aria-label="Jump to a section"
                className="shrink-0 border-transparent bg-transparent hover:bg-muted lg:hidden dark:bg-transparent dark:hover:bg-muted"
              >
                <SelectValue placeholder="Jump to" />
              </SelectTrigger>
              <SelectContent align="end">
                {sections.map((section) => (
                  <SelectItem key={section.id} value={section.id}>
                    {section.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p
            role="status"
            data-guide-count
            className={cn("px-1 text-xs text-muted-foreground", searching ? "" : "sr-only")}
          >
            {searching
              ? matches === 0
                ? "No matches"
                : `${matches} ${matches === 1 ? "match" : "matches"} in ${sections.length} ${
                    sections.length === 1 ? "section" : "sections"
                  }`
              : ""}
          </p>
        </div>

        {searching ? null : <TourCard />}

        {sections.length === 0 ? (
          <EmptyState
            icon={<SearchX />}
            title="Nothing matches"
            description={`No part of the guide mentions “${query.trim()}”. Try fewer or different words.`}
          >
            <Button
              variant="outline"
              onClick={() => {
                setQuery("");
                input.current?.focus();
              }}
            >
              Clear the search
            </Button>
          </EmptyState>
        ) : (
          <div className="flex flex-col">
            {sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-heading`}
                className="flex scroll-mt-20 flex-col gap-7 border-t py-9 first:border-t-0 first:pt-2"
              >
                <h2
                  id={`${section.id}-heading`}
                  className="flex items-center gap-3 font-heading text-xl font-semibold tracking-tight"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"
                  >
                    <section.icon className="size-4" />
                  </span>
                  <span className="min-w-0">{highlight(section.title, words)}</span>
                </h2>
                {section.subsections.map((sub) => (
                  <Subsection key={sub.id} sub={sub} words={words} />
                ))}
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
