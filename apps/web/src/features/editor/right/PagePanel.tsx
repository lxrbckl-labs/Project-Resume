/** Paper format, margins and small rendering options. */
import { LEVEL_TYPES, type Metadata } from "@resume/schema";
import { FileIcon } from "lucide-react";
import { useId } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { sectionDomId, useEditor, useEditorStore } from "../context";
import { LabeledField, PaneSection, SettingRow, SliderField } from "../ui";

type Page = Metadata["page"];
type Level = Metadata["level"];

const LEVEL_LABELS: Record<Level, string> = {
  hidden: "Hidden",
  circle: "Circles",
  square: "Squares",
  rectangle: "Rectangles",
  "progress-bar": "Progress bar",
};

export function PagePanel() {
  const store = useEditorStore();
  const page = useEditor((state) => state.data.metadata.page);
  const level = useEditor((state) => state.data.metadata.level);
  const iconsId = useId();
  const underlineId = useId();
  const levelId = useId();

  const set = (patch: Partial<Page>) =>
    store.change((data) => ({
      ...data,
      metadata: { ...data.metadata, page: { ...data.metadata.page, ...patch } },
    }));

  return (
    <PaneSection id={sectionDomId("design", "page")} icon={<FileIcon />} title="Page">
      <div className="flex flex-col gap-4">
        <LabeledField label="Format">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={page.format}
            onValueChange={(value) => {
              if (value === "a4" || value === "letter") set({ format: value });
            }}
            className="w-full"
          >
            <ToggleGroupItem value="a4" className="flex-1">
              A4
            </ToggleGroupItem>
            <ToggleGroupItem value="letter" className="flex-1">
              Letter
            </ToggleGroupItem>
          </ToggleGroup>
        </LabeledField>
        <SliderField
          label="Side margin"
          unit="pt"
          min={0}
          max={100}
          value={page.marginX}
          onChange={(marginX) => set({ marginX })}
        />
        <SliderField
          label="Top and bottom margin"
          unit="pt"
          min={0}
          max={100}
          value={page.marginY}
          onChange={(marginY) => set({ marginY })}
        />
        <SliderField
          label="Gap between columns"
          unit="pt"
          min={0}
          max={100}
          value={page.gapX}
          onChange={(gapX) => set({ gapX })}
        />
        <SliderField
          label="Gap between sections"
          unit="pt"
          min={0}
          max={100}
          value={page.gapY}
          onChange={(gapY) => set({ gapY })}
        />
        <LabeledField label="Skill and language levels" htmlFor={levelId}>
          <Select
            value={level}
            onValueChange={(value) =>
              store.change((data) => ({
                ...data,
                metadata: { ...data.metadata, level: value as Level },
              }))
            }
          >
            <SelectTrigger id={levelId} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEVEL_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {LEVEL_LABELS[type]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </LabeledField>
        <SettingRow title="Hide contact icons" htmlFor={iconsId}>
          <Switch
            id={iconsId}
            checked={page.hideIcons}
            onCheckedChange={(hideIcons) => set({ hideIcons })}
          />
        </SettingRow>
        <SettingRow title="Hide link underlines" htmlFor={underlineId}>
          <Switch
            id={underlineId}
            checked={page.hideLinkUnderline}
            onCheckedChange={(hideLinkUnderline) => set({ hideLinkUnderline })}
          />
        </SettingRow>
      </div>
    </PaneSection>
  );
}
