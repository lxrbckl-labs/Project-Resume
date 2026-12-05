/** The slim bar over the editor: where you are, whether it is saved, and the document actions. */
import { useMutation } from "@tanstack/react-query";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  ChevronDownIcon,
  CloudCheckIcon,
  CloudOffIcon,
  DownloadIcon,
  HistoryIcon,
  LockIcon,
  MoreVerticalIcon,
  Share2Icon,
  Undo2Icon,
} from "lucide-react";
import { type FormEvent, useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ApiFailure, api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useEditor, useEditorNav, useEditorStore } from "./context";
import { errorMessage, useApplyResume } from "./hooks";
import { IconButton, TagInput, TextField } from "./ui";

function useOnline(): boolean {
  return useSyncExternalStore(
    (notify) => {
      window.addEventListener("online", notify);
      window.addEventListener("offline", notify);
      return () => {
        window.removeEventListener("online", notify);
        window.removeEventListener("offline", notify);
      };
    },
    () => navigator.onLine,
  );
}

function SaveState() {
  const store = useEditorStore();
  const status = useEditor((state) => state.status);
  const dirty = useEditor((state) => state.dirty);
  const conflict = useEditor((state) => state.conflict);
  const readOnly = useEditor((state) => state.meta.trashedAt !== null);
  const online = useOnline();

  const state = readOnly
    ? { label: "Read only", icon: <LockIcon />, tone: "" }
    : conflict
      ? { label: "Not saved", icon: <AlertCircleIcon />, tone: "text-destructive" }
      : status === "error"
        ? {
            label: online ? "Saving failed" : "Offline",
            icon: <CloudOffIcon />,
            tone: "text-destructive",
          }
        : status === "saving" || dirty
          ? { label: "Saving…", icon: <Spinner />, tone: "" }
          : { label: "Saved", icon: <CloudCheckIcon />, tone: "" };

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            role="status"
            aria-label={state.label}
            className={cn(
              "inline-flex size-6 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-4",
              state.tone,
            )}
          >
            {state.icon}
          </span>
        </TooltipTrigger>
        <TooltipContent>{state.label}</TooltipContent>
      </Tooltip>
      {status === "error" && !readOnly && !conflict ? (
        <Button variant="outline" size="xs" onClick={() => void store.flush()}>
          Retry
        </Button>
      ) : null}
    </>
  );
}

