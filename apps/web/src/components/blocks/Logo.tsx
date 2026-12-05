import { cn } from "@/lib/utils";

/**
 * The Resume mark: a five-petal bloom cut out of a paper tile. The picture (public/logo.png) has
 * its own rounded corners and see-through petals, so it sits straight on whatever is behind it.
 * The same artwork is the favicon.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <img
      src="/logo.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn("size-8 shrink-0 select-none", className)}
    />
  );
}
