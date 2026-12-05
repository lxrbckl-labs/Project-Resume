/**
 * Which section goes where: per page, a Main and a Sidebar column of section chips. Chips drag
 * within a column, between columns and between pages. Every section appears exactly once.
 */
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  useDroppable,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type LayoutPage, type ResumeData, templateInfo } from "@resume/schema";
import { Columns2Icon, GripVerticalIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { sectionDomId, useEditor, useEditorStore } from "../context";
import { moveItem, normalizePages, sectionTitle, sectionView } from "../lib";
import { useDragSensors } from "../sortable";
import { IconButton, PaneSection, SliderField } from "../ui";

type Column = "main" | "sidebar";
const containerId = (page: number, column: Column) => `column:${page}:${column}`;

function parseContainer(id: string): { page: number; column: Column } | null {
  const match = id.match(/^column:(\d+):(main|sidebar)$/);
  return match ? { page: Number(match[1]), column: match[2] as Column } : null;
}

/** Where a section chip, or a column itself, sits in the pages. */
function locate(pages: LayoutPage[], id: string): { page: number; column: Column } | null {
  const container = parseContainer(id);
  if (container) return container;
  for (const [index, page] of pages.entries()) {
    if (page.main.includes(id)) return { page: index, column: "main" };
    if (page.sidebar.includes(id)) return { page: index, column: "sidebar" };
  }
  return null;
}

function ChipBody({
  label,
  muted,
  dragging,
  overlay,
}: {
  label: string;
  muted: boolean;
  dragging?: boolean;
  overlay?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex h-7 cursor-grab touch-none items-center gap-1 rounded-md border bg-card pr-2 pl-1 text-xs font-medium select-none",
        muted && "text-muted-foreground",
        dragging && "opacity-40",
        overlay && "cursor-grabbing shadow-lg ring-1 ring-ring/40",
      )}
    >
      <GripVerticalIcon className="size-3.5 shrink-0 text-muted-foreground/60" />
      <span className={cn("truncate", muted && "line-through")}>{label}</span>
    </div>
  );
}

function Chip({ id, label, muted }: { id: string; label: string; muted: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      aria-label={`${label}. Drag to move`}
      className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChipBody label={label} muted={muted} dragging={isDragging} />
    </li>
  );
}

function ColumnList({
  page,
  column,
  ids,
  data,
  title,
  hint,
}: {
  page: number;
  column: Column;
  ids: string[];
  data: ResumeData;
  title: string;
  hint?: string;
}) {
  const id = containerId(page, column);
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <p className="text-[0.7rem] font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </p>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul
          ref={setNodeRef}
          aria-label={`Page ${page + 1}, ${title}`}
          className={cn(
            "flex min-h-16 flex-1 flex-col gap-1 rounded-lg border border-dashed bg-muted/30 p-1.5 transition-colors",
            isOver && "border-ring bg-muted/70",
          )}
        >
          {ids.map((sectionId) => (
            <Chip
              key={sectionId}
              id={sectionId}
              label={sectionTitle(data, sectionId)}
              muted={
                sectionId === "summary"
                  ? data.summary.hidden
                  : (sectionView(data, sectionId)?.hidden ?? false)
              }
            />
          ))}
          {ids.length === 0 ? (
            <li className="flex flex-1 items-center justify-center px-1 text-center text-xs text-muted-foreground/70">
              {hint ?? "Drop sections here"}
            </li>
          ) : null}
        </ul>
      </SortableContext>
    </div>
  );
}

