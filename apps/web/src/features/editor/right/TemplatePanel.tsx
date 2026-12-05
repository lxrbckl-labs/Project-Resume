/** Pick one of the templates. */
import { TEMPLATES, type Template, templateInfo } from "@resume/schema";
import { CheckIcon, LayoutTemplateIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { sectionDomId, useEditor, useEditorStore } from "../context";
import { PaneSection } from "../ui";

const line = "h-[3px] rounded-full bg-neutral-300";

/** A schematic of the template's page, drawn with the resume's own accent colour. */
function Thumbnail({ template, accent }: { template: Template; accent: string }) {
  const lines = (widths: string[]) =>
    widths.map((width, index) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: a fixed, decorative list
      <div key={index} className={line} style={{ width }} />
    ));
  if (template === "onyx") {
    return (
      <div className="flex h-full flex-col gap-1.5 p-2">
        <div className="flex items-center gap-1.5 border-b border-neutral-200 pb-1.5">
          <div className="size-3.5 rounded-sm bg-neutral-300" />
          <div className="flex flex-1 flex-col gap-1">
            <div className="h-1 w-3/5 rounded-full bg-neutral-700" />
            <div className={line} style={{ width: "40%" }} />
          </div>
        </div>
        <div className="h-1 w-1/3 rounded-full" style={{ background: accent }} />
        {lines(["100%", "92%", "70%"])}
        <div className="mt-0.5 h-1 w-1/4 rounded-full" style={{ background: accent }} />
        {lines(["96%", "80%"])}
      </div>
    );
  }
  if (template === "azurill") {
    return (
      <div className="flex h-full flex-col gap-1.5 p-2">
        <div className="flex flex-col items-center gap-1">
          <div className="size-3 rounded-full bg-neutral-300" />
          <div className="h-1 w-2/5 rounded-full bg-neutral-700" />
        </div>
        <div className="flex flex-1 gap-1.5">
          <div className="flex w-1/3 flex-col gap-1">
            <div className="h-1 w-3/4 rounded-full" style={{ background: accent }} />
            {lines(["100%", "80%", "90%"])}
          </div>
          <div
            className="flex flex-1 flex-col gap-1 border-l pl-1.5"
            style={{ borderColor: accent }}
          >
            <div className="h-1 w-1/2 rounded-full" style={{ background: accent }} />
            {lines(["100%", "92%", "75%", "88%"])}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full gap-1.5 p-2">
      <div className="flex w-1/3 flex-col gap-1">
        <div className="aspect-square w-full rounded-sm bg-neutral-300" />
        <div className="mt-0.5 h-1 w-3/4 rounded-full" style={{ background: accent }} />
        {lines(["100%", "80%"])}
      </div>
      <div className="flex flex-1 flex-col gap-1">
        <div className="flex flex-col gap-1 rounded-sm p-1.5" style={{ background: accent }}>
          <div className="h-1 w-3/5 rounded-full bg-white/90" />
          <div className="h-[3px] w-2/5 rounded-full bg-white/60" />
        </div>
        <div className="mt-0.5 h-1 w-1/2 rounded-full" style={{ background: accent }} />
        {lines(["100%", "90%", "70%"])}
      </div>
    </div>
  );
}

export function TemplatePanel() {
  const store = useEditorStore();
  const current = useEditor((state) => state.data.metadata.template);
  const accent = useEditor((state) => state.data.metadata.colors.primary);

  return (
    <PaneSection
      id={sectionDomId("design", "template")}
      icon={<LayoutTemplateIcon />}
      title="Template"
    >
      <fieldset aria-label="Template" className="grid min-w-0 grid-cols-3 gap-2">
        {TEMPLATES.map((template) => {
          const info = templateInfo[template];
          const selected = template === current;
          return (
            <button
              key={template}
              type="button"
              aria-pressed={selected}
              title={info.description}
              onClick={() =>
                store.change((data) => ({ ...data, metadata: { ...data.metadata, template } }))
              }
              className="group flex flex-col gap-1.5 rounded-lg text-left outline-none"
            >
              <div
                className={cn(
                  "relative aspect-[1/1.3] w-full overflow-hidden rounded-lg border bg-white transition-shadow group-hover:border-foreground/30 group-focus-visible:ring-3 group-focus-visible:ring-ring/50",
                  selected &&
                    "border-foreground ring-1 ring-foreground group-hover:border-foreground",
                )}
              >
                <Thumbnail template={template} accent={accent} />
                {selected ? (
                  <span className="absolute right-1 bottom-1 flex size-4 items-center justify-center rounded-full bg-neutral-900 text-white">
                    <CheckIcon className="size-3" />
                  </span>
                ) : null}
              </div>
              <div className="px-0.5">
                <p className="text-sm font-medium">{info.name}</p>
                <p className="text-xs leading-snug text-muted-foreground">
                  {info.columns === 1 ? "One column" : "Two columns"}
                </p>
              </div>
            </button>
          );
        })}
      </fieldset>
      <p className="mt-3 text-xs text-muted-foreground">{templateInfo[current].description}</p>
    </PaneSection>
  );
}
