import { renderResumeHtml, type Template, templateInfo } from "@resume/schema";
import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";

/** An A4 page at 96 dpi: the size the print render lays out for. */
const PAGE_WIDTH = 794;
const PAGE_HEIGHT = 1123;

/**
 * A small live picture of the resume's first page. The full resume is fetched only once the card
 * scrolls into view, and again only when its revision changes. Scripts are off (`sandbox`), and
 * the frame takes no pointer or keyboard input: it is a picture, the card around it is the link.
 */
export function ResumeThumbnail({
  id,
  revision,
  template,
}: {
  id: string;
  revision: number;
  template: Template;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          seen.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    seen.observe(element);
    const sized = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    sized.observe(element);
    return () => {
      seen.disconnect();
      sized.disconnect();
    };
  }, []);

  const resume = useQuery({
    queryKey: ["resume-thumbnail", id, revision],
    queryFn: () => api.resumes.get(id),
    enabled: visible,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 5 * 60_000,
  });

  const html = useMemo(() => {
    if (!resume.data) return null;
    try {
      // Print mode leaves the top margin to the printer's @page rule: put it back for the picture.
      return renderResumeHtml(resume.data.data, { mode: "print" }).replace(
        "</head>",
        "<style>.page{padding-top:36pt!important}html{overflow:hidden}</style></head>",
      );
    } catch {
      return null;
    }
  }, [resume.data]);

  const scale = width > 0 ? width / PAGE_WIDTH : 0;

  return (
    // The page fills the preview edge to edge and is cut off at the bottom.
    <div className="relative aspect-[16/11] overflow-hidden rounded-lg" aria-hidden="true">
      <div ref={box} className="absolute inset-0 overflow-hidden bg-background">
        {html && scale > 0 ? (
          <iframe
            title="Resume preview"
            srcDoc={html}
            sandbox=""
            loading="lazy"
            tabIndex={-1}
            className="pointer-events-none absolute top-0 left-0 origin-top-left border-0 bg-white"
            style={{ width: PAGE_WIDTH, height: PAGE_HEIGHT, transform: `scale(${scale})` }}
          />
        ) : resume.isError || (resume.data && !html) ? (
          <div className="absolute inset-0 grid place-items-center">
            <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
              <FileText className="size-6" />
              <span className="text-xs">{templateInfo[template].name} template</span>
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col gap-2 p-5">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-2.5 w-3/5" />
            <Skeleton className="mt-3 h-2 w-full" />
            <Skeleton className="h-2 w-11/12" />
            <Skeleton className="h-2 w-4/5" />
            <Skeleton className="mt-3 h-2 w-full" />
            <Skeleton className="h-2 w-3/4" />
          </div>
        )}
      </div>
      {/* The page carries on below the cut. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/20 to-transparent" />
    </div>
  );
}
