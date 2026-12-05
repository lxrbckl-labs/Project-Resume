/** Small pure helpers shared by the editor's panes: section access, labels, colours, times. */
import {
  type CustomSection,
  type CustomSectionType,
  defaultSectionTitles,
  type LayoutPage,
  type ResumeData,
  SECTION_TYPES,
  type SectionType,
} from "@maiora/schema";

/** An item of any section type, handled generically by the list rows and the item dialog. */
export interface LooseItem {
  id: string;
  hidden: boolean;
  [key: string]: unknown;
}

export interface LooseRole {
  id: string;
  position: string;
  period: string;
  description: string;
}

export interface Website {
  url: string;
  label: string;
}

/** What the content pane needs to know about a section, built-in or custom. */
export interface SectionView {
  /** The key used in the layout lists: a section type, or a custom section's ID. */
  key: string;
  custom: boolean;
  type: CustomSectionType;
  title: string;
  columns: number;
  hidden: boolean;
  items: LooseItem[];
}

export const newId = (): string => crypto.randomUUID();

export const isSectionType = (key: string): key is SectionType =>
  (SECTION_TYPES as readonly string[]).includes(key);

type RawSection = ResumeData["sections"][SectionType] | CustomSection;

/** The stored section behind a layout key (stable identity, safe to select from the store). */
export function rawSection(data: ResumeData, key: string): RawSection | undefined {
  if (isSectionType(key)) return data.sections[key];
  return data.customSections.find((section) => section.id === key);
}

export function viewOf(key: string, raw: RawSection): SectionView {
  const custom = "id" in raw;
  return {
    key,
    custom,
    type: custom ? raw.type : (key as SectionType),
    title: raw.title,
    columns: raw.columns,
    hidden: raw.hidden,
    items: raw.items as unknown as LooseItem[],
  };
}

export function sectionView(data: ResumeData, key: string): SectionView | null {
  const raw = rawSection(data, key);
  return raw ? viewOf(key, raw) : null;
}

type SectionPatch = Partial<{
  title: string;
  columns: number;
  hidden: boolean;
  items: LooseItem[];
}>;

/** A copy of `data` with one section changed; everything else keeps its identity. */
export function patchSection(data: ResumeData, key: string, patch: SectionPatch): ResumeData {
  if (isSectionType(key)) {
    return {
      ...data,
      sections: {
        ...data.sections,
        [key]: { ...data.sections[key], ...patch },
      } as ResumeData["sections"],
    };
  }
  return {
    ...data,
    customSections: data.customSections.map((section) =>
      section.id === key ? ({ ...section, ...patch } as CustomSection) : section,
    ),
  };
}

export function patchItems(
  data: ResumeData,
  key: string,
  change: (items: LooseItem[]) => LooseItem[],
): ResumeData {
  const view = sectionView(data, key);
  return view ? patchSection(data, key, { items: change(view.items) }) : data;
}

export function sectionTitle(data: ResumeData, key: string): string {
  if (key === "summary") return data.summary.title.trim() || defaultSectionTitles.summary;
  const view = sectionView(data, key);
  if (!view) return key;
  return view.title.trim() || (view.custom ? "Untitled section" : defaultSectionTitles[view.type]);
}

export function defaultTitle(view: SectionView): string {
  return view.custom ? "Untitled section" : defaultSectionTitles[view.type];
}

/** Every ID the layout must hold exactly once. */
export function allSectionKeys(data: ResumeData): string[] {
  return ["summary", ...SECTION_TYPES, ...data.customSections.map((section) => section.id)];
}

/**
 * The layout with every section ID exactly once: unknown and repeated IDs dropped, missing ones
 * appended to the first page's main column.
 */
