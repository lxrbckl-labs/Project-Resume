/**
 * The resume editor: content on the left, the live preview in the middle, design and tools on
 * the right. On a narrow screen the three panes become tabs.
 */
import type { Resume } from "@resume/schema";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArchiveRestoreIcon,
  EyeIcon,
  FileQuestionIcon,
  PencilLineIcon,
  RefreshCwIcon,
  SlidersHorizontalIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { ApiFailure, api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Artboard } from "./artboard/Artboard";
import {
  EditorContext,
  type EditorNav,
  EditorNavContext,
  sectionDomId,
  useEditor,
  useEditorStore,
} from "./context";
import { errorMessage, resumeKey, useApplyResume, versionsKey } from "./hooks";
import { LeftPane } from "./left/LeftPane";
import { RightPane } from "./right/RightPane";
import { EditorStore } from "./store";
import { TopBar } from "./TopBar";

type Tab = "content" | "preview" | "design";

const TABS: Array<{ id: Tab; label: string; icon: typeof EyeIcon }> = [
  { id: "content", label: "Content", icon: PencilLineIcon },
  { id: "preview", label: "Preview", icon: EyeIcon },
  { id: "design", label: "Design", icon: SlidersHorizontalIcon },
];

function Banner({
  tone,
  children,
  action,
}: {
  tone: "warning" | "neutral";
  children: React.ReactNode;
  action: React.ReactNode;
}) {
  return (
    <div
      role={tone === "warning" ? "alert" : "status"}
      className={cn(
        "flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1.5 border-b px-3 py-2 text-sm",
        tone === "warning" ? "bg-destructive/10 text-foreground" : "bg-muted",
      )}
    >
      <p className="min-w-0 text-center">{children}</p>
      {action}
    </div>
  );
}

function Banners() {
  const store = useEditorStore();
  const conflict = useEditor((state) => state.conflict);
  const trashed = useEditor((state) => state.meta.trashedAt !== null);
  const { adopt, sync } = useApplyResume();

  const reload = useMutation({
    mutationFn: () => api.resumes.get(store.id),
    onSuccess: (resume) => {
      adopt(resume);
      toast.success("Loaded the latest version.");
    },
    onError: (error) =>
      toast.error("The latest version could not be loaded.", { description: errorMessage(error) }),
  });

  const restore = useMutation({
    mutationFn: () => api.resumes.restore(store.id),
    onSuccess: (resume) => {
      sync(resume);
      toast.success("Resume restored.");
    },
    onError: (error) =>
      toast.error("The resume could not be restored.", { description: errorMessage(error) }),
  });

  return (
    <>
      {trashed ? (
        <Banner
          tone="neutral"
          action={
            <Button size="xs" disabled={restore.isPending} onClick={() => restore.mutate()}>
              {restore.isPending ? <Spinner /> : <ArchiveRestoreIcon />} Restore
            </Button>
          }
        >
          This resume is in the trash and cannot be edited.
        </Banner>
      ) : null}
      {conflict ? (
        <Banner
          tone="warning"
          action={
            <Button
              size="xs"
              variant="outline"
              disabled={reload.isPending}
              onClick={() => reload.mutate()}
            >
              {reload.isPending ? <Spinner /> : <RefreshCwIcon />} Load the latest version
            </Button>
          }
        >
          <span className="font-medium">This resume was changed elsewhere.</span> Your changes here
          are not being saved; loading the latest version discards them.
        </Banner>
      ) : null}
    </>
  );
}

