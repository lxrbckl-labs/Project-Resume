/**
 * The narrow strip of icons beside a pane. Each icon jumps to one of the pane's sections, and the
 * icon of the section now at the top of the pane is marked.
 */
import type { LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { sectionDomId, useEditorNav } from "./context";

/**
 * The section the pane is showing: the last one whose top has reached the upper part of the
 * pane. At the very end of the pane it is the last section, which may be too short to get there.
 */
function useActiveSection(pane: "content" | "design", ids: string[]): string | undefined {
  const [active, setActive] = useState<string | undefined>(ids[0]);
  const key = ids.join("|");

  useEffect(() => {
    const scroller = document.querySelector<HTMLElement>(`[data-pane-scroll="${pane}"]`);
    if (!scroller) return;
    const sectionIds = key.split("|");
    let frame = 0;

    const measure = () => {
      frame = 0;
      const top = scroller.getBoundingClientRect().top;
      const line = top + Math.min(96, scroller.clientHeight / 4);
      const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
      let current: string | undefined;
      for (const id of sectionIds) {
        const element = document.getElementById(sectionDomId(pane, id));
        if (!element) continue;
        current ??= id;
        if (atEnd || element.getBoundingClientRect().top <= line) current = id;
      }
      setActive(current);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    measure();
    scroller.addEventListener("scroll", schedule, { passive: true });
    // Sections grow and shrink as items are added, and the pane resizes with the window.
    const observer = new ResizeObserver(schedule);
    observer.observe(scroller);
    if (scroller.firstElementChild) observer.observe(scroller.firstElementChild);
    return () => {
      scroller.removeEventListener("scroll", schedule);
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [pane, key]);

  return active;
}

export interface RailItem {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Draw a thin divider above this entry. */
  divider?: boolean;
}

export function Rail({
  pane,
  items,
  side,
}: {
  pane: "content" | "design";
  items: RailItem[];
  side: "left" | "right";
}) {
  const nav = useEditorNav();
  const active = useActiveSection(
    pane,
    items.map((item) => item.id),
  );
  const rail = useRef<HTMLElement>(null);

  // Keep the marked icon in view when the rail itself is taller than the window.
  useEffect(() => {
    if (!active) return;
    rail.current
      ?.querySelector(`[data-rail-item="${CSS.escape(active)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  return (
    <nav
      ref={rail}
      aria-label={pane === "content" ? "Content sections" : "Design sections"}
      className={cn(
        "flex w-11 shrink-0 flex-col items-center gap-0.5 overflow-y-auto bg-muted/30 py-2 [scrollbar-width:none]",
        side === "left" ? "border-r" : "border-l",
      )}
    >
      {items.map((item) => (
        <div key={item.id} className="relative flex w-full flex-col items-center">
          {item.divider ? <div className="my-1 h-px w-5 bg-border" /> : null}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={item.label}
                aria-current={item.id === active ? "location" : undefined}
                data-rail-item={item.id}
                className={cn(
                  "text-muted-foreground hover:text-foreground",
                  item.id === active && "bg-accent text-foreground",
                )}
                onClick={() => nav.goTo(pane, item.id)}
              >
                <item.icon />
              </Button>
            </TooltipTrigger>
            <TooltipContent side={side === "left" ? "right" : "left"}>{item.label}</TooltipContent>
          </Tooltip>
          {item.id === active ? (
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute bottom-1 h-5 w-0.5 rounded-full bg-primary",
                side === "left" ? "left-0" : "right-0",
              )}
            />
          ) : null}
        </div>
      ))}
    </nav>
  );
}
