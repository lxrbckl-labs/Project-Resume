/** The heading of a content section: icon, editable title, and the section menu. */
import {
  Columns3Icon,
  EyeIcon,
  EyeOffIcon,
  type LucideIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";
import { useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export function SectionHeader({
  icon: Icon,
  title,
  fallback,
  hidden,
  columns,
  onTitle,
  onColumns,
  onToggleHidden,
  onRemove,
}: {
  icon: LucideIcon;
  /** The stored title; empty shows `fallback`. */
  title: string;
  fallback: string;
  hidden: boolean;
  columns: number;
  onTitle: (title: string) => void;
  onColumns: (columns: number) => void;
  onToggleHidden: () => void;
  /** Custom sections only. */
  onRemove?: () => void;
}) {
  const titleRef = useRef<HTMLInputElement>(null);
  return (
    <header className="mb-3 flex min-h-7 items-center gap-2">
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <h2 className="min-w-0 flex-1">
        <input
          ref={titleRef}
          aria-label={`Title of the ${fallback} section`}
          value={title}
          placeholder={fallback}
          onChange={(event) => onTitle(event.target.value)}
          className={cn(
            "-mx-1.5 h-7 w-full rounded-md bg-transparent px-1.5 text-sm font-semibold tracking-tight outline-none placeholder:text-foreground hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring",
            hidden && "text-muted-foreground line-through placeholder:text-muted-foreground",
          )}
        />
      </h2>
      {hidden ? <Badge variant="outline">Hidden</Badge> : null}
      {columns > 1 ? (
        <Badge variant="outline" className="tabular-nums">
          {columns} columns
        </Badge>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`${title || fallback} section options`}
            className="text-muted-foreground"
          >
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-44"
          onCloseAutoFocus={(event) => {
            // "Rename" moves focus to the title; do not let the menu take it back.
            if (document.activeElement === titleRef.current) event.preventDefault();
          }}
        >
          <DropdownMenuItem
            onSelect={() => {
              requestAnimationFrame(() => {
                titleRef.current?.focus();
                titleRef.current?.select();
              });
            }}
          >
            <PencilIcon /> Rename
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Columns3Icon /> Columns
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup
                value={String(columns)}
                onValueChange={(value) => onColumns(Number(value))}
              >
                {[1, 2, 3, 4, 5, 6].map((count) => (
                  <DropdownMenuRadioItem key={count} value={String(count)}>
                    {count} {count === 1 ? "column" : "columns"}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuItem onSelect={onToggleHidden}>
            {hidden ? <EyeIcon /> : <EyeOffIcon />}
            {hidden ? "Show section" : "Hide section"}
          </DropdownMenuItem>
          {onRemove ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={onRemove}>
                <Trash2Icon /> Remove section
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