function EditorShell({ resume }: { resume: Resume }) {
  const client = useQueryClient();
  const [store] = useState(
    () =>
      new EditorStore(resume, (saved) => {
        client.setQueryData(resumeKey(saved.id), saved);
        void client.invalidateQueries({ queryKey: versionsKey(saved.id) });
        void client.invalidateQueries({ queryKey: ["resumes"] });
      }),
  );
  const [tab, setTab] = useState<Tab>("content");

  // What a refetch (window focus) brought: adopted when there are no local changes.
  useEffect(() => {
    store.sync(resume);
  }, [store, resume]);

  // Nothing typed is lost on the way out.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const { dirty, conflict } = store.getState();
      if (!dirty || conflict) return;
      void store.flush();
      event.preventDefault();
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") void store.flush();
    };
    // Coming back from another window (a terminal with an agent, say) does not always change
    // the page's visibility, which is all react-query watches: look again on focus too.
    const onFocus = () =>
      void client.invalidateQueries({ queryKey: resumeKey(store.id), exact: true });
    window.addEventListener("focus", onFocus);
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("visibilitychange", onHide);
      void store.flush();
    };
  }, [store, client]);

  const goTo = useCallback<EditorNav["goTo"]>((pane, sectionId) => {
    setTab(pane);
    // Give a pane that was hidden (narrow screens) a moment to lay out.
    setTimeout(() => {
      document
        .getElementById(sectionDomId(pane, sectionId))
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 40);
  }, []);
  const nav = useMemo<EditorNav>(() => ({ goTo }), [goTo]);

  const pane = "min-h-0 lg:flex lg:w-[clamp(20rem,27vw,26rem)] lg:shrink-0 lg:flex-col";

  return (
    <EditorContext.Provider value={store}>
      <EditorNavContext.Provider value={nav}>
        <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
          <TopBar />
          <Banners />
          <div className="flex min-h-0 flex-1">
            <aside
              aria-label="Content"
              className={cn(
                pane,
                "lg:border-r",
                tab === "content" ? "flex w-full flex-col" : "hidden",
              )}
            >
              <LeftPane />
            </aside>
            <main
              aria-label="Preview"
              className={cn(
                "min-h-0 min-w-0 flex-1 lg:flex lg:flex-col",
                tab === "preview" ? "flex flex-col" : "hidden",
              )}
            >
              <Artboard className="flex-1" />
            </main>
            <aside
              aria-label="Design and tools"
              className={cn(
                pane,
                "lg:border-l",
                tab === "design" ? "flex w-full flex-col" : "hidden",
              )}
            >
              <RightPane />
            </aside>
          </div>
          <nav
            aria-label="Editor panes"
            className="grid shrink-0 grid-cols-3 border-t bg-background pb-[env(safe-area-inset-bottom)] lg:hidden"
          >
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={tab === item.id ? "page" : undefined}
                onClick={() => setTab(item.id)}
                className={cn(
                  "flex h-12 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-medium text-muted-foreground outline-none transition-colors focus-visible:bg-muted",
                  tab === item.id && "text-foreground",
                )}
              >
                <item.icon className="size-4" />
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      </EditorNavContext.Provider>
    </EditorContext.Provider>
  );
}

function LoadingShell() {
  return (
    <div
      className="flex h-dvh flex-col bg-background"
      role="status"
      aria-busy="true"
      aria-label="Loading the resume"
    >
      <div className="flex h-12 shrink-0 items-center gap-3 border-b px-3">
        <Skeleton className="size-7" />
        <Skeleton className="h-5 w-40" />
        <div className="flex-1" />
        <Skeleton className="h-7 w-28" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="hidden w-[clamp(20rem,27vw,26rem)] flex-col gap-4 border-r p-4 lg:flex">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-2/3" />
        </div>
        <div className="flex flex-1 items-start justify-center bg-muted/50 p-8">
          <Skeleton className="aspect-[1/1.3] w-full max-w-xl rounded-sm" />
        </div>
        <div className="hidden w-[clamp(20rem,27vw,26rem)] flex-col gap-4 border-l p-4 lg:flex">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      </div>
    </div>
  );
}

function Problem({
  title,
  description,
  onRetry,
}: {
  title: string;
  description: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex h-dvh items-center justify-center bg-background p-6">
      <Empty className="max-w-md">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FileQuestionIcon />
          </EmptyMedia>
          <EmptyTitle>{title}</EmptyTitle>
          <EmptyDescription>{description}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <div className="flex gap-2">
            {onRetry ? (
              <Button variant="outline" onClick={onRetry}>
                Try again
              </Button>
            ) : null}
            <Button asChild>
              <Link to="/">Back to your resumes</Link>
            </Button>
          </div>
        </EmptyContent>
      </Empty>
    </div>
  );
}

export default function EditorPage() {
  const { id = "" } = useParams();
  const query = useQuery({
    queryKey: resumeKey(id),
    queryFn: () => api.resumes.get(id),
    // Agents edit through MCP while this is open: look again whenever the window gets focus.
    refetchOnWindowFocus: "always",
    staleTime: 0,
  });

  if (query.data) return <EditorShell key={id} resume={query.data} />;
  if (query.isPending) return <LoadingShell />;
  if (query.error instanceof ApiFailure && query.error.status === 404) {
    return (
      <Problem
        title="This resume does not exist"
        description="It may have been deleted, or the link is wrong."
      />
    );
  }
  return (
    <Problem
      title="The resume could not be loaded"
      description={errorMessage(query.error)}
      onRetry={() => void query.refetch()}
    />
  );
}
