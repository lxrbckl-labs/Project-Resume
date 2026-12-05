/**
 * The tour overlay: it dims the page, leaves a cut-out around one real element at a time, and
 * shows a small card beside it, with the step count and Skip in the bottom right corner. Mounted once in the app shell so it lives through navigation
 * between screens. Starts by itself once per browser on the Resumes page; the Guide starts it
 * again on request.
 */
import { SkipForward } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TOUR_STEPS, type TourPlacement } from "./steps";
import { endTour, moveTour, startTour, tourActive, tourSeen, useTour } from "./tour-store";

/** Space between the target and the edge of the cut-out. */
const PAD = 6;
/** Space between the cut-out and the card. */
const GAP = 14;
/** The closest the card comes to the edge of the window. */
const MARGIN = 12;
/** The app header that sticks to the top of the page body. */
const HEADER = 56;
/** How long to wait for a target: on the screen already open, and after going to another one. */
const WAIT_HERE = 1200;
const WAIT_AFTER_TRAVEL = 4000;
/** How long after the Resumes page loads the tour starts for a new user. */
const AUTO_START_DELAY = 700;

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Frame {
  /** The cut-out, or null when the card is in the middle of the window. */
  spot: Box | null;
  card: { left: number; top: number };
  window: { width: number; height: number };
}

/** The first of the selectors with an element that takes up room on the page. */
function findTarget(selectors: string[] | undefined): HTMLElement | null {
  for (const selector of selectors ?? []) {
    for (const element of document.querySelectorAll<HTMLElement>(selector)) {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) return element;
    }
  }
  return null;
}

/** The strip at the bottom of the window that the corner button sits in. */
const CORNER = 56;

/**
 * Bring a target inside the page body into view: clear of the sticky header at the top, and of
 * the corner button at the bottom.
 */
function reveal(element: HTMLElement) {
  const box = document.querySelector<HTMLElement>("[data-app-scroller]");
  if (!box?.contains(element)) return;
  const bounds = box.getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  const top = bounds.top + HEADER;
  const bottom = bounds.bottom - CORNER;
  if (rect.top >= top + PAD && rect.bottom <= bottom - PAD) return;
  const room = bottom - top;
  const offset = rect.height < room ? (room - rect.height) / 2 : 16;
  box.scrollTop += rect.top - top - offset;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max));

const SIDES: TourPlacement[] = ["bottom", "top", "right", "left"];
const OPPOSITE: Record<TourPlacement, TourPlacement> = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
};

const overlaps = (a: Box, b: Box, gap: number) =>
  a.left < b.left + b.width + gap &&
  b.left < a.left + a.width + gap &&
  a.top < b.top + b.height + gap &&
  b.top < a.top + a.height + gap;

/**
 * Where the card goes: beside the cut-out on the first side with room, kept inside the window and
 * clear of `avoid` (the step count and Skip button in the corner, which never moves).
 */
function placeCard(
  spot: Box | null,
  width: number,
  height: number,
  view: { width: number; height: number },
  prefer: TourPlacement,
  avoid: Box | null,
): { left: number; top: number } {
  if (!spot) return { left: (view.width - width) / 2, top: (view.height - height) / 2 };
  const inside = (at: { left: number; top: number }) => ({
    left: clamp(at.left, MARGIN, view.width - width - MARGIN),
    top: clamp(at.top, MARGIN, view.height - height - MARGIN),
  });
  const clear = (at: { left: number; top: number }) =>
    !avoid || !overlaps({ ...at, width, height }, avoid, 8);
  const centreX = spot.left + spot.width / 2 - width / 2;
  const centreY = spot.top + spot.height / 2 - height / 2;
  const right = spot.left + spot.width + GAP;
  const below = spot.top + spot.height + GAP;
  const options: Record<TourPlacement, { left: number; top: number; fits: boolean }> = {
    bottom: { left: centreX, top: below, fits: below + height <= view.height - MARGIN },
    top: { left: centreX, top: spot.top - GAP - height, fits: spot.top - GAP - height >= MARGIN },
    right: { left: right, top: centreY, fits: right + width <= view.width - MARGIN },
    left: { left: spot.left - GAP - width, top: centreY, fits: spot.left - GAP - width >= MARGIN },
  };
  for (const name of [prefer, OPPOSITE[prefer], ...SIDES]) {
    const option = options[name];
    if (!option.fits) continue;
    const at = inside(option);
    if (clear(at)) return at;
    // Beside the target but on top of the corner button: slide up until it is clear of it.
    if (avoid && (name === "left" || name === "right")) {
      const raised = inside({ left: at.left, top: avoid.top - 8 - height });
      if (clear(raised)) return raised;
    }
  }
  // No side has room (the target fills the window): sit over its lower part, above the corner
  // button.
  const floor = avoid ? avoid.top - 8 : view.height - MARGIN;
  return inside({ left: centreX, top: floor - height });
}

