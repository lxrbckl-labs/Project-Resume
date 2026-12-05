/** The design and tools pane: how the resume looks, and everything around it. */
import {
  Columns2Icon,
  FileIcon,
  HistoryIcon,
  LayoutTemplateIcon,
  ListChecksIcon,
  PaletteIcon,
  Share2Icon,
  TargetIcon,
  TypeIcon,
} from "lucide-react";
import { useEditor } from "../context";
import { Rail, type RailItem } from "../Rail";
import { ColoursPanel } from "./ColoursPanel";
import { HistoryPanel } from "./HistoryPanel";
import { InstructionsPanel } from "./InstructionsPanel";
import { JobPostingPanel } from "./JobPostingPanel";
import { LayoutPanel } from "./LayoutPanel";
import { PagePanel } from "./PagePanel";
import { SharingPanel } from "./SharingPanel";
import { TemplatePanel } from "./TemplatePanel";
import { TypographyPanel } from "./TypographyPanel";

const RAIL: RailItem[] = [
  { id: "template", label: "Template", icon: LayoutTemplateIcon },
  { id: "layout", label: "Layout", icon: Columns2Icon },
  { id: "typography", label: "Typography", icon: TypeIcon },
  { id: "colours", label: "Colours", icon: PaletteIcon },
  { id: "page", label: "Page", icon: FileIcon },
  { id: "job", label: "Job posting", icon: TargetIcon, divider: true },
  { id: "instructions", label: "Instructions", icon: ListChecksIcon },
  { id: "sharing", label: "Sharing", icon: Share2Icon },
  { id: "history", label: "History", icon: HistoryIcon },
];

export function RightPane() {
  const readOnly = useEditor((state) => state.meta.trashedAt !== null);
  return (
    <div className="flex h-full min-h-0 bg-background">
      <div data-pane-scroll="design" className="min-w-0 flex-1 overflow-y-auto overscroll-contain">
        <fieldset disabled={readOnly} className="min-w-0 disabled:opacity-70">
          <TemplatePanel />
          <LayoutPanel />
          <TypographyPanel />
          <ColoursPanel />
          <PagePanel />
        </fieldset>
        <fieldset disabled={readOnly} className="min-w-0 border-t disabled:opacity-70">
          <JobPostingPanel />
        </fieldset>
        <div className="border-t">
          <InstructionsPanel />
          <SharingPanel />
          <HistoryPanel />
        </div>
      </div>
      <Rail pane="design" side="right" items={RAIL} />
    </div>
  );
}
