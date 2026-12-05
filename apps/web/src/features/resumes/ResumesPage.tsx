import type { ResumeFilter, ResumeSummary } from "@maiora/schema";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FilePlus2, FileText, Filter, Plus, Search, SearchX, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/app/format";
import { useDebounced } from "@/app/hooks";
import { usePreferences } from "@/app/preferences";
import CountUp from "@/components/bits/CountUp";
import { ConfirmDialog } from "@/components/blocks/ConfirmDialog";
import { PageHeader } from "@/components/blocks/PageHeader";
import { EmptyState, ErrorState } from "@/components/blocks/States";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/lib/api";
import { type ResumeAction, ResumeCard } from "./ResumeCard";
import { EditResumeDialog, NewResumeDialog } from "./ResumeDialogs";
import { ViewsChart } from "./ViewsChart";

const VIEWS: Array<{ value: ResumeFilter; label: string }> = [
  { value: "all", label: "All resumes" },
  { value: "base", label: "Base resumes" },
  { value: "tailored", label: "Tailored to a job" },
  { value: "trashed", label: "Trash" },
];

const TAG_PREFIX = "tag:";

function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border">
      <Skeleton className="aspect-[16/11] rounded-none" />
      <div className="space-y-3 p-4">
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="h-3 w-4/5" />
        <div className="flex gap-1.5 pt-2">
          <Skeleton className="h-5 w-14 rounded-full" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
      </div>
    </div>
  );
}

