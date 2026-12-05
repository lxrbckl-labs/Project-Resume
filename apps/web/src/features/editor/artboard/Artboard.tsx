/**
 * The live preview. The resume is rendered to an HTML document and shown in a script-less iframe
 * at true paper size, scaled with a CSS transform. Two iframes take turns: the new render loads
 * in the hidden one and is swapped in when ready, so typing never flashes the page.
 */
import { renderResumeHtml } from "@resume/schema";
import { MaximizeIcon, MinusIcon, PlusIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useEditor } from "../context";
import { IconButton } from "../ui";

const RENDER_DELAY = 150;
const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2;
/** Room around the pages inside the frame, so their shadows are not cut off. */
const FRAME_PADDING = 28;

interface FrameSize {
  width: number;
  height: number;
  pages: number;
}

const EMPTY: FrameSize = {
  width: 816 + FRAME_PADDING * 2,
  height: 1056 + FRAME_PADDING * 2,
  pages: 1,
};

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** Fit the frame to the document inside it and report its size. */
function measure(frame: HTMLIFrameElement): FrameSize | null {
  const doc = frame.contentDocument;
  if (!doc?.body) return null;
  const pages = doc.querySelectorAll<HTMLElement>(".page");
  const first = pages[0];
  // Not laid out (the pane is hidden on a narrow screen): measure when it shows.
  if (!first || first.offsetWidth === 0) return null;
  // The canvas behind the pages belongs to the editor, not to the rendered document.
  doc.documentElement.style.background = "transparent";
  doc.documentElement.style.overflow = "hidden";
  doc.body.style.background = "transparent";
  doc.body.style.margin = "0";
  doc.body.style.padding = `${FRAME_PADDING}px`;
  const width = Math.ceil(first.offsetWidth) + FRAME_PADDING * 2;
  frame.style.width = `${width}px`;
  const height = Math.ceil(doc.body.getBoundingClientRect().height);
  frame.style.height = `${height}px`;
  return { width, height, pages: pages.length };
}

