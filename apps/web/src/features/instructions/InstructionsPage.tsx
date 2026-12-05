import type { Instruction } from "@maiora/schema";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Globe, ListChecks, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { errorMessage, plural, timeAgo } from "@/app/format";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type Target = { mode: "create" } | { mode: "edit"; instruction: Instruction } | null;

const ALL = "all";

/** Create or edit one instruction. */
function InstructionDialog({
  target,
  resumes,
  onClose,
}: {
  target: Target;
  resumes: Array<{ id: string; title: string }>;
  onClose: () => void;
}) {
  const id = useId();
  const client = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  /** "all", or a resume ID. */
  const [scope, setScope] = useState(ALL);
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    if (!target) return;
    const from = target.mode === "edit" ? target.instruction : null;
    setTitle(from?.title ?? "");
    setBody(from?.body ?? "");
    setScope(from?.scope === "resume" && from.resumeId ? from.resumeId : ALL);
    setEnabled(from?.enabled ?? true);
  }, [target]);

  const save = useMutation({
    mutationFn: (current: NonNullable<Target>) => {
      const input = {
        title: title.trim(),
        body: body.trim(),
        scope: scope === ALL ? ("all" as const) : ("resume" as const),
        resumeId: scope === ALL ? null : scope,
        enabled,
      };
      return current.mode === "edit"
        ? api.instructions.update(current.instruction.id, input)
        : api.instructions.create(input);
    },
    onSuccess: (_, current) => {
      void client.invalidateQueries({ queryKey: ["instructions"] });
      toast.success(current.mode === "edit" ? "Instruction saved" : "Instruction added");
      onClose();
    },
    onError: (error) =>
      toast.error("Could not save the instruction", { description: errorMessage(error) }),
  });

  const ready = title.trim().length > 0 && body.trim().length > 0;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (target && ready && !save.isPending) save.mutate(target);
  };
  // The resume an instruction points at may be in the trash, or gone: keep it choosable.
  const missing = scope !== ALL && !resumes.some((resume) => resume.id === scope);

  return (
    <Dialog open={target !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>
              {target?.mode === "edit" ? "Edit instruction" : "New instruction"}
            </DialogTitle>
            <DialogDescription>
              A standing rule, in plain words. Agents read it before they build or change a resume.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`${id}-title`}>Title</FieldLabel>
              <Input
                id={`${id}-title`}
                value={title}
                maxLength={200}
                autoFocus
                placeholder="Keep it to one page"
                onChange={(event) => setTitle(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-body`}>Instruction</FieldLabel>
              <Textarea
                id={`${id}-body`}
                value={body}
                maxLength={20_000}
                placeholder="Never go over one page. Cut the oldest roles first, and keep every bullet to two lines."
                className="min-h-36 resize-y"
                onChange={(event) => setBody(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-scope`}>Applies to</FieldLabel>
              <Select value={scope} onValueChange={setScope}>
                <SelectTrigger id={`${id}-scope`} className="w-full min-w-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All resumes</SelectItem>
                  {resumes.map((resume) => (
                    <SelectItem key={resume.id} value={resume.id}>
                      Only: {resume.title}
                    </SelectItem>
                  ))}
                  {missing ? (
                    <SelectItem value={scope}>Only: a resume not in the list</SelectItem>
                  ) : null}
                </SelectContent>
              </Select>
            </Field>
            <Field orientation="horizontal">
              <FieldContent>
                <FieldLabel htmlFor={`${id}-enabled`}>Enabled</FieldLabel>
                <FieldDescription>
                  Agents skip an instruction that is switched off.
                </FieldDescription>
              </FieldContent>
              <Switch id={`${id}-enabled`} checked={enabled} onCheckedChange={setEnabled} />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!ready || save.isPending}>
              {save.isPending ? <Spinner data-icon="inline-start" /> : null}
              {target?.mode === "edit" ? "Save changes" : "Add instruction"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Build instructions: the standing rules agents follow when they build resumes. */
export default function InstructionsPage() {
  const client = useQueryClient();
  const [target, setTarget] = useState<Target>(null);
  const [deleting, setDeleting] = useState<Instruction | null>(null);

  const list = useQuery({
    queryKey: ["instructions", "list"],
    queryFn: () => api.instructions.list(),
  });
  const resumes = useQuery({
    queryKey: ["resumes", "list", { q: "", filter: "all", tag: "" }],
    queryFn: () => api.resumes.list(),
  });
  const resumeOptions = resumes.data?.resumes ?? [];
  const titles = new Map(resumeOptions.map((resume) => [resume.id, resume.title]));

  const toggle = useMutation({
    mutationFn: (input: { id: string; enabled: boolean }) =>
      api.instructions.update(input.id, { enabled: input.enabled }),
    // The switch moves at once; a failure puts it back.
    onMutate: async (input) => {
      await client.cancelQueries({ queryKey: ["instructions", "list"] });
      const before = client.getQueryData<{ instructions: Instruction[] }>(["instructions", "list"]);
      if (before)
        client.setQueryData(["instructions", "list"], {
          instructions: before.instructions.map((item) =>
            item.id === input.id ? { ...item, enabled: input.enabled } : item,
          ),
        });
      return { before };
    },
    onError: (error, _input, context) => {
      if (context?.before) client.setQueryData(["instructions", "list"], context.before);
      toast.error("Could not change the instruction", { description: errorMessage(error) });
    },
    onSuccess: (instruction) =>
      toast.success(
        instruction.enabled
          ? `"${instruction.title}" is on`
          : `"${instruction.title}" is off: agents will skip it`,
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ["instructions"] }),
  });

  const remove = useMutation({
    mutationFn: (instruction: Instruction) => api.instructions.remove(instruction.id),
    onSuccess: (_, instruction) => {
      void client.invalidateQueries({ queryKey: ["instructions"] });
      toast.success(`Deleted "${instruction.title}"`);
      setDeleting(null);
    },
    onError: (error) =>
      toast.error("Could not delete the instruction", { description: errorMessage(error) }),
  });

  const items = list.data?.instructions ?? [];
  const active = items.filter((item) => item.enabled).length;

  return (
    <>
      <PageHeader
        title="Build instructions"
        description={
          list.data && items.length > 0
            ? `${plural(items.length, "instruction")}, ${active} switched on. Agents follow these every time they build or change a resume.`
            : "Standing rules that agents follow every time they build or change a resume."
        }
        actions={
          <Button data-tour="instructions-new" onClick={() => setTarget({ mode: "create" })}>
            <Plus data-icon="inline-start" />
            New instruction
          </Button>
        }
      />

      {list.isPending ? (
        <div className="grid gap-3" aria-busy="true">
          {["a", "b", "c"].map((key) => (
            <div key={key} className="space-y-3 rounded-xl border p-4">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-4/5" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          ))}
        </div>
      ) : list.isError ? (
        <ErrorState
          error={list.error}
          title="The instructions could not be loaded"
          onRetry={() => list.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ListChecks />}
          title="No instructions yet"
          description='Tell agents how you want your resumes built: "Keep it to one page", "Never invent numbers", "Use British spelling".'
        >
          <Button onClick={() => setTarget({ mode: "create" })}>
            <Plus data-icon="inline-start" />
            New instruction
          </Button>
        </EmptyState>
      ) : (
        <ul className="grid gap-3">
          {items.map((item) => {
            const scoped = item.scope === "resume";
            const resumeTitle = item.resumeId ? titles.get(item.resumeId) : undefined;
            return (
              <li
                key={item.id}
                className={cn(
                  "flex items-start gap-3 rounded-xl border bg-card p-4 transition-colors sm:gap-4",
                  !item.enabled && "bg-muted/30",
                )}
              >
                <Switch
                  className="mt-0.5"
                  checked={item.enabled}
                  aria-label={`${item.title}: enabled`}
                  onCheckedChange={(enabled) => toggle.mutate({ id: item.id, enabled })}
                />
                <div className={cn("min-w-0 flex-1", !item.enabled && "opacity-60")}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h2 className="min-w-0 truncate font-heading text-sm font-medium">
                      {item.title}
                    </h2>
                    <Badge variant={scoped ? "secondary" : "outline"} className="max-w-full">
                      {scoped ? <FileText aria-hidden="true" /> : <Globe aria-hidden="true" />}
                      <span className="truncate">
                        {scoped
                          ? (resumeTitle ??
                            (resumes.isPending ? "One resume" : "A resume in the trash"))
                          : "All resumes"}
                      </span>
                    </Badge>
                    {!item.enabled ? <Badge variant="outline">Off</Badge> : null}
                  </div>
                  <p className="mt-1.5 line-clamp-3 text-sm whitespace-pre-line text-muted-foreground">
                    {item.body}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Updated {timeAgo(item.updatedAt)}
                  </p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="-mt-1 -mr-1.5 shrink-0"
                      aria-label={`Actions for ${item.title}`}
                    >
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-36">
                    <DropdownMenuItem
                      onSelect={() => setTarget({ mode: "edit", instruction: item })}
                    >
                      <Pencil />
                      Edit
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(item)}>
                      <Trash2 />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      )}

      <InstructionDialog target={target} resumes={resumeOptions} onClose={() => setTarget(null)} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => (open ? undefined : setDeleting(null))}
        title="Delete this instruction?"
        description={`Agents will stop following "${deleting?.title ?? ""}". This cannot be undone.`}
        confirmLabel="Delete instruction"
        pending={remove.isPending}
        onConfirm={() => (deleting ? remove.mutate(deleting) : undefined)}
      />
    </>
  );
}