/** The resume list: search, one filter, a grid of cards, and the per-resume actions. */
export default function ResumesPage() {
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  /** One of the views, or `tag:<name>`. */
  const [view, setView] = useState<string>("all");
  const { preferences } = usePreferences();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ResumeSummary | null>(null);
  const [editMode, setEditMode] = useState<"rename" | "tags">("rename");
  const [deleting, setDeleting] = useState<ResumeSummary | null>(null);

  const q = useDebounced(search.trim(), 250);
  const tag = view.startsWith(TAG_PREFIX) ? view.slice(TAG_PREFIX.length) : "";
  const filter: ResumeFilter = tag ? "all" : (view as ResumeFilter);
  const inTrash = filter === "trashed";

  const list = useQuery({
    queryKey: ["resumes", "list", { q, filter, tag }],
    queryFn: () => api.resumes.list({ q, filter, tag }),
    placeholderData: keepPreviousData,
  });
  const resumes = list.data?.resumes ?? [];
  const tags = list.data?.tags ?? [];
  const filtered = q !== "" || view !== "all";

  const refresh = () => client.invalidateQueries({ queryKey: ["resumes"] });
  const failed = (what: string) => (error: unknown) =>
    toast.error(what, { description: errorMessage(error) });

  const restore = useMutation({
    mutationFn: (resume: ResumeSummary) => api.resumes.restore(resume.id),
    onSuccess: (resume) => {
      void refresh();
      toast.success(`Restored "${resume.title}"`);
    },
    onError: failed("Could not restore the resume"),
  });

  const trash = useMutation({
    mutationFn: (resume: ResumeSummary) => api.resumes.trash(resume.id),
    onSuccess: (resume, original) => {
      void refresh();
      toast.success(`Moved "${resume.title}" to the trash`, {
        action: { label: "Undo", onClick: () => restore.mutate(original) },
      });
    },
    onError: failed("Could not move the resume to the trash"),
  });

  const pin = useMutation({
    mutationFn: (resume: ResumeSummary) =>
      api.resumes.update(resume.id, { pinned: !resume.pinnedAt }),
    onSuccess: (resume) => {
      void refresh();
      toast.success(resume.pinnedAt ? `Pinned "${resume.title}"` : `Unpinned "${resume.title}"`);
    },
    onError: failed("Could not change the pin"),
  });

  const duplicate = useMutation({
    mutationFn: (resume: ResumeSummary) =>
      api.resumes.create({
        title: `${resume.title} (copy)`.slice(0, 200),
        tags: resume.tags,
        fromResumeId: resume.id,
      }),
    onSuccess: (resume) => {
      void refresh();
      toast.success(`Created "${resume.title}"`);
    },
    onError: failed("Could not duplicate the resume"),
  });

  const remove = useMutation({
    mutationFn: (resume: ResumeSummary) => api.resumes.remove(resume.id),
    onSuccess: (_, resume) => {
      void refresh();
      toast.success(`Deleted "${resume.title}"`);
      setDeleting(null);
    },
    onError: failed("Could not delete the resume"),
  });

  const onAction = (action: ResumeAction, resume: ResumeSummary) => {
    if (action === "rename" || action === "tags") {
      setEditMode(action);
      setEditing(resume);
    } else if (action === "pin") pin.mutate(resume);
    else if (action === "duplicate") duplicate.mutate(resume);
    else if (action === "trash") trash.mutate(resume);
    else if (action === "restore") restore.mutate(resume);
    else setDeleting(resume);
  };

  const clearFilters = () => {
    setSearch("");
    setView("all");
  };

  // The view in the filter stays valid even when its tag is no longer in use.
  const tagOptions = tag && !tags.includes(tag) ? [...tags, tag] : tags;

  return (
    <>
      <PageHeader
        title="Resumes"
        description={
          list.data && !filtered ? (
            <>
              <CountUp to={resumes.length} duration={0.6} />{" "}
              {resumes.length === 1 ? "resume" : "resumes"}. Keep a base resume, and tailor copies
              to the jobs you apply for.
            </>
          ) : (
            "Keep a base resume, and tailor copies to the jobs you apply for."
          )
        }
      />

      {preferences.showViewsTimeline && view !== "trash" ? <ViewsChart /> : null}

      {/* Search, filter and the new-resume button as one bar. */}
      <div
        data-tour="resumes-bar"
        className="flex items-center gap-1 rounded-xl border bg-card p-1 shadow-xs"
      >
        <InputGroup className="min-w-0 flex-1 border-transparent bg-transparent shadow-none dark:bg-transparent">
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label="Search resumes"
            placeholder="Search resumes"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {search ? (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-xs"
                aria-label="Clear the search"
                onClick={() => setSearch("")}
              >
                <X />
              </InputGroupButton>
            </InputGroupAddon>
          ) : null}
        </InputGroup>
        {list.isFetching && !list.isPending ? (
          <Spinner className="mx-1 text-muted-foreground max-sm:hidden" aria-label="Loading" />
        ) : null}
        <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
        <Select value={view} onValueChange={setView}>
          <SelectTrigger
            className="shrink-0 border-transparent bg-transparent hover:bg-muted sm:w-44 dark:bg-transparent dark:hover:bg-muted"
            aria-label="Filter resumes"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Filter className="text-muted-foreground" />
              <span className="max-sm:hidden">
                <SelectValue />
              </span>
            </span>
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {VIEWS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
            {tagOptions.length > 0 ? (
              <>
                <SelectSeparator />
                <SelectGroup>
                  <SelectLabel>Tags</SelectLabel>
                  {tagOptions.map((name) => (
                    <SelectItem key={name} value={`${TAG_PREFIX}${name}`}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </>
            ) : null}
          </SelectContent>
        </Select>
        <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
        <Button onClick={() => setCreating(true)} aria-label="New Resume">
          <Plus data-icon="inline-start" />
          <span className="max-sm:hidden">New Resume</span>
        </Button>
      </div>

      {list.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {["a", "b", "c", "d", "e", "f"].map((key) => (
            <CardSkeleton key={key} />
          ))}
        </div>
      ) : list.isError ? (
        <ErrorState
          error={list.error}
          title="The resumes could not be loaded"
          onRetry={() => list.refetch()}
        />
      ) : resumes.length === 0 ? (
        q !== "" || tag !== "" ? (
          <EmptyState
            icon={<SearchX />}
            title="Nothing matches"
            description={
              q
                ? `No resume matches "${q}"${view !== "all" ? " in this view" : ""}.`
                : `No resume has the tag "${tag}".`
            }
          >
            <Button variant="outline" onClick={clearFilters}>
              Clear the search and filter
            </Button>
          </EmptyState>
        ) : inTrash ? (
          <EmptyState
            icon={<Trash2 />}
            title="The trash is empty"
            description="Resumes you move to the trash wait here until you restore or delete them."
          >
            <Button variant="outline" onClick={() => setView("all")}>
              Back to all resumes
            </Button>
          </EmptyState>
        ) : filter !== "all" ? (
          <EmptyState
            icon={<FileText />}
            title={filter === "base" ? "No base resumes" : "No tailored resumes yet"}
            description={
              filter === "base"
                ? "Every resume here is tailored to a job posting."
                : "Open a resume and add a job posting to tailor it."
            }
          >
            <Button variant="outline" onClick={() => setView("all")}>
              Show all resumes
            </Button>
          </EmptyState>
        ) : (
          <EmptyState
            icon={<FilePlus2 />}
            title="Create your first resume"
            description="Start from an empty page or from sample content. An agent can also build one from your knowledge base."
          >
            <Button onClick={() => setCreating(true)}>
              <Plus data-icon="inline-start" />
              New Resume
            </Button>
          </EmptyState>
        )
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {resumes.map((resume) => (
            <li key={resume.id} className="min-w-0" data-tour="resume-card">
              <ResumeCard resume={resume} onAction={onAction} />
            </li>
          ))}
        </ul>
      )}

      <NewResumeDialog open={creating} onOpenChange={setCreating} knownTags={tags} />
      <EditResumeDialog
        resume={editing}
        mode={editMode}
        onClose={() => setEditing(null)}
        knownTags={tags}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => (open ? undefined : setDeleting(null))}
        title="Delete this resume forever?"
        description={`"${deleting?.title ?? ""}", its history and its share links will be gone. This cannot be undone.`}
        confirmLabel="Delete forever"
        pending={remove.isPending}
        onConfirm={() => (deleting ? remove.mutate(deleting) : undefined)}
      />
    </>
  );
}
