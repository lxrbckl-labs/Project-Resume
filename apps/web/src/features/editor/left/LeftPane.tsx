/** The content pane: what the resume says. An icon rail jumps between its sections. */
import { SECTION_TYPES } from "@resume/schema";
import { ImageIcon, UserIcon } from "lucide-react";
import { useMemo } from "react";
import { useEditor } from "../context";
import { defaultTitle, viewOf } from "../lib";
import { Rail, type RailItem } from "../Rail";
import { SECTION_ICONS } from "../section-icons";
import { BasicsSection } from "./BasicsSection";
import { ItemSection } from "./ItemSection";
import { PictureSection } from "./PictureSection";
import { SummarySection } from "./SummarySection";

export function LeftPane() {
  const sections = useEditor((state) => state.data.sections);
  const customSections = useEditor((state) => state.data.customSections);
  const readOnly = useEditor((state) => state.meta.trashedAt !== null);

  const rail = useMemo<RailItem[]>(
    () => [
      { id: "basics", label: "Basics", icon: UserIcon },
      { id: "picture", label: "Picture", icon: ImageIcon },
      { id: "summary", label: "Summary", icon: SECTION_ICONS.summary },
      ...SECTION_TYPES.map((type, index) => {
        const view = viewOf(type, sections[type]);
        return {
          id: type,
          label: view.title || defaultTitle(view),
          icon: SECTION_ICONS[type],
          divider: index === 0,
        };
      }),
      ...customSections.map((section, index) => ({
        id: section.id,
        label: section.title || "Untitled section",
        icon: SECTION_ICONS[section.type],
        divider: index === 0,
      })),
    ],
    [sections, customSections],
  );

  return (
    <div className="flex h-full min-h-0 bg-background">
      <Rail pane="content" side="left" items={rail} />
      <div data-pane-scroll="content" className="min-w-0 flex-1 overflow-y-auto overscroll-contain">
        <fieldset disabled={readOnly} className="min-w-0 disabled:opacity-70">
          <BasicsSection />
          <PictureSection />
          <SummarySection />
          {SECTION_TYPES.map((type) => (
            <ItemSection key={type} sectionKey={type} />
          ))}
          {customSections.map((section) => (
            <ItemSection key={section.id} sectionKey={section.id} />
          ))}
        </fieldset>
      </div>
    </div>
  );
}
