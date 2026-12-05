import type { KbEntry, KbEntrySummary, KbFolder, KbUploadResult } from "@resume/schema";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpenText,
  ChevronDown,
  FilePlus2,
  FileUp,
  Folder,
  FolderInput,
  FolderPlus,
  FolderUp,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  SearchX,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { type DragEvent, type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { errorMessage, plural, timeAgo } from "@/app/format";
import { useDebounced } from "@/app/hooks";
import { PageAside } from "@/app/page-aside";
import { ConfirmDialog } from "@/components/blocks/ConfirmDialog";
import { PageHeader } from "@/components/blocks/PageHeader";
import { EmptyState, ErrorState } from "@/components/blocks/States";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { EntryDialog, type EntryTarget } from "./EntryDialog";
import { type FolderAction, FolderTree, MoveTargets, type Selection } from "./FolderTree";
import {
  type FolderIndex,
  hasFiles,
  indexFolders,
  KIND_LABELS,
  type Picked,
  pickedFromDrop,
  pickedFromInput,
} from "./kb";

type FolderForm =
  | { mode: "create"; parentId: string | null }
  | { mode: "rename"; folder: KbFolder }
  | null;

/** Name a new folder, or rename one. */
function FolderDialog({
  form,
  index,
  onClose,
  onCreated,
}: {
  form: FolderForm;
  index: FolderIndex;
  onClose: () => void;
  onCreated: (folder: KbFolder) => void;
}) {
  const id = useId();
  const client = useQueryClient();
  const [name, setName] = useState("");

  useEffect(() => {
    if (form) setName(form.mode === "rename" ? form.folder.name : "");
  }, [form]);

  const save = useMutation({
    mutationFn: (target: NonNullable<FolderForm>) =>
      target.mode === "create"
        ? api.kb.createFolder(name.trim(), target.parentId)
        : api.kb.updateFolder(target.folder.id, { name: name.trim() }),
    onSuccess: (folder, target) => {
      void client.invalidateQueries({ queryKey: ["kb"] });
      toast.success(target.mode === "create" ? `Created "${folder.name}"` : "Folder renamed");
      if (target.mode === "create") onCreated(folder);
      onClose();
    },
    onError: (error) =>
      toast.error("Could not save the folder", { description: errorMessage(error) }),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (form && name.trim() && !save.isPending) save.mutate(form);
  };
  const parent = form?.mode === "create" && form.parentId ? index.path(form.parentId) : "";

  return (
    <Dialog open={form !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>{form?.mode === "rename" ? "Rename folder" : "New folder"}</DialogTitle>
            <DialogDescription>
              {form?.mode === "rename"
                ? "Entries inside keep their place."
                : parent
                  ? `It will be created inside "${parent}".`
                  : "It will be created at the top level."}
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
            <Input
              id={`${id}-name`}
              value={name}
              maxLength={200}
              autoFocus
              placeholder="Jobs"
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim() || save.isPending}>
              {save.isPending ? <Spinner data-icon="inline-start" /> : null}
              {form?.mode === "rename" ? "Rename" : "Create folder"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface UploadReport {
  result: KbUploadResult;
  hidden: string[];
}

/** What an upload did: folders and entries made, and every file left out with the reason. */
function UploadReportDialog({
  report,
  onClose,
}: {
  report: UploadReport | null;
  onClose: () => void;
}) {
  const skipped = report
    ? [
        ...report.result.skipped,
        ...report.hidden.map((path) => ({ path, reason: "Hidden file, not sent" })),
      ]
    : [];
  const stats = report
    ? [
        {
          label: report.result.folders.length === 1 ? "folder" : "folders",
          value: report.result.folders.length,
        },
        {
          label: report.result.entries.length === 1 ? "entry" : "entries",
          value: report.result.entries.length,
        },
        { label: "skipped", value: skipped.length },
      ]
    : [];
  return (
    <Dialog open={report !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Upload finished</DialogTitle>
          <DialogDescription>
            {report && report.result.entries.length > 0
              ? "Each file became an entry; folders kept their structure."
              : "No entries were made from this upload."}
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-3 gap-2">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-lg border bg-muted/30 p-3">
              <dd className="font-heading text-2xl font-semibold tabular-nums">{stat.value}</dd>
              <dt className="text-xs text-muted-foreground">{stat.label}</dt>
            </div>
          ))}
        </dl>
        {skipped.length > 0 ? (
          <div className="min-w-0">
            <h3 className="mb-1.5 text-sm font-medium">Left out</h3>
            <ul className="max-h-56 divide-y overflow-y-auto rounded-lg border text-sm">
              {skipped.map((item) => (
                <li key={`${item.path}:${item.reason}`} className="grid gap-0.5 px-3 py-2">
                  <span className="font-mono text-xs break-all">{item.path}</span>
                  <span className="text-xs text-muted-foreground">{item.reason}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EntryRow({
  entry,
  index,
  showFolder,
  onOpen,
  onMove,
  onDelete,
}: {
  entry: KbEntrySummary;
  index: FolderIndex;
  showFolder: boolean;
  onOpen: () => void;
  onMove: (folderId: string | null) => void;
  onDelete: () => void;
}) {
  const folder = showFolder && entry.folderId ? index.path(entry.folderId) : "";
  return (
    <li className="group/entry relative flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/40 has-[button.entry-open:focus-visible]:bg-muted/40">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <button
            type="button"
            className="entry-open min-w-0 truncate text-left text-sm font-medium outline-none after:absolute after:inset-0 focus-visible:underline"
            onClick={onOpen}
          >
            {entry.title}
          </button>
          <Badge variant="outline" className="shrink-0">
            {KIND_LABELS[entry.kind]}
          </Badge>
        </div>
        {entry.preview ? (
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{entry.preview}</p>
        ) : null}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {folder ? (
            <span className="flex min-w-0 items-center gap-1">
              <Folder className="size-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{folder}</span>
            </span>
          ) : null}
          <span>Updated {timeAgo(entry.updatedAt)}</span>
          {entry.tags.map((tag) => (
            <span key={tag} className="rounded bg-muted px-1.5 py-0.5 text-[0.6875rem]">
              {tag}
            </span>
          ))}
        </div>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="relative z-[1] -mr-1.5 shrink-0"
            aria-label={`Actions for ${entry.title}`}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          <DropdownMenuItem onSelect={onOpen}>
            <Pencil />
            Edit
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <FolderInput />
              Move to
            </DropdownMenuSubTrigger>
            <MoveTargets
              index={index}
              current={entry.folderId}
              topLabel="No folder"
              onPick={onMove}
            />
          </DropdownMenuSub>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

/** The knowledge base: folders on the left, entries beside them, search, upload. */
export default function KnowledgePage() {
  const client = useQueryClient();
  const [selection, setSelection] = useState<Selection>("all");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [entryTarget, setEntryTarget] = useState<EntryTarget | null>(null);
  const [folderForm, setFolderForm] = useState<FolderForm>(null);
  const [deletingFolder, setDeletingFolder] = useState<KbFolder | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<KbEntrySummary | null>(null);
  const [report, setReport] = useState<UploadReport | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  const q = useDebounced(search.trim(), 250);
  const tree = useQuery({ queryKey: ["kb", "tree"], queryFn: api.kb.tree });
  const found = useQuery({
    queryKey: ["kb", "search", q],
    queryFn: () => api.kb.search(q),
    enabled: q !== "",
    placeholderData: keepPreviousData,
  });

  const folders = tree.data?.folders;
  const allEntries = tree.data?.entries;
  const index = useMemo(() => indexFolders(folders ?? []), [folders]);
  const counts = useMemo(() => {
    const map = new Map<string | null, number>();
    for (const entry of allEntries ?? []) {
      const key = entry.folderId && index.byId.has(entry.folderId) ? entry.folderId : null;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [allEntries, index]);
  const knownTags = useMemo(
    () => [...new Set((allEntries ?? []).flatMap((entry) => entry.tags))].sort(),
    [allEntries],
  );

  const currentFolder =
    selection !== "all" && selection !== "unfiled" ? (index.byId.get(selection) ?? null) : null;
  // A folder that was deleted (here or by an agent) drops the view back to everything.
  useEffect(() => {
    if (folders && selection !== "all" && selection !== "unfiled" && !index.byId.has(selection))
      setSelection("all");
  }, [folders, selection, index]);

  const uploadFolderId = currentFolder?.id ?? null;
  const uploadTarget = currentFolder ? `"${index.path(currentFolder.id)}"` : "the top level";

  const refresh = () => client.invalidateQueries({ queryKey: ["kb"] });
  const failed = (what: string) => (error: unknown) =>
    toast.error(what, { description: errorMessage(error) });

  const upload = useMutation({
    mutationFn: async (picked: Picked) => ({
      result: await api.kb.upload(picked.files, uploadFolderId),
      hidden: picked.hidden,
    }),
    onSuccess: (done) => {
      void refresh();
      setReport(done);
      if (uploadFolderId) setExpanded((current) => new Set(current).add(uploadFolderId));
    },
    onError: failed("The upload failed"),
  });

  const startUpload = (picked: Picked) => {
    if (upload.isPending) return;
    if (picked.files.length === 0) {
      if (picked.hidden.length > 0)
        setReport({ result: { folders: [], entries: [], skipped: [] }, hidden: picked.hidden });
      else toast.info("There were no files in what you picked.");
      return;
    }
    upload.mutate(picked);
  };

  const moveEntry = useMutation({
    mutationFn: (input: { entry: KbEntrySummary; folderId: string | null }) =>
      api.kb.updateEntry(input.entry.id, { folderId: input.folderId }),
    onSuccess: (entry) => {
      void refresh();
      toast.success(
        entry.folderId
          ? `Moved "${entry.title}" to ${index.path(entry.folderId) || "the folder"}`
          : `Moved "${entry.title}" out of its folder`,
      );
    },
    onError: failed("Could not move the entry"),
  });

  const moveFolder = useMutation({
    mutationFn: (input: { folder: KbFolder; parentId: string | null }) =>
      api.kb.updateFolder(input.folder.id, { parentId: input.parentId }),
    onSuccess: (folder) => {
      void refresh();
      if (folder.parentId) setExpanded((current) => new Set(current).add(folder.parentId ?? ""));
      toast.success(`Moved "${folder.name}"`);
    },
    onError: failed("Could not move the folder"),
  });

  const removeFolder = useMutation({
    mutationFn: (folder: KbFolder) => api.kb.removeFolder(folder.id),
    onSuccess: (_, folder) => {
      void refresh();
      toast.success(`Deleted "${folder.name}"`);
      setDeletingFolder(null);
    },
    onError: failed("Could not delete the folder"),
  });

  const removeEntry = useMutation({
    mutationFn: (entry: KbEntrySummary) => api.kb.removeEntry(entry.id),
    onSuccess: (_, entry) => {
      void refresh();
      toast.success(`Deleted "${entry.title}"`);
      setDeletingEntry(null);
      setEntryTarget(null);
    },
    onError: failed("Could not delete the entry"),
  });

  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const select = (next: Selection) => {
    setSelection(next);
    setSearch("");
    if (next !== "all" && next !== "unfiled") setExpanded((current) => new Set(current).add(next));
  };

  const onFolderAction = (action: FolderAction) => {
    if (action.type === "new-entry") setEntryTarget({ mode: "create", folderId: action.folder.id });
    else if (action.type === "new-folder")
      setFolderForm({ mode: "create", parentId: action.folder.id });
    else if (action.type === "rename") setFolderForm({ mode: "rename", folder: action.folder });
    else if (action.type === "move")
      moveFolder.mutate({ folder: action.folder, parentId: action.parentId });
    else setDeletingFolder(action.folder);
  };

  // ---- Drag and drop over the whole screen ----
  const onDragEnter = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth.current += 1;
    setDragging(true);
  };
  const onDragOver = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };
  const onDragLeave = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };
  const onDrop = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    // The entries are read from the event here, before anything is awaited.
    void pickedFromDrop(event.dataTransfer).then(startUpload);
  };

  // ---- What the list shows ----
  const searching = q !== "";
  const subfolders = currentFolder ? (index.children.get(currentFolder.id) ?? []) : [];
  const entries: KbEntrySummary[] = searching
    ? (found.data?.entries ?? [])
    : [...(allEntries ?? [])]
        .filter((entry) => {
          if (selection === "all") return true;
          const folderId = entry.folderId && index.byId.has(entry.folderId) ? entry.folderId : null;
          return selection === "unfiled" ? folderId === null : folderId === selection;
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const heading = searching
    ? `Results for "${q}"`
    : currentFolder
      ? currentFolder.name
      : selection === "unfiled"
        ? "No folder"
        : "All entries";
  const parentPath = currentFolder?.parentId ? index.path(currentFolder.parentId) : "";
  const deletingInside = deletingFolder
    ? (() => {
        const ids = index.subtree(deletingFolder.id);
        const inside = (allEntries ?? []).filter((e) => e.folderId && ids.has(e.folderId)).length;
        return { folders: ids.size - 1, entries: inside };
      })()
    : { folders: 0, entries: 0 };

  const newEntry = () => setEntryTarget({ mode: "create", folderId: uploadFolderId });

  const folderTree = (
    <FolderTree
      index={index}
      counts={counts}
      total={allEntries?.length ?? 0}
      selection={searching ? "" : selection}
      expanded={expanded}
      onToggle={toggle}
      onSelect={select}
      onAction={onFolderAction}
    />
  );

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the drop target for files; the Upload button does the same by keyboard.
    <div
      className="relative flex flex-1 flex-col gap-6"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <PageHeader
        title="Knowledge base"
        description="Everything about your work that a resume can draw on: experience notes, projects, achievements, documents. Agents build resumes from these entries."
      />
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        aria-label="Files to upload"
        onChange={(event) => {
          startUpload(pickedFromInput(event.target.files));
          event.target.value = "";
        }}
      />
      <input
        ref={folderInput}
        type="file"
        multiple
        hidden
        aria-label="Folder to upload"
        // Not in React's types: lets the picker choose folders, and fills webkitRelativePath.
        {...{ webkitdirectory: "", directory: "" }}
        onChange={(event) => {
          startUpload(pickedFromInput(event.target.files));
          event.target.value = "";
        }}
      />

      {/* Search and the actions as one bar. */}
      <div
        data-tour="knowledge-bar"
        className="flex items-center gap-1 rounded-xl border bg-card p-1 shadow-xs"
      >
        <InputGroup className="min-w-0 flex-1 border-transparent bg-transparent shadow-none dark:bg-transparent">
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label="Search the knowledge base"
            placeholder="Search titles, content and tags"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <InputGroupAddon align="inline-end">
            {found.isFetching && searching ? <Spinner /> : null}
            {search ? (
              <InputGroupButton
                size="icon-xs"
                aria-label="Clear the search"
                onClick={() => setSearch("")}
              >
                <X />
              </InputGroupButton>
            ) : null}
          </InputGroupAddon>
        </InputGroup>
        <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" disabled={upload.isPending} aria-label="Upload">
              {upload.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Upload data-icon="inline-start" />
              )}
              <span className="max-md:hidden">{upload.isPending ? "Uploading" : "Upload"}</span>
              <ChevronDown data-icon="inline-end" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-48">
            <DropdownMenuItem onSelect={() => fileInput.current?.click()}>
              <FileUp />
              Files
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => folderInput.current?.click()}>
              <FolderUp />A folder
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="ghost"
          aria-label="New folder"
          onClick={() => setFolderForm({ mode: "create", parentId: uploadFolderId })}
        >
          <FolderPlus data-icon="inline-start" />
          <span className="max-md:hidden">New folder</span>
        </Button>
        <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
        <Button onClick={newEntry} aria-label="New entry">
          <Plus data-icon="inline-start" />
          <span className="max-sm:hidden">New entry</span>
        </Button>
      </div>

      {tree.isPending ? (
        <div className="grid gap-4" aria-busy="true">
          <div className="space-y-2 rounded-xl border p-3 lg:hidden">
            {["a", "b", "c", "d", "e"].map((key) => (
              <Skeleton key={key} className="h-6" />
            ))}
          </div>
          <div className="space-y-3 rounded-xl border p-4">
            {["a", "b", "c", "d"].map((key) => (
              <div key={key} className="space-y-2">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            ))}
          </div>
        </div>
      ) : tree.isError ? (
        <ErrorState
          error={tree.error}
          title="The knowledge base could not be loaded"
          onRetry={() => tree.refetch()}
        />
      ) : (
        <div className="flex flex-col gap-4">
          {/* Folders live in the app's right sidebar; a narrow screen has no room for it. */}
          <PageAside>
            <p className="px-2 pt-2 pb-2 text-xs font-medium text-sidebar-foreground/70">Folders</p>
            {folderTree}
          </PageAside>
          <aside className="max-h-64 overflow-y-auto rounded-xl border bg-card p-2 lg:hidden">
            {folderTree}
          </aside>

          <section className="min-w-0 space-y-3" aria-label="Entries">
            <div className="overflow-hidden rounded-xl border bg-card">
              <div className="flex items-center gap-3 border-b px-4 py-3">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-heading text-sm font-medium">{heading}</h2>
                  <p className="truncate text-xs text-muted-foreground">
                    {searching
                      ? found.isPending
                        ? "Searching"
                        : plural(entries.length, "entry", "entries")
                      : [
                          parentPath ? `In ${parentPath}` : "",
                          plural(entries.length, "entry", "entries"),
                          subfolders.length > 0 ? plural(subfolders.length, "subfolder") : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                  </p>
                </div>
              </div>

              {!searching && subfolders.length > 0 ? (
                <ul className="flex flex-wrap gap-1.5 border-b px-4 py-2.5">
                  {subfolders.map((folder) => (
                    <li key={folder.id}>
                      <Button variant="outline" size="sm" onClick={() => select(folder.id)}>
                        <Folder data-icon="inline-start" />
                        {folder.name}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}

              {searching && found.isPending ? (
                <div className="space-y-4 p-4" aria-busy="true">
                  {["a", "b", "c"].map((key) => (
                    <div key={key} className="space-y-2">
                      <Skeleton className="h-4 w-2/5" />
                      <Skeleton className="h-3 w-4/5" />
                    </div>
                  ))}
                </div>
              ) : searching && found.isError ? (
                <ErrorState
                  className="rounded-none border-0"
                  error={found.error}
                  title="The search failed"
                  onRetry={() => found.refetch()}
                />
              ) : entries.length === 0 ? (
                searching ? (
                  <EmptyState
                    className="rounded-none border-0 bg-transparent"
                    icon={<SearchX />}
                    title="Nothing matches"
                    description={`No entry mentions "${q}" in its title, content or tags.`}
                  >
                    <Button variant="outline" onClick={() => setSearch("")}>
                      Clear the search
                    </Button>
                  </EmptyState>
                ) : (
                  <EmptyState
                    className="rounded-none border-0 bg-transparent"
                    icon={selection === "all" ? <BookOpenText /> : <Folder />}
                    title={
                      selection === "all" ? "Your knowledge base is empty" : "No entries here yet"
                    }
                    description={
                      selection === "all"
                        ? "Write an entry, or drop files and folders anywhere on this screen. Notes, old resumes, project write-ups: each file becomes an entry."
                        : "Write an entry, or drop files and folders here to upload them."
                    }
                  >
                    <Button onClick={newEntry}>
                      <FilePlus2 data-icon="inline-start" />
                      New entry
                    </Button>
                    <Button variant="outline" onClick={() => fileInput.current?.click()}>
                      <Upload data-icon="inline-start" />
                      Upload files
                    </Button>
                  </EmptyState>
                )
              ) : (
                <ul className="divide-y">
                  {entries.map((entry) => (
                    <EntryRow
                      key={entry.id}
                      entry={entry}
                      index={index}
                      showFolder={searching || selection === "all"}
                      onOpen={() => setEntryTarget({ mode: "edit", id: entry.id })}
                      onMove={(folderId) => moveEntry.mutate({ entry, folderId })}
                      onDelete={() => setDeletingEntry(entry)}
                    />
                  ))}
                </ul>
              )}
            </div>

            <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
              <Upload className="size-3.5 shrink-0" aria-hidden="true" />
              Drop files or whole folders anywhere to upload them into {uploadTarget}.
            </p>
          </section>
        </div>
      )}

      {dragging ? (
        <div
          className={cn(
            "pointer-events-none absolute inset-0 z-30 grid place-items-center rounded-xl border-2 border-dashed border-brand bg-background/85 backdrop-blur-sm",
          )}
          role="status"
        >
          <div className="flex flex-col items-center gap-2 px-6 text-center">
            <span className="grid size-12 place-items-center rounded-xl bg-brand text-brand-foreground">
              <FolderUp className="size-6" aria-hidden="true" />
            </span>
            <p className="font-heading text-lg font-medium">Drop to upload</p>
            <p className="text-sm text-muted-foreground">
              Files and folders go into {uploadTarget}. Folders keep their structure.
            </p>
          </div>
        </div>
      ) : null}

      <EntryDialog
        target={entryTarget}
        index={index}
        knownTags={knownTags}
        onClose={() => setEntryTarget(null)}
        onDelete={(entry: KbEntry) => setDeletingEntry(entry)}
      />
      <FolderDialog
        form={folderForm}
        index={index}
        onClose={() => setFolderForm(null)}
        onCreated={(folder) => {
          if (folder.parentId)
            setExpanded((current) => new Set(current).add(folder.parentId ?? ""));
        }}
      />
      <UploadReportDialog report={report} onClose={() => setReport(null)} />
      <ConfirmDialog
        open={deletingFolder !== null}
        onOpenChange={(open) => (open ? undefined : setDeletingFolder(null))}
        title={`Delete the folder "${deletingFolder?.name ?? ""}"?`}
        description={
          deletingInside.folders + deletingInside.entries > 0
            ? `This also deletes what is inside it: ${plural(deletingInside.entries, "entry", "entries")} and ${plural(deletingInside.folders, "subfolder")}. This cannot be undone.`
            : "The folder is empty. This cannot be undone."
        }
        confirmLabel="Delete folder"
        pending={removeFolder.isPending}
        onConfirm={() => (deletingFolder ? removeFolder.mutate(deletingFolder) : undefined)}
      />
      <ConfirmDialog
        open={deletingEntry !== null}
        onOpenChange={(open) => (open ? undefined : setDeletingEntry(null))}
        title="Delete this entry?"
        description={`"${deletingEntry?.title ?? ""}" will be gone. This cannot be undone.`}
        confirmLabel="Delete entry"
        pending={removeEntry.isPending}
        onConfirm={() => (deletingEntry ? removeEntry.mutate(deletingEntry) : undefined)}
      />
    </div>
  );
}
