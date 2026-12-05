/** One section of the content pane, built-in or custom: its heading, its items, "Add item". */
import { emptyItem } from "@resume/schema";
import {
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { memo, useMemo, useState } from "react";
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
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { sectionDomId, useEditor, useEditorStore } from "../context";
import {
  defaultTitle,
  itemLabels,
  type LooseItem,
  type LooseRole,
  moveItem,
  newId,
  patchItems,
  patchSection,
  rawSection,
  type SectionView,
  viewOf,
} from "../lib";
import { SECTION_ICONS } from "../section-icons";
import { SortableList, useSortableRow } from "../sortable";
import { IconButton } from "../ui";
import { ItemDialog, type ItemDialogTarget } from "./ItemDialog";
import { ITEM_NOUN } from "./item-fields";
import { SectionHeader } from "./SectionHeader";

function ItemRow({
  view,
  item,
  onEdit,
  onToggle,
  onDuplicate,
  onDelete,
}: {
  view: SectionView;
  item: LooseItem;
  onEdit: () => void;
  onToggle: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { primary, secondary } = itemLabels(view.type, item);
  const name = primary || `untitled ${ITEM_NOUN[view.type]}`;
  const { rowProps, handle, isDragging } = useSortableRow(item.id, name);

  return (
    <li
      {...rowProps}
      className={cn(
        "group/row flex items-center gap-1 rounded-lg border bg-card py-1 pr-1 pl-0.5 transition-shadow",
        isDragging && "shadow-lg ring-1 ring-ring/40",
      )}
    >
      {handle}
      <button
        type="button"
        onClick={onEdit}
        className={cn(
          "flex min-w-0 flex-1 flex-col rounded-md px-1.5 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
          item.hidden && "opacity-50",
        )}
      >
        <span className={cn("truncate text-sm font-medium", !primary && "text-muted-foreground")}>
          {primary || `Untitled ${ITEM_NOUN[view.type]}`}
        </span>
        {secondary ? (
          <span className="truncate text-xs text-muted-foreground">{secondary}</span>
        ) : null}
      </button>
      <IconButton
        label={item.hidden ? `Show ${name}` : `Hide ${name}`}
        onClick={onToggle}
        className="text-muted-foreground"
      >
        {item.hidden ? <EyeOffIcon /> : <EyeIcon />}
      </IconButton>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`More actions for ${name}`}
            className="text-muted-foreground"
          >
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem onSelect={onEdit}>
            <PencilIcon /> Edit
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onDuplicate}>
            <CopyIcon /> Duplicate
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <Trash2Icon /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

export const ItemSection = memo(function ItemSection({ sectionKey }: { sectionKey: string }) {
  const store = useEditorStore();
  const raw = useEditor((state) => rawSection(state.data, sectionKey));
  const view = useMemo(() => (raw ? viewOf(sectionKey, raw) : null), [sectionKey, raw]);
  const [target, setTarget] = useState<ItemDialogTarget | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  if (!view) return null;

  const Icon = SECTION_ICONS[view.type];
  const noun = ITEM_NOUN[view.type];
  const fallback = defaultTitle(view);
  const setItems = (change: (items: LooseItem[]) => LooseItem[]) =>
    store.change((data) => patchItems(data, sectionKey, change));

  const duplicate = (item: LooseItem) => {
    const copy = structuredClone(item);
    copy.id = newId();
    if (Array.isArray(copy.roles)) {
      copy.roles = (copy.roles as LooseRole[]).map((role) => ({ ...role, id: newId() }));
    }
    setItems((items) => {
      const index = items.findIndex((other) => other.id === item.id);
      return [...items.slice(0, index + 1), copy, ...items.slice(index + 1)];
    });
  };

  const remove = (item: LooseItem) => {
    const index = view.items.findIndex((other) => other.id === item.id);
    setItems((items) => items.filter((other) => other.id !== item.id));
    toast(`Deleted ${itemLabels(view.type, item).primary || noun}`, {
      action: {
        label: "Undo",
        onClick: () =>
          setItems((items) =>
            items.some((other) => other.id === item.id)
              ? items
              : [...items.slice(0, index), item, ...items.slice(index)],
          ),
      },
    });
  };

  const removeSection = () => {
    store.change((data) => ({
      ...data,
      customSections: data.customSections.filter((section) => section.id !== sectionKey),
      metadata: {
        ...data.metadata,
        layout: {
          ...data.metadata.layout,
          pages: data.metadata.layout.pages.map((page) => ({
            ...page,
            main: page.main.filter((id) => id !== sectionKey),
            sidebar: page.sidebar.filter((id) => id !== sectionKey),
          })),
        },
      },
    }));
  };

  return (
    <section
      id={sectionDomId("content", sectionKey)}
      className="scroll-mt-3 border-b px-4 py-5 last:border-b-0"
    >
      <SectionHeader
        icon={Icon}
        title={view.title}
        fallback={fallback}
        hidden={view.hidden}
        columns={view.columns}
        onTitle={(title) => store.change((data) => patchSection(data, sectionKey, { title }))}
        onColumns={(columns) => store.change((data) => patchSection(data, sectionKey, { columns }))}
        onToggleHidden={() =>
          store.change((data) => patchSection(data, sectionKey, { hidden: !view.hidden }))
        }
        onRemove={view.custom ? () => setConfirmRemove(true) : undefined}
      />

      {view.items.length > 0 ? (
        <SortableList
          ids={view.items.map((item) => item.id)}
          onMove={(from, to) => setItems((items) => moveItem(items, from, to))}
        >
          <ul className="mb-2 flex flex-col gap-1.5">
            {view.items.map((item) => (
              <ItemRow
                key={item.id}
                view={view}
                item={item}
                onEdit={() => setTarget({ sectionKey, type: view.type, item, isNew: false })}
                onToggle={() =>
                  setItems((items) =>
                    items.map((other) =>
                      other.id === item.id ? { ...other, hidden: !other.hidden } : other,
                    ),
                  )
                }
                onDuplicate={() => duplicate(item)}
                onDelete={() => remove(item)}
              />
            ))}
          </ul>
        </SortableList>
      ) : null}

      <Button
        variant="outline"
        size="sm"
        className="w-full border-dashed text-muted-foreground hover:text-foreground"
        onClick={() =>
          setTarget({
            sectionKey,
            type: view.type,
            item: emptyItem(view.type, newId()) as LooseItem,
            isNew: true,
          })
        }
      >
        <PlusIcon /> Add {noun}
      </Button>

      <ItemDialog target={target} onClose={() => setTarget(null)} />

      <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove “{view.title || fallback}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The section and its {view.items.length} {view.items.length === 1 ? "item" : "items"}{" "}
              are removed from this resume. Version history keeps the earlier state.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={removeSection}>
              Remove section
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
});
