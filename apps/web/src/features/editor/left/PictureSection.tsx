/** The portrait: upload, visibility and shape. */
import type { Picture } from "@maiora/schema";
import { ImageIcon, ImagePlusIcon, Trash2Icon } from "lucide-react";
import { type ChangeEvent, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { api } from "@/lib/api";
import { sectionDomId, useEditor, useEditorStore } from "../context";
import { LabeledField, PaneSection, SettingRow, SliderField } from "../ui";

const RATIOS = [
  { label: "Portrait", value: 0.75 },
  { label: "Square", value: 1 },
  { label: "Landscape", value: 1.33 },
];

export function PictureSection() {
  const store = useEditorStore();
  const picture = useEditor((state) => state.data.picture);
  const [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const hiddenId = useId();

  const set = (patch: Partial<Picture>) =>
    store.change((data) => ({ ...data, picture: { ...data.picture, ...patch } }));

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("That picture is larger than 5 MB.");
      return;
    }
    setUploading(true);
    try {
      const { url } = await api.uploads.picture(file);
      set({ url, hidden: false });
    } catch (error) {
      toast.error("The picture could not be uploaded.", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setUploading(false);
    }
  };

  const previewHeight = 64;
  const ratio = RATIOS.find((option) => Math.abs(option.value - picture.aspectRatio) < 0.01);

  return (
    <PaneSection id={sectionDomId("content", "picture")} icon={<ImageIcon />} title="Picture">
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg border border-dashed bg-muted/40">
            {picture.url ? (
              <img
                src={picture.url}
                alt="The resume portrait"
                style={{
                  height: previewHeight,
                  width: Math.min(96, previewHeight * picture.aspectRatio),
                  borderRadius: (picture.borderRadius / picture.size) * previewHeight,
                  opacity: picture.hidden ? 0.4 : 1,
                }}
                className="object-cover"
              />
            ) : (
              <ImageIcon className="size-5 text-muted-foreground/60" />
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={uploading}
                onClick={() => input.current?.click()}
              >
                {uploading ? <Spinner /> : <ImagePlusIcon />}
                {picture.url ? "Replace" : "Upload"}
              </Button>
              {picture.url ? (
                <Button variant="ghost" size="sm" onClick={() => set({ url: "" })}>
                  <Trash2Icon /> Remove
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">PNG, JPEG or WebP, up to 5 MB.</p>
          </div>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-label="Upload a picture"
            onChange={upload}
          />
        </div>

        <SettingRow title="Show the picture" htmlFor={hiddenId}>
          <Switch
            id={hiddenId}
            checked={!picture.hidden}
            onCheckedChange={(shown) => set({ hidden: !shown })}
          />
        </SettingRow>

        <SliderField
          label="Size"
          unit="pt"
          min={32}
          max={512}
          value={picture.size}
          onChange={(size) => set({ size })}
        />
        <LabeledField label="Aspect ratio">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={ratio ? String(ratio.value) : ""}
            onValueChange={(value) => {
              if (value) set({ aspectRatio: Number(value) });
            }}
            className="w-full"
          >
            {RATIOS.map((option) => (
              <ToggleGroupItem key={option.value} value={String(option.value)} className="flex-1">
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </LabeledField>
        <SliderField
          label="Custom ratio (width ÷ height)"
          min={0.5}
          max={2.5}
          step={0.05}
          value={picture.aspectRatio}
          onChange={(aspectRatio) => set({ aspectRatio })}
        />
        <SliderField
          label="Corner radius"
          unit="pt"
          min={0}
          max={100}
          value={picture.borderRadius}
          onChange={(borderRadius) => set({ borderRadius })}
        />
      </div>
    </PaneSection>
  );
}
