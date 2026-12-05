/** Fonts for the body text and the headings. */
import { FONT_FAMILIES, type Metadata } from "@resume/schema";
import { TypeIcon } from "lucide-react";
import { useId } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { sectionDomId, useEditor, useEditorStore } from "../context";
import { LabeledField, PaneSection, SliderField } from "../ui";

type Kind = keyof Metadata["typography"];
type Font = Metadata["typography"][Kind];

function FontGroup({ kind, title }: { kind: Kind; title: string }) {
  const store = useEditorStore();
  const font = useEditor((state) => state.data.metadata.typography[kind]);
  const familyId = useId();
  const families: string[] = (FONT_FAMILIES as readonly string[]).includes(font.fontFamily)
    ? [...FONT_FAMILIES]
    : [font.fontFamily, ...FONT_FAMILIES];

  const set = (patch: Partial<Font>) =>
    store.change((data) => ({
      ...data,
      metadata: {
        ...data.metadata,
        typography: {
          ...data.metadata.typography,
          [kind]: { ...data.metadata.typography[kind], ...patch },
        },
      },
    }));

  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </legend>
      <LabeledField label="Font family" htmlFor={familyId}>
        <Select value={font.fontFamily} onValueChange={(fontFamily) => set({ fontFamily })}>
          <SelectTrigger id={familyId} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {families.map((family) => (
              <SelectItem key={family} value={family}>
                {family}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </LabeledField>
      <SliderField
        label="Size"
        unit="pt"
        min={6}
        max={24}
        step={0.5}
        value={font.fontSize}
        onChange={(fontSize) => set({ fontSize })}
      />
      <SliderField
        label="Line height"
        min={0.8}
        max={3}
        step={0.05}
        value={font.lineHeight}
        onChange={(lineHeight) => set({ lineHeight })}
      />
    </fieldset>
  );
}

export function TypographyPanel() {
  return (
    <PaneSection id={sectionDomId("design", "typography")} icon={<TypeIcon />} title="Typography">
      <div className="flex flex-col gap-5">
        <FontGroup kind="body" title="Body" />
        <FontGroup kind="heading" title="Headings" />
      </div>
    </PaneSection>
  );
}
