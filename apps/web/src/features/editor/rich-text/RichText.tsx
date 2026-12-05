/** A compact rich text field (Tiptap) that reads and writes an HTML string. */
import type { Editor } from "@tiptap/react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  BoldIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  RemoveFormattingIcon,
  UnderlineIcon,
  UnlinkIcon,
} from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Toggle } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

// Output stays within p, ul, ol, li, strong, em, u, a and br.
const extensions = [
  StarterKit.configure({
    heading: false,
    blockquote: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    strike: false,
    trailingNode: false,
    link: {
      openOnClick: false,
      autolink: true,
      defaultProtocol: "https",
      HTMLAttributes: { rel: null, target: null, class: null },
    },
  }),
];

/** No markup for an empty field, and no empty paragraph left behind a list. */
const normalize = (html: string): string => html.replace(/(<p><\/p>)+$/, "");

function withProtocol(url: string): string {
  const trimmed = url.trim();
  if (trimmed === "" || /^([a-z][a-z0-9+.-]*:|\/|#)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function ToolbarToggle({
  label,
  pressed,
  onPress,
  disabled,
  children,
}: {
  label: string;
  pressed: boolean;
  onPress: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Toggle
          size="sm"
          aria-label={label}
          pressed={pressed}
          disabled={disabled}
          onPressedChange={onPress}
          // Keep the selection in the text while the toolbar is used with the mouse.
          onMouseDown={(event) => event.preventDefault()}
          className="size-7 min-w-7 px-0"
        >
          {children}
        </Toggle>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function LinkControl({
  editor,
  active,
  disabled,
}: {
  editor: Editor;
  active: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const inputId = useId();

  const onOpenChange = (next: boolean) => {
    if (next) setUrl((editor.getAttributes("link").href as string | undefined) ?? "");
    setOpen(next);
  };

  const apply = (event: FormEvent) => {
    event.preventDefault();
    // The popover is a portal: without this the submit would reach a form around the editor.
    event.stopPropagation();
    const href = withProtocol(url);
    const chain = editor.chain().focus().extendMarkRange("link");
    if (href === "") chain.unsetLink().run();
    else chain.setLink({ href }).run();
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Toggle
              size="sm"
              aria-label="Link"
              pressed={active}
              disabled={disabled}
              className="size-7 min-w-7 px-0"
            >
              <LinkIcon />
            </Toggle>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Link</TooltipContent>
      </Tooltip>
      <PopoverContent align="start" className="w-72 p-3">
        <form onSubmit={apply} className="flex flex-col gap-2">
          <Label htmlFor={inputId} className="text-xs text-muted-foreground">
            Link address
          </Label>
          <Input
            id={inputId}
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://example.com"
            autoFocus
          />
          <div className="flex justify-end gap-1.5">
            {active ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  editor.chain().focus().extendMarkRange("link").unsetLink().run();
                  setOpen(false);
                }}
              >
                <UnlinkIcon /> Remove
              </Button>
            ) : null}
            <Button type="submit" size="sm">
              Apply
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}

export function RichText({
  value,
  onChange,
  ariaLabel,
  placeholder,
  disabled = false,
  minHeight = "5.5rem",
  className,
}: {
  value: string;
  onChange: (html: string) => void;
  ariaLabel: string;
  placeholder?: string;
  disabled?: boolean;
  minHeight?: string;
  className?: string;
}) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const emitted = useRef(value);

  const editor = useEditor({
    extensions,
    content: value,
    editable: !disabled,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": ariaLabel,
        class: "rich-text-content outline-none",
      },
    },
    onUpdate: ({ editor: current }) => {
      const html = normalize(current.getHTML());
      if (html === emitted.current) return;
      emitted.current = html;
      onChangeRef.current(html);
    },
  });

  // The value changed from outside (a restore, another version): show it.
  useEffect(() => {
    if (value === emitted.current) return;
    emitted.current = value;
    if (normalize(editor.getHTML()) !== value)
      editor.commands.setContent(value, { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    editor.setEditable(!disabled, false);
  }, [editor, disabled]);

  const active = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive("bold"),
      italic: current.isActive("italic"),
      underline: current.isActive("underline"),
      bulletList: current.isActive("bulletList"),
      orderedList: current.isActive("orderedList"),
      link: current.isActive("link"),
      empty: current.isEmpty,
    }),
  });

  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-input transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
        disabled && "opacity-60",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-0.5 border-b bg-muted/40 px-1 py-1">
        <ToolbarToggle
          label="Bold"
          pressed={active.bold}
          disabled={disabled}
          onPress={() => editor.chain().focus().toggleBold().run()}
        >
          <BoldIcon />
        </ToolbarToggle>
        <ToolbarToggle
          label="Italic"
          pressed={active.italic}
          disabled={disabled}
          onPress={() => editor.chain().focus().toggleItalic().run()}
        >
          <ItalicIcon />
        </ToolbarToggle>
        <ToolbarToggle
          label="Underline"
          pressed={active.underline}
          disabled={disabled}
          onPress={() => editor.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon />
        </ToolbarToggle>
        <Separator orientation="vertical" className="mx-1 h-4! self-center" />
        <ToolbarToggle
          label="Bullet list"
          pressed={active.bulletList}
          disabled={disabled}
          onPress={() => editor.chain().focus().toggleBulletList().run()}
        >
          <ListIcon />
        </ToolbarToggle>
        <ToolbarToggle
          label="Numbered list"
          pressed={active.orderedList}
          disabled={disabled}
          onPress={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrderedIcon />
        </ToolbarToggle>
        <Separator orientation="vertical" className="mx-1 h-4! self-center" />
        <LinkControl editor={editor} active={active.link} disabled={disabled} />
        <ToolbarToggle
          label="Clear formatting"
          pressed={false}
          disabled={disabled}
          onPress={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
        >
          <RemoveFormattingIcon />
        </ToolbarToggle>
      </div>
      <div className="relative">
        {active.empty && placeholder ? (
          <p className="pointer-events-none absolute top-2 left-3 text-sm text-muted-foreground">
            {placeholder}
          </p>
        ) : null}
        <EditorContent
          editor={editor}
          style={{ minHeight }}
          className={cn(
            "max-h-80 cursor-text overflow-y-auto px-3 py-2 text-sm leading-relaxed",
            "[&_.rich-text-content]:min-h-[inherit]",
            "[&_p+p]:mt-1.5 [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_li>p]:m-0",
            "[&_a]:underline [&_a]:underline-offset-2",
          )}
          onClick={() => {
            if (!editor.isFocused) editor.commands.focus();
          }}
        />
      </div>
    </div>
  );
}
