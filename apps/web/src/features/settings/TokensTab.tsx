import type { AgentToken } from "@resume/schema";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, Plus, ShieldAlert } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { errorMessage, fullDateTime, shortDate, timeAgo } from "@/app/format";
import { copyText } from "@/app/hooks";
import { ConfirmDialog } from "@/components/blocks/ConfirmDialog";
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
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
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type Scope = AgentToken["scope"];

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        if (await copyText(text)) setCopied(true);
        else toast.error("Could not copy. Select the text and copy it by hand.");
      }}
    >
      {copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </Button>
  );
}

/** Name and scope first; then the secret, shown this once, with the command to set an agent up. */
function CreateTokenDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [scope, setScope] = useState<Scope>("write");
  const [made, setMade] = useState<{ token: AgentToken; secret: string } | null>(null);

  useEffect(() => {
    if (open) {
      setName("");
      setScope("write");
      setMade(null);
    }
  }, [open]);

  const create = useMutation({
    mutationFn: () => api.tokens.create(name.trim(), scope),
    onSuccess: (result) => {
      void client.invalidateQueries({ queryKey: ["tokens"] });
      setMade(result);
    },
    onError: (error) =>
      toast.error("Could not create the token", { description: errorMessage(error) }),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim() && !create.isPending) create.mutate();
  };

  const origin = window.location.origin;
  const command = made
    ? `claude mcp add --transport http resume ${origin}/mcp --header "Authorization: Bearer ${made.secret}"`
    : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-lg"
        // The secret cannot be shown again: do not lose it to a stray click.
        onInteractOutside={(event) => (made ? event.preventDefault() : undefined)}
      >
        {made ? (
          <div className="grid min-w-0 gap-5">
            <DialogHeader>
              <DialogTitle>Copy the token now</DialogTitle>
              <DialogDescription>
                This is the only time the secret for "{made.token.name}" is shown. Keep it somewhere
                safe; if you lose it, revoke the token and make a new one.
              </DialogDescription>
            </DialogHeader>
            <div className="grid min-w-0 gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">Secret</span>
                <CopyButton text={made.secret} label="Copy secret" />
              </div>
              <code className="block rounded-lg border bg-muted/50 px-3 py-2 font-mono text-xs break-all select-all">
                {made.secret}
              </code>
            </div>
            <div className="grid min-w-0 gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">Set up Claude Code</span>
                <CopyButton text={command} label="Copy command" />
              </div>
              <pre className="rounded-lg border bg-muted/50 px-3 py-2 font-mono text-xs break-all whitespace-pre-wrap select-all">
                {command}
              </pre>
              <p className="text-xs text-muted-foreground">
                Other agents connect the same way. The full guide is at{" "}
                <a
                  href={`${origin}/agents.txt`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  {origin}/agents.txt
                </a>
                .
              </p>
            </div>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>I have copied it</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-5">
            <DialogHeader>
              <DialogTitle>New agent token</DialogTitle>
              <DialogDescription>
                A token lets one agent work on your resumes and knowledge base through MCP.
              </DialogDescription>
            </DialogHeader>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
                <Input
                  id={`${id}-name`}
                  value={name}
                  maxLength={80}
                  autoFocus
                  placeholder="Claude Code on my laptop"
                  onChange={(event) => setName(event.target.value)}
                />
                <FieldDescription>Shown in the activity log next to what it does.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor={`${id}-scope`}>Access</FieldLabel>
                <Select value={scope} onValueChange={(value) => setScope(value as Scope)}>
                  <SelectTrigger id={`${id}-scope`} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="write">Read and write</SelectItem>
                    <SelectItem value="read">Read only</SelectItem>
                  </SelectContent>
                </Select>
                <FieldDescription>
                  {scope === "write"
                    ? "The agent can build and change resumes and add to the knowledge base."
                    : "The agent can read everything and change nothing."}
                </FieldDescription>
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!name.trim() || create.isPending}>
                {create.isPending ? <Spinner data-icon="inline-start" /> : null}
                Create token
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Agent tokens: who can reach this server through MCP. */
export function TokensTab() {
  const client = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<AgentToken | null>(null);

  const list = useQuery({ queryKey: ["tokens", "list"], queryFn: api.tokens.list });
  const revoke = useMutation({
    mutationFn: (token: AgentToken) => api.tokens.revoke(token.id),
    onSuccess: (token) => {
      void client.invalidateQueries({ queryKey: ["tokens"] });
      toast.success(`Revoked "${token.name}"`);
      setRevoking(null);
    },
    onError: (error) =>
      toast.error("Could not revoke the token", { description: errorMessage(error) }),
  });

  const tokens = list.data?.tokens ?? [];

  return (
    <section className="grid gap-4" aria-labelledby="tokens-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 id="tokens-heading" className="font-heading text-base font-medium">
            Agent tokens
          </h2>
          <p className="max-w-xl text-sm text-muted-foreground">
            Each agent signs in to the MCP endpoint with its own token, so you can see what it did
            and cut it off on its own.
          </p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus data-icon="inline-start" />
          New token
        </Button>
      </div>

      {list.isPending ? (
        <div className="divide-y rounded-xl border" aria-busy="true">
          {["a", "b", "c"].map((key) => (
            <div key={key} className="space-y-2 p-4">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          ))}
        </div>
      ) : list.isError ? (
        <ErrorState
          error={list.error}
          title="The tokens could not be loaded"
          onRetry={() => list.refetch()}
        />
      ) : tokens.length === 0 ? (
        <EmptyState
          icon={<KeyRound />}
          title="No agent tokens yet"
          description="Create a token to connect Claude Code, Codex or another agent to this server."
        >
          <Button onClick={() => setCreating(true)}>
            <Plus data-icon="inline-start" />
            New token
          </Button>
        </EmptyState>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {tokens.map((token) => {
            const revoked = token.revokedAt !== null;
            return (
              <li key={token.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-lg bg-muted",
                    revoked && "text-muted-foreground",
                  )}
                  aria-hidden="true"
                >
                  {revoked ? <ShieldAlert className="size-4" /> : <KeyRound className="size-4" />}
                </span>
                <div className={cn("min-w-0 flex-1 basis-48", revoked && "opacity-60")}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="min-w-0 truncate text-sm font-medium">{token.name}</span>
                    <Badge variant={token.scope === "write" ? "secondary" : "outline"}>
                      {token.scope === "write" ? "Read and write" : "Read only"}
                    </Badge>
                    {revoked ? <Badge variant="destructive">Revoked</Badge> : null}
                  </div>
                  <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
                    <div className="flex gap-1">
                      <dt className="sr-only">Starts with</dt>
                      <dd className="font-mono">{token.prefix}…</dd>
                    </div>
                    <div className="flex gap-1">
                      <dt>Created</dt>
                      <dd title={fullDateTime(token.createdAt)}>{shortDate(token.createdAt)}</dd>
                    </div>
                    <div className="flex gap-1">
                      <dt>Last used</dt>
                      <dd title={token.lastUsedAt ? fullDateTime(token.lastUsedAt) : undefined}>
                        {token.lastUsedAt ? timeAgo(token.lastUsedAt) : "never"}
                      </dd>
                    </div>
                    {token.revokedAt ? (
                      <div className="flex gap-1">
                        <dt>Revoked</dt>
                        <dd title={fullDateTime(token.revokedAt)}>{shortDate(token.revokedAt)}</dd>
                      </div>
                    ) : null}
                  </dl>
                </div>
                {revoked ? null : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="ml-auto"
                    aria-label={`Revoke ${token.name}`}
                    onClick={() => setRevoking(token)}
                  >
                    Revoke
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <CreateTokenDialog open={creating} onOpenChange={setCreating} />
      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(open) => (open ? undefined : setRevoking(null))}
        title={`Revoke "${revoking?.name ?? ""}"?`}
        description="The agent using this token loses access at once. A revoked token cannot be switched back on."
        confirmLabel="Revoke token"
        pending={revoke.isPending}
        onConfirm={() => (revoking ? revoke.mutate(revoking) : undefined)}
      />
    </section>
  );
}
