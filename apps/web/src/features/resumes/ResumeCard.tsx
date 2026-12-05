import type { ResumeSummary } from "@maiora/schema";
import {
  Copy,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Pin,
  RotateCcw,
  Tags,
  Trash2,
} from "lucide-react";
import { Link } from "react-router";
import SpotlightCard from "@/components/bits/SpotlightCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ResumeThumbnail } from "./ResumeThumbnail";

export type ResumeAction = "pin" | "rename" | "tags" | "duplicate" | "trash" | "restore" | "delete";

const MAX_TAGS_SHOWN = 3;

/** Hidden until the card is hovered, holds focus, or the button's own menu is open. */
const REVEAL =
  "opacity-0 transition-opacity group-focus-within/card:opacity-100 group-hover/card:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:opacity-100";

/** One resume in the grid. The whole card is the link to the editor; the menu sits on top. */
export function ResumeCard({
  resume,
  onAction,
}: {
  resume: ResumeSummary;
  onAction: (action: ResumeAction, resume: ResumeSummary) => void;
}) {
  const trashed = resume.trashedAt !== null;
  const pinned = resume.pinnedAt !== null;
  const person = [resume.name, resume.headline].filter(Boolean).join(" · ");
  const extraTags = resume.tags.length - MAX_TAGS_SHOWN;

  return (
    <SpotlightCard className="group/card flex h-full flex-col gap-3 p-3 transition-shadow has-[h2_a:focus-visible]:ring-3 has-[h2_a:focus-visible]:ring-ring/50">
      {/* Header: the title, what it is for, when it changed, the menu. */}
      <div className="px-1.5 pt-0.5">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-heading text-base font-medium tracking-tight">
              {/* The link's ::after covers the card, so a click anywhere opens the resume. */}
              <Link
                to={`/resumes/${resume.id}`}
                className="outline-none after:absolute after:inset-0 after:z-[2]"
              >
                {resume.title}
              </Link>
            </h2>
          </div>
          {/* Two buttons that appear when the pointer is over the card (or focus is in it): the
              actions menu, then pin, which is always the one in the top right corner. A pinned card keeps its pin showing. Touch screens have no
              hover, so there they always show. */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className={cn("relative z-[3] -mt-0.5 -mr-1.5", REVEAL)}
                aria-label={`Actions for ${resume.title}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
              <DropdownMenuItem asChild>
                <Link to={`/resumes/${resume.id}`}>
                  <ExternalLink />
                  Open
                </Link>
              </DropdownMenuItem>
              {trashed ? (
                <>
                  <DropdownMenuItem onSelect={() => onAction("restore", resume)}>
                    <RotateCcw />
                    Restore
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => onAction("delete", resume)}
                  >
                    <Trash2 />
                    Delete forever
                  </DropdownMenuItem>
                </>
              ) : (
                <>
                  <DropdownMenuItem onSelect={() => onAction("rename", resume)}>
                    <Pencil />
                    Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onAction("tags", resume)}>
                    <Tags />
                    Edit tags
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onAction("duplicate", resume)}>
                    <Copy />
                    Duplicate
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => onAction("trash", resume)}
                  >
                    <Trash2 />
                    Move to trash
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {trashed ? null : (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-pressed={pinned}
              aria-label={pinned ? `Unpin ${resume.title}` : `Pin ${resume.title} to the top`}
              title={pinned ? "Unpin" : "Pin to top"}
              onClick={() => onAction("pin", resume)}
              className={cn("relative z-[3] -mt-0.5 -mr-1.5", pinned ? "text-brand" : REVEAL)}
            >
              <Pin className={cn("rotate-45", pinned && "fill-current")} />
            </Button>
          )}
        </div>
        {/* One line under the title: the job it is tailored to, or else whose resume it is. */}
        {resume.job ? (
          <p className="truncate text-sm text-muted-foreground">
            <span className="sr-only">Tailored to </span>
            {[resume.job.title, resume.job.company].filter(Boolean).join(" at ") || "A job posting"}
          </p>
        ) : (
          <p className="truncate text-sm text-muted-foreground">{person || "No name on it yet"}</p>
        )}
      </div>

      <ResumeThumbnail id={resume.id} revision={resume.revision} template={resume.template} />

      {resume.tags.length > 0 ? (
        <div className="mt-auto [&_[data-slot=badge]]:h-6 [&_[data-slot=badge]]:px-2.5 [&_[data-slot=badge]]:text-[0.8rem]">
          <div className="flex flex-wrap items-center gap-1.5">
            {resume.tags.slice(0, MAX_TAGS_SHOWN).map((tag) => (
              <Badge key={tag} variant="secondary" className="max-w-36">
                <span className="truncate">{tag}</span>
              </Badge>
            ))}
            {extraTags > 0 ? (
              <Badge variant="secondary" title={resume.tags.slice(MAX_TAGS_SHOWN).join(", ")}>
                +{extraTags}
              </Badge>
            ) : null}
          </div>
        </div>
      ) : null}
    </SpotlightCard>
  );
}
