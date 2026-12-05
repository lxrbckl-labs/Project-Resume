/** Name, headline and contact lines. */
import type { Basics } from "@maiora/schema";
import {
  GlobeIcon,
  LinkIcon,
  MailIcon,
  MapPinIcon,
  MinusIcon,
  PhoneIcon,
  PlusIcon,
  Trash2Icon,
  UserIcon,
} from "lucide-react";
import { type ReactNode, useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { sectionDomId, useEditor, useEditorStore } from "../context";
import { moveItem, newId } from "../lib";
import { SortableList, useSortableRow } from "../sortable";
import { IconButton, LabeledField, PaneSection, TextField } from "../ui";

type CustomField = Basics["customFields"][number];

// The icon names the templates draw (packages/schema/src/render).
const FIELD_ICONS: Array<{ value: string; label: string; icon: ReactNode }> = [
  { value: "none", label: "No icon", icon: <MinusIcon /> },
  { value: "link", label: "Link", icon: <LinkIcon /> },
  { value: "globe", label: "Globe", icon: <GlobeIcon /> },
  { value: "envelope", label: "Envelope", icon: <MailIcon /> },
  { value: "phone", label: "Phone", icon: <PhoneIcon /> },
  { value: "map-pin", label: "Map pin", icon: <MapPinIcon /> },
];

function CustomFieldRow({
  field,
  onChange,
  onRemove,
}: {
  field: CustomField;
  onChange: (field: CustomField) => void;
  onRemove: () => void;
}) {
  const name = field.text || "custom field";
  const { rowProps, handle, isDragging } = useSortableRow(field.id, name);
  const known = FIELD_ICONS.some((icon) => icon.value === field.icon);
  return (
    <li
      {...rowProps}
      className={`flex items-start gap-1 rounded-lg border bg-card p-1.5 pl-0.5 ${isDragging ? "shadow-lg ring-1 ring-ring/40" : ""}`}
    >
      {handle}
      <div className="grid min-w-0 flex-1 grid-cols-[auto_1fr] gap-1.5">
        <Select
          value={field.icon === "" ? "none" : known ? field.icon : "link"}
          onValueChange={(icon) => onChange({ ...field, icon: icon === "none" ? "" : icon })}
        >
          <SelectTrigger size="sm" aria-label={`Icon of ${name}`} className="w-14">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FIELD_ICONS.map((icon) => (
              <SelectItem key={icon.value} value={icon.value} aria-label={icon.label}>
                {icon.icon}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          aria-label="Text"
          placeholder="Text"
          value={field.text}
          onChange={(event) => onChange({ ...field, text: event.target.value })}
          className="h-7"
        />
        <Input
          aria-label="Link"
          placeholder="Link (optional)"
          value={field.link}
          onChange={(event) => onChange({ ...field, link: event.target.value })}
          className="col-span-2 h-7"
        />
      </div>
      <IconButton label={`Remove ${name}`} onClick={onRemove} className="text-muted-foreground">
        <Trash2Icon />
      </IconButton>
    </li>
  );
}

export function BasicsSection() {
  const store = useEditorStore();
  const basics = useEditor((state) => state.data.basics);
  const headlineId = useId();

  const set = (patch: Partial<Basics>) =>
    store.change((data) => ({ ...data, basics: { ...data.basics, ...patch } }));
  const setFields = (customFields: CustomField[]) => set({ customFields });

  return (
    <PaneSection id={sectionDomId("content", "basics")} icon={<UserIcon />} title="Basics">
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label="Full name"
          autoComplete="off"
          value={basics.name}
          onChange={(name) => set({ name })}
          className="col-span-2"
        />
        <LabeledField label="Headline" htmlFor={headlineId} className="col-span-2">
          <Input
            id={headlineId}
            placeholder="Senior Software Engineer"
            value={basics.headline}
            onChange={(event) => set({ headline: event.target.value })}
          />
        </LabeledField>
        <TextField
          label="Email"
          type="email"
          autoComplete="off"
          value={basics.email}
          onChange={(email) => set({ email })}
          className="col-span-2 sm:col-span-1"
        />
        <TextField
          label="Phone"
          type="tel"
          autoComplete="off"
          value={basics.phone}
          onChange={(phone) => set({ phone })}
          className="col-span-2 sm:col-span-1"
        />
        <TextField
          label="Location"
          autoComplete="off"
          value={basics.location}
          onChange={(location) => set({ location })}
          className="col-span-2"
        />
        <TextField
          label="Website"
          type="url"
          inputMode="url"
          placeholder="https://example.com"
          value={basics.website.url}
          onChange={(url) => set({ website: { ...basics.website, url } })}
          className="col-span-2 sm:col-span-1"
        />
        <TextField
          label="Link text"
          placeholder="example.com"
          value={basics.website.label}
          onChange={(label) => set({ website: { ...basics.website, label } })}
          className="col-span-2 sm:col-span-1"
        />
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">Custom fields</p>
        {basics.customFields.length > 0 ? (
          <SortableList
            ids={basics.customFields.map((field) => field.id)}
            onMove={(from, to) => setFields(moveItem(basics.customFields, from, to))}
          >
            <ul className="flex flex-col gap-1.5">
              {basics.customFields.map((field) => (
                <CustomFieldRow
                  key={field.id}
                  field={field}
                  onChange={(next) =>
                    setFields(
                      basics.customFields.map((other) => (other.id === next.id ? next : other)),
                    )
                  }
                  onRemove={() =>
                    setFields(basics.customFields.filter((other) => other.id !== field.id))
                  }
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
            setFields([...basics.customFields, { id: newId(), icon: "link", text: "", link: "" }])
          }
        >
          <PlusIcon /> Add custom field
        </Button>
      </div>
    </PaneSection>
  );
}
