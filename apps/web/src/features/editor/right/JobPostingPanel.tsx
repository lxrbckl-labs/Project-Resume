/** The job posting this resume is tailored to: fetch it from a link, or paste its text. */
import { useMutation } from "@tanstack/react-query";
import {
  CheckIcon,
  CopyIcon,
  DownloadCloudIcon,
  ExternalLinkIcon,
  InfoIcon,
  TargetIcon,
} from "lucide-react";
import { type FormEvent, useState } from "react";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { sectionDomId, useEditor, useEditorStore } from "../context";
import { errorMessage, useApplyResume } from "../hooks";
import { copyText, formatDateTime, timeAgo } from "../lib";
import { IconButton, LabeledField, PaneSection, TextField } from "../ui";

function PostingForm({ onDone, onCancel }: { onDone: () => void; onCancel?: () => void }) {
  const store = useEditorStore();
  const { sync } = useApplyResume();
  const [url, setUrl] = useState("");
  const [paste, setPaste] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");

  const save = useMutation({
    mutationFn: async (mode: "fetch" | "paste") => {
      await store.flush();
      const link = url.trim();
      return api.resumes.setJobPosting(
        store.id,
        mode === "fetch"
          ? { url: link }
          : {
              text,
              ...(link ? { url: link } : {}),
              ...(title.trim() ? { title: title.trim() } : {}),
              ...(company.trim() ? { company: company.trim() } : {}),
            },
      );
    },
    onSuccess: (resume) => {
      sync(resume);
      toast.success("Job posting saved.");
      onDone();
    },
    onError: (error, mode) => {
      if (mode === "fetch") {
        setPaste(true);
        setReason(errorMessage(error));
      } else {
        toast.error("The posting could not be saved.", { description: errorMessage(error) });
      }
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (paste) {
      if (text.trim()) save.mutate("paste");
    } else if (url.trim()) save.mutate("fetch");
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <TextField
        label="Link to the posting"
        type="url"
        inputMode="url"
        placeholder="https://jobs.example.com/senior-engineer"
        value={url}
        onChange={setUrl}
      />
      {paste ? (
        <>
          {reason ? (
            <div className="flex gap-2 rounded-lg border bg-muted/40 p-2.5 text-xs leading-relaxed">
              <InfoIcon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
              <p>
                <span className="font-medium">The page could not be read.</span> {reason}
                {/paste/i.test(reason) ? "" : " Paste the text of the posting below instead."}
              </p>
            </div>
          ) : null}
          <LabeledField label="Text of the posting">
            <Textarea
              aria-label="Text of the posting"
              placeholder="Paste the job description here"
              value={text}
              onChange={(event) => setText(event.target.value)}
              className="max-h-64 min-h-32"
            />
          </LabeledField>
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Job title (optional)" value={title} onChange={setTitle} />
            <TextField label="Company (optional)" value={company} onChange={setCompany} />
          </div>
        </>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {paste ? (
          <Button type="submit" size="sm" disabled={save.isPending || text.trim() === ""}>
            {save.isPending ? <Spinner /> : null} Save posting
          </Button>
        ) : (
          <Button type="submit" size="sm" disabled={save.isPending || url.trim() === ""}>
            {save.isPending ? <Spinner /> : <DownloadCloudIcon />} Fetch posting
          </Button>
        )}
        {paste ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={save.isPending || url.trim() === ""}
            onClick={() => save.mutate("fetch")}
          >
            Try the link again
          </Button>
        ) : (
          <Button type="button" variant="ghost" size="sm" onClick={() => setPaste(true)}>
            Paste the text instead
          </Button>
        )}
        {onCancel ? (
          <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function TailorHint() {
  const id = useEditor((state) => state.meta.id);
  const title = useEditor((state) => state.meta.title);
  const [copied, setCopied] = useState(false);
  const prompt = `Tailor resume ${id} ("${title}") to its job posting, following my build instructions.`;
  return (
    <div className="rounded-lg border bg-muted/30 p-3">
      <p className="text-xs leading-relaxed text-muted-foreground">
        An agent connected through MCP tailors this resume to the posting, using your knowledge
        base. Give it a prompt like this:
      </p>
      <div className="mt-2 flex items-start gap-1 rounded-md border bg-background p-2">
        <code className="min-w-0 flex-1 font-mono text-xs leading-relaxed break-words">
          {prompt}
        </code>
        <IconButton
          label={copied ? "Copied" : "Copy the prompt"}
          size="icon-xs"
          onClick={async () => {
            if (await copyText(prompt)) {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            } else toast.error("Copying is not allowed in this browser.");
          }}
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
        </IconButton>
      </div>
    </div>
  );
}

export function JobPostingPanel() {
  const store = useEditorStore();
  const posting = useEditor((state) => state.meta.jobPosting);
  const { sync } = useApplyResume();
  const [replacing, setReplacing] = useState(false);

  const remove = useMutation({
    mutationFn: async () => {
      await store.flush();
      return api.resumes.clearJobPosting(store.id);
    },
    onSuccess: (resume) => {
      sync(resume);
      toast.success("Job posting removed.");
    },
    onError: (error) =>
      toast.error("The posting could not be removed.", { description: errorMessage(error) }),
  });

  return (
    <PaneSection id={sectionDomId("design", "job")} icon={<TargetIcon />} title="Job posting">
      <div className="flex flex-col gap-3">
        {posting && !replacing ? (
          <>
            <div className="flex flex-col gap-1">
              <div className="flex items-start gap-2">
                <p className="min-w-0 flex-1 text-sm font-medium">
                  {posting.title || "Untitled posting"}
                </p>
                <Badge variant="outline">
                  {posting.origin === "fetched" ? "Fetched" : "Pasted"}
                </Badge>
              </div>
              {posting.company ? (
                <p className="text-sm text-muted-foreground">{posting.company}</p>
              ) : null}
              {posting.url ? (
                <a
                  href={posting.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="flex w-fit max-w-full items-center gap-1 rounded-sm text-xs text-muted-foreground underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="truncate">{posting.url}</span>
                  <ExternalLinkIcon className="size-3 shrink-0" />
                </a>
              ) : null}
              <p className="text-xs text-muted-foreground" title={formatDateTime(posting.savedAt)}>
                Saved {timeAgo(posting.savedAt)}
              </p>
            </div>
            <Textarea
              readOnly
              aria-label="Text of the job posting"
              value={posting.text}
              className="max-h-56 min-h-24 resize-none bg-muted/30 text-xs leading-relaxed"
            />
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setReplacing(true)}>
                Replace
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="sm" disabled={remove.isPending}>
                    Remove
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Remove the job posting?</AlertDialogTitle>
                    <AlertDialogDescription>
                      The resume itself stays as it is. Agents will no longer see what it was
                      tailored to.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction variant="destructive" onClick={() => remove.mutate()}>
                      Remove posting
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </>
        ) : (
          <PostingForm
            onDone={() => setReplacing(false)}
            onCancel={posting ? () => setReplacing(false) : undefined}
          />
        )}
        <TailorHint />
      </div>
    </PaneSection>
  );
}
