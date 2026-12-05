/** The dialog that adds or edits one item of a section. It works on a copy until "Save". */
import type { CustomSectionType } from "@maiora/schema";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { type FormEvent, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { useEditorStore } from "../context";
import { type LooseItem, type LooseRole, moveItem, newId, patchItems, type Website } from "../lib";
import { RichText } from "../rich-text/RichText";
import { SortableList, useSortableRow } from "../sortable";
import { IconButton, LabeledField, TagInput, TextField } from "../ui";
import { type FieldDef, ITEM_FIELDS, ITEM_NOUN } from "./item-fields";

export interface ItemDialogTarget {
  sectionKey: string;
  type: CustomSectionType;
  item: LooseItem;
  isNew: boolean;
}

const asText = (value: unknown): string => (typeof value === "string" ? value : "");
const asWebsite = (value: unknown): Website => {
  const site = (value ?? {}) as Partial<Website>;
  return { url: asText(site.url), label: asText(site.label) };
};

function WebsiteField({ value, onChange }: { value: Website; onChange: (value: Website) => void }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <TextField
        label="Website"
        type="url"
        inputMode="url"
        placeholder="https://example.com"
        value={value.url}
        onChange={(url) => onChange({ ...value, url })}
      />
      <TextField
        label="Link text"
        placeholder="Shown instead of the address"
        value={value.label}
        onChange={(label) => onChange({ ...value, label })}
      />
    </div>
  );
}

function LevelField({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <LabeledField
      label="Level"
      htmlFor={id}
      hint={
        <span className="text-xs text-muted-foreground tabular-nums">
          {value === 0 ? "Hidden" : `${value} of 5`}
        </span>
      }
    >
      <Slider
        id={id}
        aria-label="Level"
        min={0}
        max={5}
        step={1}
        value={[value]}
        onValueChange={([next]) => {
          if (next !== undefined) onChange(next);
        }}
        className="py-2"
      />
    </LabeledField>
  );
}

function RoleCard({
  role,
  index,
  onChange,
  onRemove,
}: {
  role: LooseRole;
  index: number;
  onChange: (role: LooseRole) => void;
  onRemove: () => void;
}) {
  const name = role.position.trim() || `role ${index + 1}`;
  const { rowProps, handle, isDragging } = useSortableRow(role.id, name);
  return (
    <div
      {...rowProps}
      className={`rounded-lg border bg-card p-3 ${isDragging ? "shadow-lg ring-1 ring-ring/40" : ""}`}
    >
      <div className="mb-2 flex items-center gap-1">
        {handle}
        <p className="min-w-0 flex-1 truncate text-xs font-medium text-muted-foreground">
          Role {index + 1}
        </p>
        <IconButton label={`Remove ${name}`} size="icon-xs" onClick={onRemove}>
          <Trash2Icon />
        </IconButton>
      </div>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            label="Position"
            value={role.position}
            onChange={(position) => onChange({ ...role, position })}
          />
          <TextField
            label="Period"
            placeholder="2022 - 2024"
            value={role.period}
            onChange={(period) => onChange({ ...role, period })}
          />
        </div>
        <LabeledField label="Description">
          <RichText
            ariaLabel={`Description of ${name}`}
            value={role.description}
            onChange={(description) => onChange({ ...role, description })}
            minHeight="4rem"
          />
        </LabeledField>
      </div>
    </div>
  );
}

function RolesField({
  roles,
  onChange,
}: {
  roles: LooseRole[];
  onChange: (roles: LooseRole[]) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Roles</p>
          <p className="text-xs text-muted-foreground/80">
            For several positions at the same company.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            onChange([...roles, { id: newId(), position: "", period: "", description: "" }])
          }
        >
          <PlusIcon /> Add role
        </Button>
      </div>
      {roles.length > 0 ? (
        <SortableList
          ids={roles.map((role) => role.id)}
          onMove={(from, to) => onChange(moveItem(roles, from, to))}
        >
          <div className="flex flex-col gap-2">
            {roles.map((role, index) => (
              <RoleCard
                key={role.id}
                role={role}
                index={index}
                onChange={(next) =>
                  onChange(roles.map((other) => (other.id === next.id ? next : other)))
                }
                onRemove={() => onChange(roles.filter((other) => other.id !== role.id))}
              />
            ))}
          </div>
        </SortableList>
      ) : null}
    </div>
  );
}

