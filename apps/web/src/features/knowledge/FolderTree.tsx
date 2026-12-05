import type { KbFolder } from "@resume/schema";
import {
  ChevronRight,
  FilePlus2,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Inbox,
  Library,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { FolderIndex } from "./kb";

/** What the list shows: every entry, the ones in no folder, or one folder. */
export type Selection = "all" | "unfiled" | (string & {});

export type FolderAction =
  | { type: "new-entry"; folder: KbFolder }
  | { type: "new-folder"; folder: KbFolder }
  | { type: "rename"; folder: KbFolder }
  | { type: "move"; folder: KbFolder; parentId: string | null }
  | { type: "delete"; folder: KbFolder };

/** The "Move to" targets shared by folders and entries: the top level, then every folder. */
export function MoveTargets({
  index,
  current,
  exclude,
  topLabel,
  onPick,
}: {
  index: FolderIndex;
  /** Where the thing is now (shown disabled). */
  current: string | null;
  /** Folders that cannot be a target (a folder cannot move into itself). */
  exclude?: Set<string>;
  topLabel: string;
  onPick: (folderId: string | null) => void;
}) {
  const targets = index.flat.filter(({ folder }) => !exclude?.has(folder.id));
  return (
    <DropdownMenuSubContent className="max-h-72 min-w-48 overflow-y-auto">
      <DropdownMenuItem disabled={current === null} onSelect={() => onPick(null)}>
        <Inbox />
        {topLabel}
      </DropdownMenuItem>
      {targets.length > 0 ? <DropdownMenuSeparator /> : null}
      {targets.map(({ folder, depth }) => (
        <DropdownMenuItem
          key={folder.id}
          disabled={current === folder.id}
          onSelect={() => onPick(folder.id)}
          style={{ paddingLeft: `${0.375 + Math.min(depth, 6) * 0.75}rem` }}
        >
          <Folder />
          <span className="truncate">{folder.name}</span>
        </DropdownMenuItem>
      ))}
    </DropdownMenuSubContent>
  );
}

const ROW =
  "group/row flex h-8 w-full min-w-0 items-center gap-1.5 rounded-md pr-1 text-sm outline-none transition-colors hover:bg-muted focus-within:bg-muted";
const ROW_ACTIVE = "bg-muted font-medium";

function FolderRow({
  folder,
  depth,
  index,
  counts,
  selection,
  expanded,
  onToggle,
  onSelect,
  onAction,
}: {
  folder: KbFolder;
  depth: number;
  index: FolderIndex;
  counts: Map<string | null, number>;
  selection: Selection;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onSelect: (selection: Selection) => void;
  onAction: (action: FolderAction) => void;
}) {
  const children = index.children.get(folder.id) ?? [];
  const open = expanded.has(folder.id);
  const active = selection === folder.id;
  const count = counts.get(folder.id) ?? 0;
  const Icon = open && children.length > 0 ? FolderOpen : Folder;

  return (
    <li>
      <div
        className={cn(ROW, active && ROW_ACTIVE)}
        style={{ paddingLeft: `${0.25 + Math.min(depth, 8) * 0.875}rem` }}
      >
        {children.length > 0 ? (
          <button
            type="button"
            className="grid size-5 shrink-0 place-items-center rounded text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            aria-expanded={open}
            aria-label={`${open ? "Collapse" : "Expand"} ${folder.name}`}
            onClick={() => onToggle(folder.id)}
          >
            <ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} />
          </button>
        ) : (
          <span className="size-5 shrink-0" />
        )}
        <button
          type="button"
          className="flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-current={active ? "true" : undefined}
          onClick={() => onSelect(folder.id)}
        >
          <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="truncate">{folder.name}</span>
        </button>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{count || ""}</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              className="shrink-0 text-muted-foreground"
              aria-label={`Actions for the folder ${folder.name}`}
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-44">
            <DropdownMenuItem onSelect={() => onAction({ type: "new-entry", folder })}>
              <FilePlus2 />
              New entry here
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAction({ type: "new-folder", folder })}>
              <FolderPlus />
              New subfolder
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onAction({ type: "rename", folder })}>
              <Pencil />
              Rename
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <FolderInput />
                Move to
              </DropdownMenuSubTrigger>
              <MoveTargets
                index={index}
                current={folder.parentId}
                exclude={index.subtree(folder.id)}
                topLabel="Top level"
                onPick={(parentId) => onAction({ type: "move", folder, parentId })}
              />
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => onAction({ type: "delete", folder })}
            >
              <Trash2 />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {open && children.length > 0 ? (
        <ul>
          {children.map((child) => (
            <FolderRow
              key={child.id}
              folder={child}
              depth={depth + 1}
              index={index}
              counts={counts}
              selection={selection}
              expanded={expanded}
              onToggle={onToggle}
              onSelect={onSelect}
              onAction={onAction}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** The folders as a tree, with "All entries" and "No folder" above it. */
export function FolderTree({
  index,
  counts,
  total,
  selection,
  expanded,
  onToggle,
  onSelect,
  onAction,
}: {
  index: FolderIndex;
  /** Entries directly in each folder; `null` is the entries in no folder. */
  counts: Map<string | null, number>;
  total: number;
  selection: Selection;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onSelect: (selection: Selection) => void;
  onAction: (action: FolderAction) => void;
}) {
  const top = index.children.get(null) ?? [];
  const fixed: Array<{ value: Selection; label: string; icon: typeof Inbox; count: number }> = [
    { value: "all", label: "All entries", icon: Library, count: total },
    { value: "unfiled", label: "No folder", icon: Inbox, count: counts.get(null) ?? 0 },
  ];
  return (
    <nav aria-label="Folders" className="flex flex-col gap-0.5">
      {fixed.map((item) => (
        <button
          key={item.value}
          type="button"
          aria-current={selection === item.value ? "true" : undefined}
          className={cn(
            ROW,
            "px-2 focus-visible:ring-2 focus-visible:ring-ring",
            selection === item.value && ROW_ACTIVE,
          )}
          onClick={() => onSelect(item.value)}
        >
          <item.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="flex-1 truncate text-left">{item.label}</span>
          <span className="pr-1 text-xs tabular-nums text-muted-foreground">{item.count}</span>
        </button>
      ))}
      {top.length > 0 ? (
        <ul className="mt-1.5 border-t pt-1.5">
          {top.map((folder) => (
            <FolderRow
              key={folder.id}
              folder={folder}
              depth={0}
              index={index}
              counts={counts}
              selection={selection}
              expanded={expanded}
              onToggle={onToggle}
              onSelect={onSelect}
              onAction={onAction}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 border-t px-2 pt-3 pb-1 text-xs text-muted-foreground">
          No folders yet. Create one, or upload a folder to keep its structure.
        </p>
      )}
    </nav>
  );
}
