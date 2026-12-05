/** The summary: one rich text block with a section heading. */
import { defaultSectionTitles } from "@maiora/schema";
import { sectionDomId, useEditor, useEditorStore } from "../context";
import { RichText } from "../rich-text/RichText";
import { SECTION_ICONS } from "../section-icons";
import { SectionHeader } from "./SectionHeader";

export function SummarySection() {
  const store = useEditorStore();
  const summary = useEditor((state) => state.data.summary);
  const readOnly = useEditor((state) => state.meta.trashedAt !== null);

  const set = (patch: Partial<typeof summary>) =>
    store.change((data) => ({ ...data, summary: { ...data.summary, ...patch } }));

  return (
    <section
      id={sectionDomId("content", "summary")}
      className="scroll-mt-3 border-b px-4 py-5 last:border-b-0"
    >
      <SectionHeader
        icon={SECTION_ICONS.summary}
        title={summary.title}
        fallback={defaultSectionTitles.summary}
        hidden={summary.hidden}
        columns={summary.columns}
        onTitle={(title) => set({ title })}
        onColumns={(columns) => set({ columns })}
        onToggleHidden={() => set({ hidden: !summary.hidden })}
      />
      <RichText
        ariaLabel="Summary"
        placeholder="A few sentences about who you are and what you do."
        value={summary.content}
        onChange={(content) => set({ content })}
        disabled={readOnly}
        minHeight="7rem"
      />
    </section>
  );
}