export function Artboard({ className }: { className?: string }) {
  const data = useEditor((state) => state.data);
  const debounced = useDebounced(data, RENDER_DELAY);
  const html = useMemo(() => renderResumeHtml(debounced, { mode: "screen" }), [debounced]);

  const frames = useRef<[HTMLIFrameElement | null, HTMLIFrameElement | null]>([null, null]);
  const [docs, setDocs] = useState<[string, string]>([html, ""]);
  const [sizes, setSizes] = useState<[FrameSize, FrameSize]>([EMPTY, EMPTY]);
  const [front, setFront] = useState<0 | 1>(0);
  const [ready, setReady] = useState(false);

  /** The document each frame has finished loading. */
  const loaded = useRef<[string, string]>(["", ""]);

  // A new render goes into the hidden frame; its load event brings it to the front.
  useEffect(() => {
    const back = front === 0 ? 1 : 0;
    if (docs[front] === html) return;
    if (docs[back] === html) {
      // Already there (the change was taken back): no load event will come.
      if (loaded.current[back] === html) setFront(back);
      return;
    }
    setDocs((current) => {
      const next: [string, string] = [current[0], current[1]];
      next[back] = html;
      return next;
    });
  }, [html, front, docs]);

  const remeasure = useCallback((index: 0 | 1) => {
    const frame = frames.current[index];
    const size = frame ? measure(frame) : null;
    if (!size) return;
    setSizes((current) => {
      const previous = current[index];
      if (
        previous.width === size.width &&
        previous.height === size.height &&
        previous.pages === size.pages
      )
        return current;
      const next: [FrameSize, FrameSize] = [current[0], current[1]];
      next[index] = size;
      return next;
    });
  }, []);

  const onLoad = (index: 0 | 1) => {
    const frame = frames.current[index];
    if (!frame || docs[index] === "") return;
    loaded.current[index] = docs[index];
    remeasure(index);
    setFront(index);
    setReady(true);
    // Web fonts arrive after the load event and change the height of the text.
    const fonts = frame.contentDocument?.fonts;
    void fonts?.ready.then(() => remeasure(index));
    for (const delay of [250, 1000, 2500]) setTimeout(() => remeasure(index), delay);
  };

  // ---------- Zoom ----------
  const viewport = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(0);
  const [zoom, setZoom] = useState<"fit" | number>("fit");

  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const update = () => {
      setAvailable(element.clientWidth);
      remeasure(0);
      remeasure(1);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [remeasure]);

  const size = sizes[front];
  const fit = available > 0 ? Math.min(MAX_ZOOM, Math.max(0.2, available / size.width)) : 1;
  const scale = zoom === "fit" ? fit : zoom;
  const percent = Math.round(scale * 100);

  const step = (direction: 1 | -1) => {
    const next =
      direction === 1
        ? ZOOM_STEPS.find((value) => value > scale + 0.01)
        : [...ZOOM_STEPS].reverse().find((value) => value < scale - 0.01);
    if (next !== undefined) setZoom(next);
  };

  return (
    <div
      className={cn("relative flex min-h-0 min-w-0 flex-col bg-muted dark:bg-black/30", className)}
    >
      <div
        ref={viewport}
        data-testid="artboard-viewport"
        className="min-h-0 flex-1 overflow-auto overscroll-contain"
      >
        <div className="flex min-h-full w-max min-w-full justify-center pb-16">
          <div
            className={cn(
              "relative transition-opacity duration-200",
              ready ? "opacity-100" : "opacity-0",
            )}
            style={{ width: size.width * scale, height: size.height * scale }}
          >
            {([0, 1] as const).map((index) => (
              <iframe
                key={index}
                ref={(element) => {
                  frames.current[index] = element;
                }}
                title={index === front ? "Resume preview" : "Resume preview (loading)"}
                aria-hidden={index !== front}
                tabIndex={-1}
                sandbox="allow-same-origin"
                srcDoc={docs[index]}
                onLoad={() => onLoad(index)}
                data-front={index === front}
                className="pointer-events-none absolute top-0 left-0 origin-top-left border-0 bg-transparent"
                style={{
                  width: sizes[index].width,
                  height: sizes[index].height,
                  transform: `scale(${scale})`,
                  visibility: index === front ? "visible" : "hidden",
                  colorScheme: "light",
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
        <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl border bg-popover/95 p-1 text-popover-foreground shadow-lg backdrop-blur">
          <IconButton label="Zoom out" disabled={scale <= MIN_ZOOM + 0.01} onClick={() => step(-1)}>
            <MinusIcon />
          </IconButton>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Zoom: ${percent}%`}
                className="w-14 tabular-nums"
              >
                {percent}%
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" side="top" className="w-36">
              <DropdownMenuRadioGroup
                value={zoom === "fit" ? "fit" : String(zoom)}
                onValueChange={(value) => setZoom(value === "fit" ? "fit" : Number(value))}
              >
                <DropdownMenuRadioItem value="fit">Fit width</DropdownMenuRadioItem>
                <DropdownMenuSeparator />
                {ZOOM_STEPS.map((value) => (
                  <DropdownMenuRadioItem key={value} value={String(value)}>
                    {value * 100}%
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <IconButton label="Zoom in" disabled={scale >= MAX_ZOOM - 0.01} onClick={() => step(1)}>
            <PlusIcon />
          </IconButton>
          <div className="mx-1 h-4 w-px bg-border" />
          <IconButton
            label="Fit width"
            onClick={() => setZoom("fit")}
            className={cn(zoom === "fit" && "bg-muted")}
            aria-pressed={zoom === "fit"}
          >
            <MaximizeIcon />
          </IconButton>
          <div className="mx-1 h-4 w-px bg-border" />
          <p
            className="px-2 text-xs whitespace-nowrap text-muted-foreground tabular-nums"
            aria-live="polite"
          >
            {size.pages} {size.pages === 1 ? "page" : "pages"}
          </p>
        </div>
      </div>
    </div>
  );
}