export function LayoutPanel() {
  const store = useEditorStore();
  const data = useEditor((state) => state.data);
  const sensors = useDragSensors();
  const stored = useMemo(() => normalizePages(data), [data]);
  // While a chip is dragged the pages live here; they are written to the resume on drop.
  const [draft, setDraft] = useState<LayoutPage[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const pages = draft ?? stored;
  const template = templateInfo[data.metadata.template];
  const sidebarWidth = data.metadata.layout.sidebarWidth;

  const commit = (next: LayoutPage[]) =>
    store.change((current) => ({
      ...current,
      metadata: {
        ...current.metadata,
        layout: { ...current.metadata.layout, pages: next },
      },
    }));

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    setDraft(stored);
  };

  // Moving over another column puts the chip into it straight away, so the lists make room.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const id = String(active.id);
    const overId = String(over.id);
    setDraft((current) => {
      if (!current) return current;
      const from = locate(current, id);
      const to = locate(current, overId);
      if (!from || !to || (from.page === to.page && from.column === to.column)) return current;
      const next = current.map((page) => ({
        ...page,
        main: [...page.main],
        sidebar: [...page.sidebar],
      }));
      const source = next[from.page]?.[from.column];
      const target = next[to.page]?.[to.column];
      if (!source || !target) return current;
      source.splice(source.indexOf(id), 1);
      const index = target.indexOf(overId);
      target.splice(index >= 0 ? index : target.length, 0, id);
      return next;
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id);
    let next = draft ?? stored;
    if (over) {
      const overId = String(over.id);
      const from = locate(next, id);
      const to = locate(next, overId);
      if (from && to && from.page === to.page && from.column === to.column && id !== overId) {
        const list = next[from.page]?.[from.column] ?? [];
        const target = list.indexOf(overId);
        if (target >= 0) {
          next = next.map((page, index) =>
            index === from.page
              ? { ...page, [from.column]: moveItem(list, list.indexOf(id), target) }
              : page,
          );
        }
      }
    }
    setDraft(null);
    setActiveId(null);
    if (JSON.stringify(next) !== JSON.stringify(data.metadata.layout.pages)) commit(next);
  };

  const setFullWidth = (index: number, fullWidth: boolean) =>
    commit(
      stored.map((page, pageIndex) =>
        pageIndex !== index
          ? page
          : fullWidth
            ? { fullWidth, main: [...page.main, ...page.sidebar], sidebar: [] }
            : { ...page, fullWidth },
      ),
    );

  const removePage = (index: number) => {
    const removed = stored[index];
    if (!removed || stored.length < 2) return;
    const rest = stored.filter((_, pageIndex) => pageIndex !== index);
    // Its sections move to the page before it (or, for the first page, the one after).
    const heir = Math.max(0, index - 1);
    commit(
      rest.map((page, pageIndex) =>
        pageIndex !== heir
          ? page
          : page.fullWidth
            ? { ...page, main: [...page.main, ...removed.main, ...removed.sidebar] }
            : {
                ...page,
                main: [...page.main, ...removed.main],
                sidebar: [...page.sidebar, ...removed.sidebar],
              },
      ),
    );
  };

  return (
    <PaneSection id={sectionDomId("design", "layout")} icon={<Columns2Icon />} title="Layout">
      <div className="flex flex-col gap-3">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
          onDragCancel={() => {
            setDraft(null);
            setActiveId(null);
          }}
        >
          {pages.map((page, index) => (
            <PageCard
              // biome-ignore lint/suspicious/noArrayIndexKey: pages have no identity but their position
              key={index}
              index={index}
              page={page}
              data={data}
              canRemove={pages.length > 1}
              onFullWidth={(fullWidth) => setFullWidth(index, fullWidth)}
              onRemove={() => removePage(index)}
            />
          ))}
          <DragOverlay dropAnimation={{ duration: 150 }}>
            {activeId ? (
              <ChipBody label={sectionTitle(data, activeId)} muted={false} overlay />
            ) : null}
          </DragOverlay>
        </DndContext>

        <Button
          variant="outline"
          size="sm"
          className="w-full border-dashed text-muted-foreground hover:text-foreground"
          onClick={() => commit([...stored, { fullWidth: false, main: [], sidebar: [] }])}
        >
          <PlusIcon /> Add page
        </Button>

        <SliderField
          label="Sidebar width"
          unit="%"
          min={10}
          max={50}
          value={sidebarWidth}
          onChange={(value) =>
            store.change((current) => ({
              ...current,
              metadata: {
                ...current.metadata,
                layout: { ...current.metadata.layout, sidebarWidth: value },
              },
            }))
          }
        />
        {template.columns === 1 ? (
          <p className="text-xs text-muted-foreground">
            {template.name} is a single-column template: the Sidebar sections follow the Main ones,
            and the sidebar width has no effect.
          </p>
        ) : null}
      </div>
    </PaneSection>
  );
}

function PageCard({
  index,
  page,
  data,
  canRemove,
  onFullWidth,
  onRemove,
}: {
  index: number;
  page: LayoutPage;
  data: ResumeData;
  canRemove: boolean;
  onFullWidth: (fullWidth: boolean) => void;
  onRemove: () => void;
}) {
  const switchId = useId();
  return (
    <div className="rounded-xl border bg-card/50 p-2.5">
      <div className="mb-2 flex items-center gap-2">
        <p className="flex-1 text-sm font-medium">Page {index + 1}</p>
        <Label htmlFor={switchId} className="text-xs font-normal text-muted-foreground">
          Full width
        </Label>
        <Switch id={switchId} size="sm" checked={page.fullWidth} onCheckedChange={onFullWidth} />
        {canRemove ? (
          <IconButton
            label={`Remove page ${index + 1}`}
            size="icon-xs"
            onClick={onRemove}
            className="text-muted-foreground"
          >
            <Trash2Icon />
          </IconButton>
        ) : null}
      </div>
      <div className="flex gap-2">
        <ColumnList page={index} column="main" ids={page.main} data={data} title="Main" />
        {page.fullWidth ? null : (
          <ColumnList
            page={index}
            column="sidebar"
            ids={page.sidebar}
            data={data}
            title="Sidebar"
          />
        )}
      </div>
    </div>
  );
}
