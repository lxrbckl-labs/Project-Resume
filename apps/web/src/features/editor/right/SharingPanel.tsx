/**
 * Public links to this resume, with how often each was opened, and private notes on who it went
 * to.
 */
import type { ShareLink } from "@resume/schema";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BanIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  EyeIcon,
  LinkIcon,
  Share2Icon,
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
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { sectionDomId, useEditor, useEditorStore } from "../context";
import { errorMessage, sharesKey } from "../hooks";
import { copyText, formatDateTime, timeAgo } from "../lib";
import { IconButton, PaneSection } from "../ui";

const absoluteUrl = (share: ShareLink): string => {
  try {
    return new URL(share.url || `/r/${share.token}`, window.location.origin).href;
  } catch {
    return share.url;
  }
};

function ViewsDialog({ share, onClose }: { share: ShareLink | null; onClose: () => void }) {
  const views = useQuery({
    queryKey: ["share", share?.id, "views"],
    queryFn: () => api.shares.views(share?.id ?? ""),
    enabled: share !== null,
  });
  return (
    <Dialog open={share !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Views of “{share?.name}”</DialogTitle>
          <DialogDescription>
            Newest first, up to 200. Link-preview bots are left out.
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-4 min-h-0 flex-1 overflow-y-auto px-4">
          {views.isPending ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : views.isError ? (
            <p className="text-sm text-muted-foreground">The views could not be loaded.</p>
          ) : views.data.views.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Nobody has opened this link yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Device</TableHead>
                  <TableHead>Came from</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {views.data.views.map((view) => (
                  <TableRow key={view.id}>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(view.viewedAt)}
                    </TableCell>
                    <TableCell>{view.device || "Unknown"}</TableCell>
                    <TableCell className="max-w-48 truncate text-muted-foreground">
                      {view.referrer || "Direct"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * One link as one bar: its name, its view count (which opens the view log), then copy, open and
 * revoke. The address itself is not shown; the copy button is how it leaves the app.
 */
function ShareBar({
  share,
  onViews,
  onRevoke,
}: {
  share: ShareLink;
  onViews: () => void;
  onRevoke: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const url = absoluteUrl(share);
  const revoked = share.revokedAt !== null;
  const copy = async () => {
    if (await copyText(url)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } else toast.error("Copying is not allowed in this browser.");
  };
  const stats = [
    `${share.views30d} ${share.views30d === 1 ? "view" : "views"} in 30 days`,
    `${share.viewsTotal} in total`,
    share.lastViewedAt ? `last viewed ${timeAgo(share.lastViewedAt)}` : "not viewed yet",
    `created ${timeAgo(share.createdAt)}`,
  ].join(" · ");
  return (
    <li
      className={cn(
        "flex items-center gap-0.5 rounded-xl border bg-card p-1 shadow-xs",
        revoked && "bg-transparent opacity-60 shadow-none",
      )}
    >
      <p className="min-w-0 flex-1 truncate px-2 text-sm font-medium" title={share.name}>
        {share.name}
      </p>
      {revoked ? <Badge variant="outline">Revoked</Badge> : null}
      <IconButton label={stats} size="sm" className="px-2 tabular-nums" onClick={onViews}>
        <EyeIcon /> {share.views30d}
      </IconButton>
      {revoked ? null : (
        <>
          <span aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-border" />
          <IconButton
            label={copied ? "Copied" : "Copy the link"}
            className={cn(
              copied && "text-emerald-600 hover:text-emerald-600 dark:text-emerald-400",
            )}
            onClick={copy}
          >
            <span
              key={copied ? "copied" : "copy"}
              className="inline-flex animate-in duration-200 fade-in zoom-in-50"
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
            </span>
          </IconButton>
          <IconButton label="Open the link in a new tab" asChild>
            <a href={url} target="_blank" rel="noreferrer noopener">
              <ExternalLinkIcon />
            </a>
          </IconButton>
          <IconButton
            label="Revoke the link"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={onRevoke}
          >
            <BanIcon />
          </IconButton>
        </>
      )}
    </li>
  );
}

export function SharingPanel() {
  const store = useEditorStore();
  const client = useQueryClient();
  const id = store.id;
  const notes = useEditor((state) => state.data.metadata.notes);
  const readOnly = useEditor((state) => state.meta.trashedAt !== null);
  const [name, setName] = useState("");
  const [viewing, setViewing] = useState<ShareLink | null>(null);
  const [revoking, setRevoking] = useState<ShareLink | null>(null);

  const list = useQuery({ queryKey: sharesKey(id), queryFn: () => api.shares.list(id) });

  const create = useMutation({
    mutationFn: async (linkName: string) => {
      // The link shows what is saved: make sure that is everything.
      await store.flush();
      return api.shares.create(id, linkName);
    },
    onSuccess: async (share) => {
      setName("");
      void client.invalidateQueries({ queryKey: sharesKey(id) });
      const copied = await copyText(absoluteUrl(share));
      toast.success(copied ? "Link created and copied." : "Link created.");
    },
    onError: (error) =>
      toast.error("The link could not be created.", { description: errorMessage(error) }),
  });

  const revoke = useMutation({
    mutationFn: (share: ShareLink) => api.shares.revoke(share.id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: sharesKey(id) });
      toast.success("Link revoked.");
    },
    onError: (error) =>
      toast.error("The link could not be revoked.", { description: errorMessage(error) }),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) create.mutate(name.trim());
  };

  const shares = list.data?.shares ?? [];
  const sorted = [...shares].sort(
    (a, b) => Number(a.revokedAt !== null) - Number(b.revokedAt !== null),
  );

  return (
    <PaneSection id={sectionDomId("design", "sharing")} icon={<Share2Icon />} title="Sharing">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="share-name" className="text-xs font-medium text-muted-foreground">
            New link
          </label>
          <form onSubmit={submit} className="flex gap-2">
            <Input
              id="share-name"
              placeholder="Recruiter at Acme"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={120}
            />
            <Button type="submit" disabled={create.isPending || name.trim() === ""}>
              {create.isPending ? <Spinner /> : <LinkIcon />} Create
            </Button>
          </form>
          <p className="text-xs text-muted-foreground">
            Anyone with a link can read the resume and download its PDF. Name each link after who
            gets it, to tell their views apart.
          </p>
        </div>
        {list.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : list.isError ? (
          <p className="text-sm text-muted-foreground">
            The links could not be loaded.{" "}
            <button
              type="button"
              className="underline underline-offset-2"
              onClick={() => list.refetch()}
            >
              Try again
            </button>
          </p>
        ) : sorted.length === 0 ? (
          <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
            This resume is not shared with anyone.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {sorted.map((share) => (
              <ShareBar
                key={share.id}
                share={share}
                onViews={() => setViewing(share)}
                onRevoke={() => setRevoking(share)}
              />
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="share-notes" className="text-xs font-medium text-muted-foreground">
            Notes
          </label>
          <Textarea
            id="share-notes"
            placeholder="Who got it, what to follow up on…"
            value={notes}
            disabled={readOnly}
            onChange={(event) =>
              store.change((data) => ({
                ...data,
                metadata: { ...data.metadata, notes: event.target.value },
              }))
            }
            rows={1}
            className="min-h-8 py-1"
          />
          <p className="text-xs text-muted-foreground">
            Only you (and your agents) see these. They never appear on the resume or a shared link.
          </p>
        </div>
      </div>

      <ViewsDialog share={viewing} onClose={() => setViewing(null)} />

      <AlertDialog open={revoking !== null} onOpenChange={(open) => !open && setRevoking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke “{revoking?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The link stops working at once for everyone who has it. This cannot be undone; you can
              create a new link afterwards.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (revoking) revoke.mutate(revoking);
              }}
            >
              Revoke link
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PaneSection>
  );
}
