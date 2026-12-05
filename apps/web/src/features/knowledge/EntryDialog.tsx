import { KB_KINDS, type KbEntry, type KbKind } from "@maiora/schema";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { errorMessage, fullDateTime } from "@/app/format";
import { ErrorState } from "@/components/blocks/States";
import { TagInput } from "@/components/blocks/TagInput";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { type FolderIndex, KIND_LABELS } from "./kb";

export type EntryTarget =
  | { mode: "create"; folderId: string | null }
  | { mode: "edit"; id: string };

const NO_FOLDER = "none";

interface Draft {
  title: string;
  kind: KbKind;
  tags: string[];
  folderId: string | null;
  content: string;
}

const emptyDraft = (folderId: string | null): Draft => ({
  title: "",
  kind: "note",
  tags: [],
  folderId,
  content: "",
});

const draftOf = (entry: KbEntry): Draft => ({
  title: entry.title,
  kind: entry.kind,
  tags: entry.tags,
  folderId: entry.folderId,
  content: entry.content,
});

const same = (a: Draft, b: Draft) =>
  a.title === b.title &&
  a.kind === b.kind &&
  a.folderId === b.folderId &&
  a.content === b.content &&
  a.tags.join("\n") === b.tags.join("\n");

/** Create or edit one knowledge base entry, in a large dialog. */
export function EntryDialog({
  target,
  index,
  knownTags,
  onClose,
  onDelete,
}: {
  target: EntryTarget | null;
  index: FolderIndex;
  knownTags: string[];
  onClose: () => void;
  onDelete: (entry: KbEntry) => void;
}) {
  const id = useId();
  const client = useQueryClient();
  const editId = target?.mode === "edit" ? target.id : null;
  const [draft, setDraft] = useState<Draft>(emptyDraft(null));
  const [initial, setInitial] = useState<Draft | null>(null);

  const entry = useQuery({
    queryKey: ["kb", "entry", editId],
    queryFn: () => api.kb.entry(editId ?? ""),
    enabled: editId !== null,
    staleTime: 0,
  });

  // Fill the form once per opening: at once for a new entry, when the entry arrives for an edit.
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on what is open, not on refetches.
  useEffect(() => {
    if (!target) return;
    if (target.mode === "create") {
      const blank = emptyDraft(target.folderId);
      setDraft(blank);
      setInitial(blank);
    } else if (entry.data && entry.data.id === target.id) {
      setDraft(draftOf(entry.data));
      setInitial(draftOf(entry.data));
    } else {
      setInitial(null);
    }
  }, [target, entry.data?.id, entry.data?.updatedAt]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const save = useMutation({
    mutationFn: () => {
      const body = { ...draft, title: draft.title.trim() };
      return editId ? api.kb.updateEntry(editId, body) : api.kb.createEntry(body);
    },
    onSuccess: (saved) => {
      void client.invalidateQueries({ queryKey: ["kb"] });
      toast.success(editId ? `Saved "${saved.title}"` : `Added "${saved.title}"`);
      onClose();
    },
    onError: (error) =>
      toast.error("Could not save the entry", { description: errorMessage(error) }),
  });

  const loading = editId !== null && initial === null && !entry.isError;
  const dirty = initial !== null && !same(draft, initial);
  const ready = draft.title.trim().length > 0 && initial !== null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready && !save.isPending) save.mutate();
  };

  const loaded = editId && entry.data?.id === editId ? entry.data : null;

  return (
    <Dialog open={target !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent
        className="flex max-h-[calc(100svh-2rem)] flex-col gap-0 p-0 sm:max-w-3xl"
        // Unsaved text is not thrown away by a stray click outside the dialog.
        onInteractOutside={(event) => (dirty ? event.preventDefault() : undefined)}
      >
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader className="border-b p-4 pr-12">
            <DialogTitle>{editId ? "Edit entry" : "New entry"}</DialogTitle>
            <DialogDescription>
              What you write here is what agents build resumes from. Plain text or Markdown.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {entry.isError && editId ? (
              <ErrorState
                error={entry.error}
                title="The entry could not be loaded"
                onRetry={() => entry.refetch()}
              />
            ) : loading ? (
              <div className="grid gap-4" aria-busy="true">
                <Skeleton className="h-8 w-full" />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Skeleton className="h-8" />
                  <Skeleton className="h-8" />
                </div>
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-64 w-full" />
              </div>
            ) : (
              <div className="grid gap-4">
                <Field>
                  <FieldLabel htmlFor={`${id}-title`}>Title</FieldLabel>
                  <Input
                    id={`${id}-title`}
                    value={draft.title}
                    maxLength={300}
                    autoFocus={!editId}
                    placeholder="Staff engineer at Acme, 2021 to 2024"
                    onChange={(event) => set("title", event.target.value)}
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor={`${id}-kind`}>Kind</FieldLabel>
                    <Select value={draft.kind} onValueChange={(v) => set("kind", v as KbKind)}>
                      <SelectTrigger id={`${id}-kind`} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {KB_KINDS.map((kind) => (
                          <SelectItem key={kind} value={kind}>
                            {KIND_LABELS[kind]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`${id}-folder`}>Folder</FieldLabel>
                    <Select
                      value={draft.folderId ?? NO_FOLDER}
                      onValueChange={(v) => set("folderId", v === NO_FOLDER ? null : v)}
                    >
                      <SelectTrigger id={`${id}-folder`} className="w-full min-w-0">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_FOLDER}>No folder</SelectItem>
                        {index.flat.map(({ folder }) => (
                          <SelectItem key={folder.id} value={folder.id}>
                            {index.path(folder.id)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
                <Field>
                  <FieldLabel htmlFor={`${id}-tags`}>Tags</FieldLabel>
                  <TagInput
                    id={`${id}-tags`}
                    value={draft.tags}
                    onChange={(tags) => set("tags", tags)}
                    suggestions={knownTags}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor={`${id}-content`}>Content</FieldLabel>
                  <Textarea
                    id={`${id}-content`}
                    value={draft.content}
                    maxLength={500_000}
                    spellCheck
                    placeholder={
                      "What you did, with numbers where you have them.\n\n- Led the migration of ...\n- Cut the build time from ... to ..."
                    }
                    className="min-h-64 resize-y font-mono text-[0.8125rem] leading-relaxed sm:min-h-80"
                    onChange={(event) => set("content", event.target.value)}
                  />
                </Field>
                {loaded ? (
                  <dl className="grid gap-x-6 gap-y-2 rounded-lg border bg-muted/30 p-3 text-xs sm:grid-cols-4">
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">File</dt>
                      <dd className="truncate font-medium" title={loaded.fileName ?? undefined}>
                        {loaded.fileName ?? "Written here"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Created</dt>
                      <dd className="font-medium">{fullDateTime(loaded.createdAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Updated</dt>
                      <dd className="font-medium">{fullDateTime(loaded.updatedAt)}</dd>
                    </div>
                  </dl>
                ) : null}
              </div>
            )}
          </div>

          <DialogFooter className="mx-0 mb-0 flex-row items-center p-4 sm:justify-between">
            {loaded ? (
              <Button
                type="button"
                variant="ghost"
                className="mr-auto text-destructive hover:text-destructive"
                onClick={() => onDelete(loaded)}
              >
                <Trash2 data-icon="inline-start" />
                Delete
              </Button>
            ) : (
              <span className="mr-auto" />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!ready || save.isPending || (editId !== null && !dirty)}
              >
                {save.isPending ? <Spinner data-icon="inline-start" /> : null}
                {editId ? "Save changes" : "Add entry"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
