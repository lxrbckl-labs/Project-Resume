import { CircleAlert, RotateCw } from "lucide-react";
import type { ReactNode } from "react";
import { errorMessage } from "@/app/format";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";

/** Nothing to show yet: an icon, one sentence of what goes here, and the way to add it. */
export function EmptyState({
  icon,
  title,
  description,
  children,
  className,
}: {
  icon: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <Empty className={cn("border bg-muted/20 py-14", className)}>
      <EmptyHeader>
        <EmptyMedia variant="icon" className="size-10 rounded-xl bg-background ring-1 ring-border">
          {icon}
        </EmptyMedia>
        <EmptyTitle className="text-base">{title}</EmptyTitle>
        {description ? <EmptyDescription>{description}</EmptyDescription> : null}
      </EmptyHeader>
      {children ? (
        <EmptyContent className="flex-row justify-center">{children}</EmptyContent>
      ) : null}
    </Empty>
  );
}

/** A request failed: say what the server said and offer to try again. */
export function ErrorState({
  error,
  onRetry,
  title = "This could not be loaded",
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
  className?: string;
}) {
  return (
    <Empty className={cn("border py-14", className)} role="alert">
      <EmptyHeader>
        <EmptyMedia
          variant="icon"
          className="size-10 rounded-xl bg-destructive/10 text-destructive"
        >
          <CircleAlert />
        </EmptyMedia>
        <EmptyTitle className="text-base">{title}</EmptyTitle>
        <EmptyDescription>{errorMessage(error)}</EmptyDescription>
      </EmptyHeader>
      {onRetry ? (
        <EmptyContent>
          <Button variant="outline" onClick={onRetry}>
            <RotateCw data-icon="inline-start" />
            Try again
          </Button>
        </EmptyContent>
      ) : null}
    </Empty>
  );
}