export function normalizePages(data: ResumeData): LayoutPage[] {
  const known = new Set(allSectionKeys(data));
  const seen = new Set<string>();
  const keep = (ids: string[]) =>
    ids.filter((id) => {
      if (!known.has(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  const pages = data.metadata.layout.pages.map((page) => ({
    fullWidth: page.fullWidth,
    main: keep(page.main),
    sidebar: keep(page.sidebar),
  }));
  const first = pages[0] ?? { fullWidth: false, main: [], sidebar: [] };
  if (pages.length === 0) pages.push(first);
  for (const id of known) if (!seen.has(id)) first.main.push(id);
  return pages;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

export function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

const join = (...parts: unknown[]): string =>
  parts
    .map(text)
    .filter((part) => part.trim() !== "")
    .join(" · ");

/** The two lines of a compact item row. */
export function itemLabels(
  type: CustomSectionType,
  item: LooseItem,
): { primary: string; secondary: string } {
  switch (type) {
    case "profiles":
      return { primary: text(item.network), secondary: text(item.username) };
    case "experience": {
      const roles = Array.isArray(item.roles) ? (item.roles as LooseRole[]) : [];
      const position =
        text(item.position) ||
        roles
          .map((role) => role.position)
          .filter(Boolean)
          .join(", ");
      return { primary: text(item.company), secondary: join(position, item.period) };
    }
    case "education":
      return {
        primary: text(item.school),
        secondary: join(
          [text(item.degree), text(item.area)].filter(Boolean).join(", "),
          item.period,
        ),
      };
    case "projects":
      return { primary: text(item.name), secondary: text(item.period) };
    case "skills":
      return {
        primary: text(item.name),
        secondary: join(item.proficiency, (item.keywords as string[] | undefined)?.join(", ")),
      };
    case "languages":
      return { primary: text(item.language), secondary: text(item.fluency) };
    case "interests":
      return {
        primary: text(item.name),
        secondary: ((item.keywords as string[] | undefined) ?? []).join(", "),
      };
    case "awards":
      return { primary: text(item.title), secondary: join(item.awarder, item.date) };
    case "certifications":
      return { primary: text(item.title), secondary: join(item.issuer, item.date) };
    case "publications":
      return { primary: text(item.title), secondary: join(item.publisher, item.date) };
    case "volunteer":
      return { primary: text(item.organization), secondary: join(item.location, item.period) };
    case "references":
      return { primary: text(item.name), secondary: text(item.position) };
    case "summary":
      return { primary: stripHtml(text(item.content)), secondary: "" };
  }
}

// ---------- Colours ----------

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function parseColor(value: string): Rgba {
  const match = value.match(
    /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)/i,
  );
  if (match) {
    return {
      r: Number(match[1]),
      g: Number(match[2]),
      b: Number(match[3]),
      a: match[4] === undefined ? 1 : Number(match[4]),
    };
  }
  const hex = value.trim().replace(/^#/, "");
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    return {
      r: Number.parseInt(hex.slice(0, 2), 16),
      g: Number.parseInt(hex.slice(2, 4), 16),
      b: Number.parseInt(hex.slice(4, 6), 16),
      a: 1,
    };
  }
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    const [r = "0", g = "0", b = "0"] = hex.split("");
    return {
      r: Number.parseInt(r + r, 16),
      g: Number.parseInt(g + g, 16),
      b: Number.parseInt(b + b, 16),
      a: 1,
    };
  }
  return { r: 0, g: 0, b: 0, a: 1 };
}

export const isHex = (value: string): boolean =>
  /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());

export const formatRgba = ({ r, g, b, a }: Rgba): string =>
  `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Math.round(a * 100) / 100})`;

export function toHex({ r, g, b }: Rgba): string {
  const part = (n: number) => Math.round(n).toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

// ---------- Times ----------

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const absolute = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : absolute.format(date);
}

export function timeAgo(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return "just now";
  if (abs < 3600) return relative.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return relative.format(Math.round(seconds / 3600), "hour");
  if (abs < 30 * 86_400) return relative.format(Math.round(seconds / 86_400), "day");
  return formatDateTime(iso);
}

export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [moved] = next.splice(from, 1);
  if (moved !== undefined) next.splice(to, 0, moved);
  return next;
}

export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