function TitleControl() {
  const store = useEditorStore();
  const title = useEditor((state) => state.meta.title);
  const tags = useEditor((state) => state.meta.tags);
  const { sync } = useApplyResume();
  const [open, setOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftTags, setDraftTags] = useState(tags);

  const save = useMutation({
    mutationFn: () => api.resumes.update(store.id, { title: draftTitle.trim(), tags: draftTags }),
    onSuccess: (resume) => {
      sync(resume);
      setOpen(false);
    },
    onError: (error) =>
      toast.error("The resume could not be renamed.", { description: errorMessage(error) }),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (draftTitle.trim()) save.mutate();
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDraftTitle(title);
          setDraftTags(tags);
        }
        setOpen(next);
      }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Rename “${title}” or change its tags`}
              className="h-6 min-w-0 shrink gap-1 rounded-md px-2 text-[0.8rem] font-semibold"
            >
              <span className="truncate">{title}</span>
              <ChevronDownIcon className="text-muted-foreground" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Rename and tag</TooltipContent>
      </Tooltip>
      <PopoverContent align="start" className="w-80 p-3">
        <form onSubmit={submit} className="flex flex-col gap-3">
          <TextField
            label="Title"
            value={draftTitle}
            onChange={setDraftTitle}
            maxLength={200}
            required
            autoFocus
          />
          <TagInput
            label="Tags"
            value={draftTags}
            onChange={setDraftTags}
            placeholder="Add a tag and press Enter"
            max={20}
          />
          <div className="flex justify-end gap-1.5">
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={save.isPending || !draftTitle.trim()}>
              {save.isPending ? <Spinner /> : null} Save
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}

export function TopBar() {
  const store = useEditorStore();
  const nav = useEditorNav();
  const title = useEditor((state) => state.meta.title);
  const tags = useEditor((state) => state.meta.tags);
  const readOnly = useEditor((state) => state.meta.trashedAt !== null);
  const { adopt } = useApplyResume();

  useEffect(() => {
    const previous = document.title;
    document.title = `${title} · Maiora`;
    return () => {
      document.title = previous;
    };
  }, [title]);

  const undo = useMutation({
    mutationFn: async () => {
      await store.flush();
      return api.resumes.undo(store.id);
    },
    onSuccess: (resume) => {
      adopt(resume);
      toast.success("Undid the last change.");
    },
    onError: (error) => {
      if (error instanceof ApiFailure && error.status === 409) toast("There is nothing to undo.");
      else toast.error("Undo failed.", { description: errorMessage(error) });
    },
  });

  const download = async () => {
    const url = api.resumes.pdfUrl(store.id);
    if (!store.getState().dirty) {
      window.open(url, "_blank", "noopener");
      return;
    }
    // Open the tab while the click still counts as a user gesture, then point it at the PDF.
    const tab = window.open("about:blank", "_blank");
    await store.flush();
    if (store.getState().dirty) {
      tab?.close();
      toast.error("The latest changes are not saved yet, so the PDF would be out of date.");
      return;
    }
    if (tab) tab.location.href = url;
    else window.location.assign(url);
  };

  return (
    <header className="flex h-12 shrink-0 items-center gap-1 border-b bg-background px-2 sm:gap-2">
      <IconButton
        label="All resumes"
        variant="outline"
        className="size-[2.125rem] rounded-lg bg-card shadow-xs [&_svg]:size-3.5"
        asChild
      >
        <Link to="/">
          <ArrowLeftIcon />
        </Link>
      </IconButton>
      {/* One bar: whether it is saved, the title, then the tags, all the same height. */}
      <div className="flex min-w-0 items-center gap-0.5 rounded-lg border bg-card p-1 shadow-xs">
        <SaveState />
        <TitleControl />
        {tags.length > 0 ? (
          <div className="hidden min-w-0 items-center gap-0.5 overflow-hidden xl:flex">
            <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
            {tags.slice(0, 3).map((tag) => (
              <Badge key={tag} variant="secondary" className="h-6 rounded-md">
                {tag}
              </Badge>
            ))}
            {tags.length > 3 ? (
              <Badge variant="outline" className="h-6 rounded-md">
                +{tags.length - 3}
              </Badge>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex-1" />

      {/* The actions as one bar, the same height as the title bar. */}
      <div className="flex shrink-0 items-center gap-0.5 rounded-lg border bg-card p-1 shadow-xs">
        <IconButton
          label="Undo the last saved change"
          size="icon-xs"
          className="rounded-md [&_svg]:size-3.5"
          disabled={undo.isPending || readOnly}
          onClick={() => undo.mutate()}
        >
          {undo.isPending ? <Spinner /> : <Undo2Icon />}
        </IconButton>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 rounded-md px-2 text-[0.8rem] max-md:hidden"
          onClick={() => nav.goTo("design", "history")}
        >
          <HistoryIcon /> History
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 rounded-md px-2 text-[0.8rem] max-md:hidden"
          onClick={() => nav.goTo("design", "sharing")}
        >
          <Share2Icon /> Share
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="More actions"
              className="rounded-md md:hidden [&_svg]:size-3.5"
            >
              <MoreVerticalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onSelect={() => nav.goTo("design", "history")}>
              <HistoryIcon /> History
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => nav.goTo("design", "sharing")}>
              <Share2Icon /> Share
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="sm"
              className="h-6 rounded-md px-2 text-[0.8rem]"
              onClick={() => void download()}
              aria-label="Download PDF"
            >
              <DownloadIcon /> <span className="max-sm:hidden">Download PDF</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Download the resume as a PDF</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
