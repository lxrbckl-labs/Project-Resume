/** Version history: every saved revision, who made it, and a way back to it. */
import { renderResumeHtml, type VersionSummary } from "@maiora/schema";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BotIcon, HistoryIcon, RotateCcwIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { sectionDomId, useEditor, useEditorStore } from "../context";
import { errorMessage, useApplyResume, versionsKey } from "../hooks";
import { formatDateTime, timeAgo } from "../lib";
import { PaneSection } from "../ui";

/** Scale the rendered pages down to the width of the frame; links inside go nowhere. */
function fitFrame(frame: HTMLIFrameElement) {
  const doc = frame.contentDocument;
  const page = doc?.querySelector<HTMLElement>(".page");
  if (!doc || !page) return;
  const base = doc.createElement("base");
  base.target = "_blank";
  doc.head.append(base);
  doc.body.style.padding = "16px";
  doc.body.style.background = "transparent";
  doc.documentElement.style.background = "transparent";
  const needed = page.offsetWidth + 32;
  const scale = Math.min(1, frame.clientWidth / needed);
  doc.documentElement.style.setProperty("zoom", String(scale));
}

function VersionDialog({
  version,
  current,
  onClose,
}: {
  version: VersionSummary | null;
  current: number;
  onClose: () => void;
}) {
  const store = useEditorStore();
  const { adopt } = useApplyResume();
  const revision = version?.revision ?? 0;
  const detail = useQuery({
    queryKey: ["resume", store.id, "version", revision],
    queryFn: () => api.resumes.version(store.id, revision),
    enabled: version !== null,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const html = useMemo(
    () => (detail.data ? renderResumeHtml(detail.data.data, { mode: "screen" }) : ""),
    [detail.data],
  );

  const restore = useMutation({
    mutationFn: async () => {
      await store.flush();
      return api.resumes.restoreVersion(store.id, revision);
    },
    onSuccess: (resume) => {
      adopt(resume);
      toast.success(`Version ${revision} restored.`);
      onClose();
    },
    onError: (error) =>
      toast.error("The version could not be restored.", { description: errorMessage(error) }),
  });

  return (
    <Dialog open={version !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[90dvh] flex-col sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Version {revision}</DialogTitle>
          <DialogDescription>
            {version
              ? `${version.summary} · ${version.actor.label} · ${formatDateTime(version.createdAt)}`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-4 min-h-0 flex-1 border-y bg-muted/50 dark:bg-black/30">
          {detail.isPending ? (
            <div className="flex h-full items-center justify-center">
              <Spinner className="size-5 text-muted-foreground" />
            </div>
          ) : detail.isError ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              This version could not be loaded.
            </p>
          ) : (
            <iframe
              title={`Preview of version ${revision}`}
              sandbox="allow-same-origin"
              srcDoc={html}
              onLoad={(event) => fitFrame(event.currentTarget)}
              className="size-full border-0"
              style={{ colorScheme: "light" }}
            />
          )}
        </div>
        <DialogFooter className="mt-0 border-t-0">
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button
            type="button"
            disabled={restore.isPending || !detail.data || revision === current || store.readOnly}
            onClick={() => restore.mutate()}
          >
            {restore.isPending ? <Spinner /> : <RotateCcwIcon />}
            {revision === current ? "This is the current version" : "Restore this version"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function HistoryPanel() {
  const store = useEditorStore();
  const current = useEditor((state) => state.meta.revision);
  const [open, setOpen] = useState<VersionSummary | null>(null);
  const list = useQuery({
    queryKey: versionsKey(store.id),
    queryFn: () => api.resumes.versions(store.id),
  });
  const versions = list.data?.versions ?? [];

  return (
    <PaneSection id={sectionDomId("design", "history")} icon={<HistoryIcon />} title="History">
      {list.isPending ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ) : list.isError ? (
        <p className="text-sm text-muted-foreground">
          The history could not be loaded.{" "}
          <button
            type="button"
            className="underline underline-offset-2"
            onClick={() => list.refetch()}
          >
            Try again
          </button>
        </p>
      ) : versions.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
          No versions yet. Each save adds one.
        </p>
      ) : (
        <ol className="-mx-1.5 flex max-h-96 flex-col overflow-y-auto">
          {versions.map((version) => {
            const agent = version.actor.type === "agent";
            return (
              <li key={version.revision}>
                <button
                  type="button"
                  onClick={() => setOpen(version)}
                  className="flex w-full items-start gap-2.5 rounded-lg px-1.5 py-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    className={cn(
                      "mt-0.5 flex h-5 min-w-8 shrink-0 items-center justify-center rounded-md border px-1 text-[0.7rem] font-medium tabular-nums",
                      version.revision === current
                        ? "border-transparent bg-foreground text-background"
                        : "text-muted-foreground",
                    )}
                  >
                    v{version.revision}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-sm">{version.summary || "Edited"}</span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {agent ? (
                        <Badge variant="secondary" className="h-4 gap-0.5 px-1.5 text-[0.65rem]">
                          <BotIcon /> {version.actor.label}
                        </Badge>
                      ) : (
                        <span>{version.actor.label}</span>
                      )}
                      <span aria-hidden>·</span>
                      <time dateTime={version.createdAt} title={formatDateTime(version.createdAt)}>
                        {timeAgo(version.createdAt)}
                      </time>
                      {version.revision === current ? <span>· current</span> : null}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <VersionDialog version={open} current={current} onClose={() => setOpen(null)} />
    </PaneSection>
  );
}
