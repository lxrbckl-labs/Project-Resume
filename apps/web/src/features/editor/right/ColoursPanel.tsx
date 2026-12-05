/** Accent, text and page colours. Values are stored as `rgba(r, g, b, a)` strings. */
import type { Metadata } from "@maiora/schema";
import { CheckIcon, PaletteIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { sectionDomId, useEditor, useEditorStore } from "../context";
import { formatRgba, isHex, parseColor, toHex } from "../lib";
import { LabeledField, PaneSection } from "../ui";

type ColourKey = keyof Metadata["colors"];

const ACCENTS = [
  "#dc2626",
  "#ea580c",
  "#d97706",
  "#65a30d",
  "#16a34a",
  "#0d9488",
  "#0891b2",
  "#2563eb",
  "#4f46e5",
  "#7c3aed",
  "#c026d3",
  "#db2777",
  "#475569",
  "#171717",
];
const TEXTS = ["#000000", "#171717", "#262626", "#404040", "#1e293b", "#1c1917"];
const PAPERS = ["#ffffff", "#fafafa", "#f8fafc", "#fefce8", "#fdf6e3", "#f5f5f4"];

function ColourField({ id, label, presets }: { id: ColourKey; label: string; presets: string[] }) {
  const store = useEditorStore();
  const value = useEditor((state) => state.data.metadata.colors[id]);
  const rgba = parseColor(value);
  const hex = toHex(rgba);
  const [text, setText] = useState(hex);
  const inputId = useId();
  useEffect(() => setText(hex), [hex]);

  const set = (next: string) => {
    const parsed = parseColor(next);
    store.change((data) => ({
      ...data,
      metadata: {
        ...data.metadata,
        // The picker has no alpha; keep whatever the colour had.
        colors: { ...data.metadata.colors, [id]: formatRgba({ ...parsed, a: rgba.a }) },
      },
    }));
  };

  return (
    <LabeledField label={label} htmlFor={inputId}>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((preset) => {
          const selected = preset === hex;
          const light = parseColor(preset).r + parseColor(preset).g + parseColor(preset).b > 600;
          return (
            <button
              key={preset}
              type="button"
              aria-label={`${label}: ${preset}`}
              aria-pressed={selected}
              onClick={() => set(preset)}
              style={{ background: preset }}
              className="flex size-6 items-center justify-center rounded-full border border-black/10 outline-none transition-transform hover:scale-110 focus-visible:ring-3 focus-visible:ring-ring/50 dark:border-white/20"
            >
              {selected ? (
                <CheckIcon className={`size-3.5 ${light ? "text-black" : "text-white"}`} />
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <label
          className="relative size-8 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-input focus-within:ring-3 focus-within:ring-ring/50"
          style={{ background: hex }}
        >
          <span className="sr-only">Pick a custom {label.toLowerCase()}</span>
          <input
            type="color"
            value={hex}
            onChange={(event) => set(event.target.value)}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </label>
        <Input
          id={inputId}
          value={text}
          spellCheck={false}
          onChange={(event) => {
            setText(event.target.value);
            if (isHex(event.target.value) && event.target.value.replace("#", "").length === 6)
              set(event.target.value);
          }}
          onBlur={() => {
            if (isHex(text)) set(text);
            else setText(hex);
          }}
          className="font-mono text-xs uppercase"
        />
      </div>
    </LabeledField>
  );
}

export function ColoursPanel() {
  return (
    <PaneSection id={sectionDomId("design", "colours")} icon={<PaletteIcon />} title="Colours">
      <div className="flex flex-col gap-4">
        <ColourField id="primary" label="Accent colour" presets={ACCENTS} />
        <ColourField id="text" label="Text colour" presets={TEXTS} />
        <ColourField id="background" label="Page colour" presets={PAPERS} />
      </div>
    </PaneSection>
  );
}