function Field({
  def,
  item,
  set,
}: {
  def: FieldDef;
  item: LooseItem;
  set: (key: string, value: unknown) => void;
}) {
  switch (def.kind) {
    case "text":
      return (
        <TextField
          label={def.label}
          placeholder={def.placeholder}
          value={asText(item[def.key])}
          onChange={(value) => set(def.key, value)}
          className={def.half ? "" : "sm:col-span-2"}
        />
      );
    case "website":
      return (
        <div className="sm:col-span-2">
          <WebsiteField
            value={asWebsite(item[def.key])}
            onChange={(value) => set(def.key, value)}
          />
        </div>
      );
    case "level":
      return (
        <div className="sm:col-span-2">
          <LevelField
            value={typeof item[def.key] === "number" ? (item[def.key] as number) : 0}
            onChange={(value) => set(def.key, value)}
          />
        </div>
      );
    case "keywords":
      return (
        <div className="sm:col-span-2">
          <TagInput
            label={def.label}
            value={Array.isArray(item[def.key]) ? (item[def.key] as string[]) : []}
            onChange={(value) => set(def.key, value)}
          />
        </div>
      );
    case "rich":
      return (
        <LabeledField label={def.label} className="sm:col-span-2">
          <RichText
            ariaLabel={def.label}
            value={asText(item[def.key])}
            onChange={(value) => set(def.key, value)}
            minHeight="7rem"
          />
        </LabeledField>
      );
  }
}

function ItemForm({ target, onClose }: { target: ItemDialogTarget; onClose: () => void }) {
  const store = useEditorStore();
  const [item, setItem] = useState<LooseItem>(target.item);

  const noun = ITEM_NOUN[target.type];
  const set = (key: string, value: unknown) => setItem((current) => ({ ...current, [key]: value }));

  const save = (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    store.change((data) =>
      patchItems(data, target.sectionKey, (items) =>
        target.isNew
          ? [...items, item]
          : items.map((other) => (other.id === item.id ? item : other)),
      ),
    );
    onClose();
  };

  return (
    <form onSubmit={save} className="flex min-h-0 flex-1 flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{target.isNew ? `Add ${noun}` : `Edit ${noun}`}</DialogTitle>
        <DialogDescription>
          {target.isNew
            ? "It appears on the resume once you save."
            : "Changes apply to the resume when you save."}
        </DialogDescription>
      </DialogHeader>
      <div className="-mx-4 min-h-0 flex-1 overflow-y-auto px-4 py-1">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ITEM_FIELDS[target.type].map((def) => (
            <Field key={def.key} def={def} item={item} set={set} />
          ))}
          {target.type === "experience" ? (
            <div className="border-t pt-3 sm:col-span-2">
              <RolesField
                roles={Array.isArray(item.roles) ? (item.roles as LooseRole[]) : []}
                onChange={(roles) => set("roles", roles)}
              />
            </div>
          ) : null}
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{target.isNew ? `Add ${noun}` : "Save"}</Button>
      </DialogFooter>
    </form>
  );
}

export function ItemDialog({
  target,
  onClose,
}: {
  target: ItemDialogTarget | null;
  onClose: () => void;
}) {
  // Keep the form on screen while the dialog animates out.
  const last = useRef(target);
  if (target) last.current = target;
  const shown = target ?? last.current;
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-2xl">
        {shown ? <ItemForm key={shown.item.id} target={shown} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}