function sameFrame(a: Frame | null, b: Frame): boolean {
  if (!a) return false;
  const near = (x: number, y: number) => Math.abs(x - y) < 0.5;
  if (!near(a.card.left, b.card.left) || !near(a.card.top, b.card.top)) return false;
  if (a.window.width !== b.window.width || a.window.height !== b.window.height) return false;
  if (!a.spot || !b.spot) return a.spot === b.spot;
  return (
    near(a.spot.left, b.spot.left) &&
    near(a.spot.top, b.spot.top) &&
    near(a.spot.width, b.spot.width) &&
    near(a.spot.height, b.spot.height)
  );
}

export function Tour() {
  const { active, index, direction } = useTour();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const titleId = useId();
  const bodyId = useId();
  /** The step on screen. It trails `index` while the next step's target is being looked for. */
  const [shown, setShown] = useState<number | null>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const corner = useRef<HTMLButtonElement>(null);
  const travelled = useRef(false);
  /** True from the render after the card first has a place, so it appears there and only then glides. */
  const [placed, setPlaced] = useState(false);
  const hasFrame = frame !== null;
  useEffect(() => setPlaced(hasFrame), [hasFrame]);

  // A new user gets the tour once, a moment after the Resumes page loads.
  useEffect(() => {
    if (pathname !== "/" || tourSeen() || tourActive()) return;
    const timer = window.setTimeout(() => {
      if (!tourSeen() && !tourActive()) startTour();
    }, AUTO_START_DELAY);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  // Bring a step up: go to its screen, wait for its target, scroll it into view.
  useEffect(() => {
    if (!active) {
      setShown(null);
      setFrame(null);
      travelled.current = false;
      return;
    }
    const step = TOUR_STEPS[index];
    if (!step) {
      endTour();
      return;
    }
    if (pathname !== step.route) {
      travelled.current = true;
      navigate(step.route);
      return;
    }
    const limit = travelled.current ? WAIT_AFTER_TRAVEL : WAIT_HERE;
    const show = () => {
      travelled.current = false;
      setShown(index);
    };
    if (!step.target) {
      show();
      return;
    }
    const started = performance.now();
    let timer = 0;
    const look = () => {
      const element = findTarget(step.target);
      if (element) {
        reveal(element);
        show();
      } else if (performance.now() - started < limit) {
        timer = window.setTimeout(look, 60);
      } else if (step.optional) {
        // Nothing to point at (no resumes yet, or the heatmap is hidden): pass over the step.
        travelled.current = false;
        moveTour(direction, TOUR_STEPS.length);
      } else {
        show();
      }
    };
    look();
    return () => window.clearTimeout(timer);
  }, [active, index, direction, pathname, navigate]);

  // Follow the target: it moves when the window is resized, the page scrolls or the layout shifts.
  useLayoutEffect(() => {
    if (!active || shown === null) return;
    const step = TOUR_STEPS[shown];
    if (!step) return;
    let request = 0;
    const measure = () => {
      request = requestAnimationFrame(measure);
      const box = card.current;
      if (!box) return;
      const view = { width: window.innerWidth, height: window.innerHeight };
      const rect = findTarget(step.target)?.getBoundingClientRect();
      const spot = rect
        ? {
            left: rect.left - PAD,
            top: rect.top - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
          }
        : null;
      const pill = corner.current?.getBoundingClientRect();
      const avoid = pill
        ? { left: pill.left, top: pill.top, width: pill.width, height: pill.height }
        : null;
      const next: Frame = {
        spot,
        card: placeCard(spot, box.offsetWidth, box.offsetHeight, view, step.placement, avoid),
        window: view,
      };
      setFrame((current) => (sameFrame(current, next) ? current : next));
      // Focus belongs in the tour while it is open. The card is hidden until it has a place, so
      // this waits for the frame after that.
      if (
        getComputedStyle(box).visibility === "visible" &&
        !layer.current?.contains(document.activeElement)
      )
        nextButton.current?.focus();
    };
    measure();
    return () => cancelAnimationFrame(request);
  }, [active, shown]);

  // Focus goes into the card while the tour is open, and back where it was afterwards.
  useEffect(() => {
    if (!active) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      if (before?.isConnected) before.focus();
    };
  }, [active]);
  const settled = active && shown === index;
  const next = () => {
    if (settled) moveTour(1, TOUR_STEPS.length);
  };
  const back = () => {
    if (settled) moveTour(-1, TOUR_STEPS.length);
  };
  const keys = useRef({ next, back });
  keys.current = { next, back };

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const box = layer.current;
      const onButton =
        event.target instanceof HTMLButtonElement && Boolean(box?.contains(event.target));
      const take = () => {
        event.preventDefault();
        event.stopPropagation();
      };
      if (event.key === "Escape") {
        take();
        endTour();
      } else if (event.key === "ArrowRight") {
        take();
        keys.current.next();
      } else if (event.key === "ArrowLeft") {
        take();
        keys.current.back();
      } else if (event.key === "Enter") {
        // On one of the tour's buttons Enter presses that button, as usual.
        if (onButton) return;
        take();
        keys.current.next();
      } else if (event.key === "Tab" && box) {
        // Focus stays in the tour: the card's buttons, then the one in the corner.
        const buttons = Array.from(box.querySelectorAll<HTMLButtonElement>("button"));
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (!first || !last) return;
        const current = document.activeElement;
        if (!box.contains(current)) {
          take();
          first.focus();
        } else if (event.shiftKey && current === first) {
          take();
          last.focus();
        } else if (!event.shiftKey && current === last) {
          take();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [active]);

  const step = shown === null ? undefined : TOUR_STEPS[shown];
  if (!active || shown === null || !step) return null;

  const last = shown === TOUR_STEPS.length - 1;
  const view = frame?.window ?? { width: window.innerWidth, height: window.innerHeight };
  // With nothing to point at the cut-out closes to a point, which leaves the whole page dimmed.
  const spot = frame?.spot ?? { left: view.width / 2, top: view.height / 2, width: 0, height: 0 };

  return createPortal(
    // The layer takes every click, so the page underneath cannot be used while the tour is open.
    <div ref={layer} data-tour-overlay className="fixed inset-0 z-[100]">
      <div
        aria-hidden="true"
        data-tour-spot={frame?.spot ? "target" : "none"}
        className={cn(
          "pointer-events-none fixed rounded-xl shadow-[0_0_0_200vmax_rgb(0_0_0/0.6)] transition-[top,left,width,height] duration-300 ease-out motion-reduce:transition-none",
          frame?.spot ? "ring-2 ring-brand" : "ring-0",
        )}
        style={spot}
      />
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className={cn(
          "fixed w-[min(22rem,calc(100vw-1.5rem))] animate-in rounded-xl border bg-popover p-4 text-popover-foreground shadow-xl duration-300 ease-out fade-in zoom-in-95 motion-reduce:animate-none",
          placed && "transition-[top,left] motion-reduce:transition-none",
        )}
        style={{
          left: frame?.card.left ?? 0,
          top: frame?.card.top ?? 0,
          visibility: frame ? "visible" : "hidden",
        }}
      >
        <div aria-live="polite">
          <h2 id={titleId} className="font-heading text-base font-medium tracking-tight">
            {step.title}
          </h2>
          <p id={bodyId} className="mt-1.5 text-sm/relaxed text-pretty text-muted-foreground">
            {step.body}
          </p>
        </div>
        <div className="mt-4 flex items-center justify-end gap-1.5">
          {shown > 0 ? (
            <Button variant="outline" size="sm" onClick={back}>
              Back
            </Button>
          ) : null}
          <Button ref={nextButton} size="sm" onClick={next}>
            {last ? "Finish" : "Next"}
          </Button>
        </div>
      </div>
      {/* Where you are in the tour, and the way out of it: one button that stays in the corner. */}
      <button
        ref={corner}
        type="button"
        data-tour-skip
        aria-label={`Skip the tour, step ${shown + 1} of ${TOUR_STEPS.length}`}
        onClick={endTour}
        className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] flex h-8 animate-in items-center gap-2 rounded-lg border bg-card px-2.5 text-xs font-medium text-card-foreground shadow-md outline-none transition-colors duration-300 fade-in hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:animate-none"
      >
        <span className="font-normal text-muted-foreground tabular-nums">
          {shown + 1} of {TOUR_STEPS.length}
        </span>
        <span aria-hidden="true" className="h-4 w-px bg-border" />
        <span className="flex items-center gap-1">
          Skip
          <SkipForward aria-hidden="true" className="size-3.5" />
        </span>
      </button>
    </div>,
    document.body,
  );
}
