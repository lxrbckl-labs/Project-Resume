/** The build instructions agents follow for this resume: the global ones, and its own. */
import type { Instruction } from "@maiora/schema";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ListChecksIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { sectionDomId, useEditorStore } from "../context";
import { errorMessage, instructionsKey } from "../hooks";
import { IconButton, LabeledField, PaneSection, TextField } from "../ui";

type Editing = { instruction: Instruction | null };

function InstructionDialog({
  editing,
  resumeId,
  onClose,
}: {
  editing: Editing;
  resumeId: string;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [title, setTitle] = useState(editing.instruction?.title ?? "");
  const [body, setBody] = useState(editing.instruction?.body ?? "");

  const save = useMutation({
    mutationFn: () =>
      editing.instruction
        ? api.instructions.update(editing.instruction.id, {
            title: title.trim(),
            body: body.trim(),
          })
        : api.instructions.create({
            title: title.trim(),
            body: body.trim(),
            scope: "resume",
            resumeId,
            enabled: true,
          }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["instructions"] });
      onClose();
    },
    onError: (error) =>
      toast.error("The instruction could not be saved.", { description: errorMessage(error) }),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (title.trim() && body.trim()) save.mutate();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{editing.instruction ? "Edit instruction" : "New instruction"}</DialogTitle>
        <DialogDescription>
          Agents read this before they change this resume. Write it as you would brief a person.
        </DialogDescription>
      </DialogHeader>
      <TextField
        label="Title"
        placeholder="Keep it to one page"
        value={title}
        onChange={setTitle}
        required
        autoFocus
      />
      <LabeledField label="Instruction">
        <Textarea
          aria-label="Instruction"
          placeholder="Lead with platform work. Never mention salary. British spelling."
          value={body}
          onChange={(event) => setBody(event.target.value)}
          required
          className="max-h-72 min-h-32"
        />
      </LabeledField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending || !title.trim() || !body.trim()}>
          {save.isPending ? <Spinner /> : null}
          {editing.instruction ? "Save" : "Add instruction"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function Row({
  instruction,
  onEdit,
  onDelete,
}: {
  instruction: Instruction;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const client = useQueryClient();
  const own = instruction.scope === "resume";
  const toggle = useMutation({
    mutationFn: (enabled: boolean) => api.instructions.update(instruction.id, { enabled }),
    onSettled: () => client.invalidateQueries({ queryKey: ["instructions"] }),
    onError: (error) =>
      toast.error("The instruction could not be changed.", { description: errorMessage(error) }),
  });
  const enabled = toggle.isPending
    ? (toggle.variables ?? instruction.enabled)
    : instruction.enabled;

  return (
    <li className="rounded-lg border bg-card p-2.5">
      <div className="flex items-center gap-2">
        <p
          className={cn(
            "min-w-0 flex-1 truncate text-sm font-medium",
            !enabled && "text-muted-foreground",
          )}
        >
          {instruction.title}
        </p>
        {own ? (
          <>
            <Switch
              size="sm"
              aria-label={`${instruction.title}: enabled`}
              checked={enabled}
              onCheckedChange={(next) => toggle.mutate(next)}
            />
            <IconButton label={`Edit ${instruction.title}`} size="icon-xs" onClick={onEdit}>
              <PencilIcon />
            </IconButton>
            <IconButton label={`Delete ${instruction.title}`} size="icon-xs" onClick={onDelete}>
              <Trash2Icon />
            </IconButton>
          </>
        ) : (
          <>
            {enabled ? null : <Badge variant="outline">Off</Badge>}
            <Badge variant="secondary">All resumes</Badge>
          </>
        )}
      </div>
      <p
        className={cn(
          "mt-1 line-clamp-3 text-xs leading-relaxed whitespace-pre-line text-muted-foreground",
          !enabled && "opacity-70",
        )}
      >
        {instruction.body}
      </p>
    </li>
  );
}

export function InstructionsPanel() {
  const store = useEditorStore();
  const client = useQueryClient();
  const id = store.id;
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleting, setDeleting] = useState<Instruction | null>(null);

  const list = useQuery({
    queryKey: instructionsKey(id),
    queryFn: () => api.instructions.list(id),
  });

  const remove = useMutation({
    mutationFn: (instruction: Instruction) => api.instructions.remove(instruction.id),
    onSuccess: () => client.invalidateQueries({ queryKey: ["instructions"] }),
    onError: (error) =>
      toast.error("The instruction could not be deleted.", { description: errorMessage(error) }),
  });

  const instructions = list.data?.instructions ?? [];
  const own = instructions.filter((instruction) => instruction.scope === "resume");
  const global = instructions.filter((instruction) => instruction.scope === "all");

  return (
    <PaneSection
      id={sectionDomId("design", "instructions")}
      icon={<ListChecksIcon />}
      title="Instructions"
      actions={
        <IconButton
          label="New instruction for this resume"
          onClick={() => setEditing({ instruction: null })}
        >
          <PlusIcon />
        </IconButton>
      }
    >
      <div className="flex flex-col gap-3">
        {list.isPending ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : list.isError ? (
          <p className="text-sm text-muted-foreground">
            The instructions could not be loaded.{" "}
            <button
              type="button"
              className="underline underline-offset-2"
              onClick={() => list.refetch()}
            >
              Try again
            </button>
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <p className="text-xs font-medium text-muted-foreground">For this resume</p>
              {own.length > 0 ? (
                <ul className="flex flex-col gap-1.5">
                  {own.map((instruction) => (
                    <Row
                      key={instruction.id}
                      instruction={instruction}
                      onEdit={() => setEditing({ instruction })}
                      onDelete={() => setDeleting(instruction)}
                    />
                  ))}
                </ul>
              ) : (
                <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                  No instructions only for this resume yet.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground">For all resumes</p>
                <Link
                  to="/instructions"
                  className="rounded-sm text-xs text-muted-foreground underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Manage
                </Link>
              </div>
              {global.length > 0 ? (
                <ul className="flex flex-col gap-1.5">
                  {global.map((instruction) => (
                    <Row
                      key={instruction.id}
                      instruction={instruction}
                      onEdit={() => {}}
                      onDelete={() => {}}
                    />
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">None.</p>
              )}
            </div>
          </>
        )}
      </div>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          {editing ? (
            <InstructionDialog
              key={editing.instruction?.id ?? "new"}
              editing={editing}
              resumeId={id}
              onClose={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Agents will stop following this instruction. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleting) remove.mutate(deleting);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PaneSection>
  );
}
