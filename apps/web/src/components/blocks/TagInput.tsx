import { X } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const MAX_TAGS = 20;
const MAX_LENGTH = 40;

/**
 * Tags as chips in a text field. Enter or a comma adds what is typed; Backspace on an empty
 * field removes the last one; each chip has its own remove button.
 */
export function TagInput({
  id,
  value,
  onChange,
  suggestions = [],
  placeholder = "Add a tag and press Enter",
  disabled,
}: {
  id?: string;
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const listId = id ? `${id}-suggestions` : undefined;

  const add = (raw: string) => {
    const tags = raw
      .split(",")
      .map((tag) => tag.trim().slice(0, MAX_LENGTH))
      .filter(Boolean);
    if (tags.length === 0) return;
    const next = [...value];
    for (const tag of tags)
      if (!next.some((have) => have.toLowerCase() === tag.toLowerCase())) next.push(tag);
    onChange(next.slice(0, MAX_TAGS));
    setDraft("");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if ((event.key === "Enter" || event.key === ",") && draft.trim()) {
      event.preventDefault();
      add(draft);
    } else if (event.key === "Backspace" && !draft && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  const open = suggestions.filter((tag) => !value.includes(tag));

  return (
    <div
      className={cn(
        "flex min-h-8 w-full flex-wrap items-center gap-1 rounded-lg border border-input px-1.5 py-1 text-sm transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
        disabled && "pointer-events-none opacity-50",
      )}
    >
      {value.map((tag) => (
        <Badge key={tag} variant="secondary" className="gap-0.5 pr-0.5">
          {tag}
          <button
            type="button"
            aria-label={`Remove tag ${tag}`}
            className="grid size-4 place-items-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => onChange(value.filter((have) => have !== tag))}
          >
            <X className="size-3" />
          </button>
        </Badge>
      ))}
      <input
        id={id}
        value={draft}
        list={open.length > 0 ? listId : undefined}
        disabled={disabled || value.length >= MAX_TAGS}
        maxLength={MAX_LENGTH}
        placeholder={value.length === 0 ? placeholder : ""}
        className="h-6 min-w-24 flex-1 bg-transparent px-1 outline-none placeholder:text-muted-foreground [&::-webkit-calendar-picker-indicator]:hidden!"
        onChange={(event) => {
          const text = event.target.value;
          // Picking a suggestion from the list fills the field in one step: take it as a tag.
          if (open.includes(text)) add(text);
          else setDraft(text);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => add(draft)}
      />
      {open.length > 0 ? (
        <datalist id={listId}>
          {open.map((tag) => (
            <option key={tag} value={tag} />
          ))}
        </datalist>
      ) : null}
    </div>
  );
}
