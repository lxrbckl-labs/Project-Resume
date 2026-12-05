import type { ResumeSummary } from "@maiora/schema";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, FilePlus2, Sparkles } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { errorMessage } from "@/app/format";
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type Start = "empty" | "sample" | "copy";

const STARTS: Array<{ value: Start; label: string; hint: string; icon: typeof Copy }> = [
  { value: "empty", label: "Empty", hint: "A blank page", icon: FilePlus2 },
  { value: "sample", label: "Sample", hint: "Example content", icon: Sparkles },
  { value: "copy", label: "Duplicate", hint: "Copy a resume", icon: Copy },
];

/** "New resume": a title, where to start from, and tags. Opens the editor when it is made. */
export function NewResumeDialog({
  open,
  onOpenChange,
  knownTags,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  knownTags: string[];
}) {
  const id = useId();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [start, setStart] = useState<Start>("empty");
  const [sourceId, setSourceId] = useState("");
  const [tags, setTags] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setTitle("");
      setStart("empty");
      setSourceId("");
      setTags([]);
    }
  }, [open]);

  const sources = useQuery({
    queryKey: ["resumes", "list", { q: "", filter: "all", tag: "" }],
    queryFn: () => api.resumes.list(),
    enabled: open,
  });
  const options = sources.data?.resumes ?? [];

  const create = useMutation({
    mutationFn: () =>
      api.resumes.create({
        title: title.trim(),
        tags,
        ...(start === "sample" ? { sample: true } : {}),
        ...(start === "copy" ? { fromResumeId: sourceId } : {}),
      }),
    onSuccess: (resume) => {
      void client.invalidateQueries({ queryKey: ["resumes"] });
      toast.success(`Created "${resume.title}"`);
      onOpenChange(false);
      navigate(`/resumes/${resume.id}`);
    },
    onError: (error) =>
      toast.error("Could not create the resume", { description: errorMessage(error) }),
  });

  const ready = title.trim().length > 0 && (start !== "copy" || sourceId !== "");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready && !create.isPending) create.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>New Resume</DialogTitle>
            <DialogDescription>
              Give it a name you will recognise. You can change everything later.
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
                placeholder="Senior engineer, base resume"
                onChange={(event) => setTitle(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel id={`${id}-start`}>Start from</FieldLabel>
              <div
                role="radiogroup"
                aria-labelledby={`${id}-start`}
                className="grid grid-cols-3 gap-2"
              >
                {STARTS.map((option) => (
                  // biome-ignore lint/a11y/useSemanticElements: styled cards acting as radios.
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={start === option.value}
                    disabled={option.value === "copy" && sources.isSuccess && options.length === 0}
                    className={cn(
                      "flex flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
                      start === option.value
                        ? "border-foreground/40 bg-muted"
                        : "hover:bg-muted/50",
                    )}
                    onClick={() => setStart(option.value)}
                  >
                    <option.icon className="size-4 text-muted-foreground" aria-hidden="true" />
                    <span className="text-sm font-medium">{option.label}</span>
                    <span className="text-xs text-muted-foreground">{option.hint}</span>
                  </button>
                ))}
              </div>
            </Field>
            {start === "copy" ? (
              <Field>
                <FieldLabel htmlFor={`${id}-source`}>Resume to copy</FieldLabel>
                <Select value={sourceId} onValueChange={setSourceId}>
                  <SelectTrigger id={`${id}-source`} className="w-full">
                    <SelectValue placeholder="Choose a resume" />
                  </SelectTrigger>
                  <SelectContent>
                    {options.map((resume) => (
                      <SelectItem key={resume.id} value={resume.id}>
                        {resume.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            ) : null}
            <Field>
              <FieldLabel htmlFor={`${id}-tags`}>Tags</FieldLabel>
              <TagInput id={`${id}-tags`} value={tags} onChange={setTags} suggestions={knownTags} />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!ready || create.isPending}>
              {create.isPending ? <Spinner data-icon="inline-start" /> : null}
              Create resume
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Rename, or edit the tags of, one resume. `mode` picks which field is shown. */
export function EditResumeDialog({
  resume,
  mode,
  onClose,
  knownTags,
}: {
  resume: ResumeSummary | null;
  mode: "rename" | "tags";
  onClose: () => void;
  knownTags: string[];
}) {
  const id = useId();
  const client = useQueryClient();
  const [title, setTitle] = useState("");
  const [tags, setTags] = useState<string[]>([]);

  useEffect(() => {
    if (resume) {
      setTitle(resume.title);
      setTags(resume.tags);
    }
  }, [resume]);

  const save = useMutation({
    mutationFn: (target: ResumeSummary) =>
      api.resumes.update(target.id, mode === "rename" ? { title: title.trim() } : { tags }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["resumes"] });
      toast.success(mode === "rename" ? "Renamed" : "Tags saved");
      onClose();
    },
    onError: (error) => toast.error("Could not save", { description: errorMessage(error) }),
  });

  const ready = mode === "tags" || title.trim().length > 0;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (resume && ready && !save.isPending) save.mutate(resume);
  };

  return (
    <Dialog open={resume !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>{mode === "rename" ? "Rename resume" : "Edit tags"}</DialogTitle>
            <DialogDescription>
              {mode === "rename"
                ? "The title is only for you: it is not printed on the resume."
                : `Tags group your resumes in the list. Editing "${resume?.title ?? ""}".`}
            </DialogDescription>
          </DialogHeader>
          {mode === "rename" ? (
            <Field>
              <FieldLabel htmlFor={`${id}-title`}>Title</FieldLabel>
              <Input
                id={`${id}-title`}
                value={title}
                maxLength={200}
                autoFocus
                onChange={(event) => setTitle(event.target.value)}
              />
            </Field>
          ) : (
            <Field>
              <FieldLabel htmlFor={`${id}-tags`}>Tags</FieldLabel>
              <TagInput id={`${id}-tags`} value={tags} onChange={setTags} suggestions={knownTags} />
            </Field>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!ready || save.isPending}>
              {save.isPending ? <Spinner data-icon="inline-start" /> : null}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
