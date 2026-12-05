/**
 * Edit operations on a resume: small, named changes an agent sends instead of the whole document.
 * `applyOps` is pure, so the server, the tests and (if needed) the web app share one behaviour.
 */
import { z } from "zod";
import {
  type CustomSectionType,
  customItemSchema,
  defaultSectionTitles,
  layoutSchema,
  metadataSchema,
  parseResumeData,
  type ResumeData,
  resumeDataSchema,
  SECTION_TYPES,
  type SectionType,
  templateSchema,
} from "./resume.js";

const section = z
  .string()
  .describe('A built-in section ("experience", "skills", ...) or a custom section ID.');

const looseItem = z
  .record(z.string(), z.unknown())
  .describe(
    "The item's fields. With an existing id the given fields replace the old ones; without an id a new item is made.",
  );

export const resumeOp = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("set_basics"),
    basics: z
      .record(z.string(), z.unknown())
      .describe("Any of name, headline, email, phone, location, website, customFields."),
  }),
  z.object({
    op: z.literal("set_summary"),
    content: z.string().describe("The summary as HTML."),
  }),
  z.object({
    op: z.literal("upsert_item"),
    section,
    item: looseItem,
    index: z.number().int().min(0).optional().describe("Where a new item goes; default: the end."),
  }),
  z.object({ op: z.literal("remove_item"), section, itemId: z.string() }),
  z.object({
    op: z.literal("move_item"),
    section,
    itemId: z.string(),
    index: z.number().int().min(0),
  }),
  z.object({
    op: z.literal("set_section"),
    section: section.describe('A built-in section, "summary", or a custom section ID.'),
    title: z.string().optional(),
    columns: z.number().int().min(1).max(6).optional(),
    hidden: z.boolean().optional(),
  }),
  z.object({ op: z.literal("remove_custom_section"), sectionId: z.string() }),
  z.object({ op: z.literal("set_template"), template: templateSchema }),
  z.object({ op: z.literal("set_layout"), layout: layoutSchema }),
  z.object({
    op: z.literal("set_design"),
    colors: metadataSchema.shape.colors.partial().optional(),
    page: metadataSchema.shape.page.partial().optional(),
    level: metadataSchema.shape.level.optional(),
    typography: z
      .object({
        body: metadataSchema.shape.typography.shape.body.partial().optional(),
        heading: metadataSchema.shape.typography.shape.heading.partial().optional(),
      })
      .optional(),
  }),
  z.object({ op: z.literal("replace_data"), data: resumeDataSchema }),
]);
export type ResumeOp = z.infer<typeof resumeOp>;

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export class OpError extends Error {
  constructor(
    message: string,
    readonly hint?: string,
  ) {
    super(message);
  }
}

export interface OpsResult {
  data: ResumeData;
  /** IDs of items made or changed, in op order. */
  itemIds: string[];
  /** One line in plain words for the history and the audit log. */
  summary: string;
}

const isSectionType = (value: string): value is SectionType =>
  (SECTION_TYPES as readonly string[]).includes(value);

const itemDefaults: Record<CustomSectionType, Record<string, unknown>> = {
  profiles: { network: "", username: "", website: { url: "", label: "" } },
  experience: {
    company: "",
    position: "",
    location: "",
    period: "",
    website: { url: "", label: "" },
    description: "",
    roles: [],
  },
  education: {
    school: "",
    degree: "",
    area: "",
    grade: "",
    location: "",
    period: "",
    website: { url: "", label: "" },
    description: "",
  },
  projects: { name: "", period: "", website: { url: "", label: "" }, description: "" },
  skills: { name: "", proficiency: "", level: 0, keywords: [] },
  languages: { language: "", fluency: "", level: 0 },
  interests: { name: "", keywords: [] },
  awards: { title: "", awarder: "", date: "", website: { url: "", label: "" }, description: "" },
  certifications: {
    title: "",
    issuer: "",
    date: "",
    website: { url: "", label: "" },
    description: "",
  },
  publications: {
    title: "",
    publisher: "",
    date: "",
    website: { url: "", label: "" },
    description: "",
  },
  volunteer: {
    organization: "",
    location: "",
    period: "",
    website: { url: "", label: "" },
    description: "",
  },
  references: {
    name: "",
    position: "",
    website: { url: "", label: "" },
    phone: "",
    description: "",
  },
  summary: { content: "" },
};

/** A new item of a section type with every field empty. */
export function emptyItem(type: CustomSectionType, id: string): Record<string, unknown> {
  return { id, hidden: false, ...clone(itemDefaults[type]) };
}

interface Target {
  type: CustomSectionType;
  items: Array<Record<string, unknown>>;
  title: string;
}

function target(data: ResumeData, section: string): Target {
  if (isSectionType(section)) {
    const s = data.sections[section];
    return {
      type: section,
      items: s.items as Array<Record<string, unknown>>,
      title: s.title || defaultSectionTitles[section],
    };
  }
  const custom = data.customSections.find((c) => c.id === section);
  if (!custom) {
    throw new OpError(
      `There is no section "${section}".`,
      `Built-in sections: ${SECTION_TYPES.join(", ")}. Custom sections: ${
        data.customSections.map((c) => `${c.id} (${c.title})`).join(", ") || "none"
      }.`,
    );
  }
  return {
    type: custom.type,
    items: custom.items as Array<Record<string, unknown>>,
    title: custom.title,
  };
}

function issues(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.join(".") || "(item)"}: ${i.message}`).join("; ");
}

/**
 * Apply ops in order to a copy of the data. Throws `OpError` naming the op that failed; nothing is
 * applied unless every op succeeds. `newId` makes IDs for new items and sections.
 */
export function applyOps(input: ResumeData, ops: ResumeOp[], newId: () => string): OpsResult {
  let data: ResumeData = clone(input);
  const itemIds: string[] = [];
  const said: string[] = [];

  ops.forEach((op, n) => {
    const at = `ops[${n}] (${op.op})`;
    try {
      switch (op.op) {
        case "set_basics": {
          const next = resumeDataSchema.shape.basics.safeParse({ ...data.basics, ...op.basics });
          if (!next.success) throw new OpError(`basics: ${issues(next.error)}`);
          data.basics = next.data;
          said.push("changed the contact details");
          break;
        }
        case "set_summary": {
          data.summary.content = op.content;
          said.push("wrote the summary");
          break;
        }
        case "upsert_item": {
          const t = target(data, op.section);
          const id = typeof op.item.id === "string" && op.item.id ? op.item.id : undefined;
          const at0 = id ? t.items.findIndex((i) => i.id === id) : -1;
          const base = at0 >= 0 ? t.items[at0] : emptyItem(t.type, id ?? newId());
          // A misspelled field would otherwise vanish and leave a blank item.
          const known = new Set(["id", "hidden", ...Object.keys(itemDefaults[t.type])]);
          const unknown = Object.keys(op.item).filter((key) => !known.has(key));
          if (unknown.length > 0) {
            throw new OpError(
              `item: unknown field${unknown.length === 1 ? "" : "s"} ${unknown.join(", ")}`,
              `A ${t.type} item has these fields: ${Object.keys(itemDefaults[t.type]).join(", ")}.`,
            );
          }
          const merged: Record<string, unknown> = { ...base, ...op.item, id: base?.id };
          if (Array.isArray(merged.roles)) {
            merged.roles = (merged.roles as Array<Record<string, unknown>>).map((role) => ({
              position: "",
              period: "",
              description: "",
              ...role,
              id: typeof role.id === "string" && role.id ? role.id : newId(),
            }));
          }
          const parsed = customItemSchema(t.type).safeParse(merged);
          if (!parsed.success) {
            throw new OpError(
              `item: ${issues(parsed.error)}`,
              `A ${t.type} item has these fields: ${Object.keys(itemDefaults[t.type]).join(", ")}.`,
            );
          }
          const item = parsed.data as Record<string, unknown>;
          if (at0 >= 0) t.items[at0] = item;
          else t.items.splice(Math.min(op.index ?? t.items.length, t.items.length), 0, item);
          itemIds.push(item.id as string);
          said.push(`${at0 >= 0 ? "changed" : "added"} an item in ${t.title}`);
          break;
        }
        case "remove_item": {
          const t = target(data, op.section);
          const index = t.items.findIndex((i) => i.id === op.itemId);
          if (index < 0) throw new OpError(`There is no item "${op.itemId}" in ${op.section}.`);
          t.items.splice(index, 1);
          said.push(`removed an item from ${t.title}`);
          break;
        }
        case "move_item": {
          const t = target(data, op.section);
          const index = t.items.findIndex((i) => i.id === op.itemId);
          if (index < 0) throw new OpError(`There is no item "${op.itemId}" in ${op.section}.`);
          const [item] = t.items.splice(index, 1);
          if (item) t.items.splice(Math.min(op.index, t.items.length), 0, item);
          said.push(`reordered ${t.title}`);
          break;
        }
        case "set_section": {
          const s =
            op.section === "summary"
              ? data.summary
              : isSectionType(op.section)
                ? data.sections[op.section]
                : data.customSections.find((c) => c.id === op.section);
          if (!s) throw new OpError(`There is no section "${op.section}".`);
          if (op.title !== undefined) s.title = op.title;
          if (op.columns !== undefined) s.columns = op.columns;
          if (op.hidden !== undefined) s.hidden = op.hidden;
          said.push("changed a section's settings");
          break;
        }
        case "remove_custom_section": {
          const index = data.customSections.findIndex((c) => c.id === op.sectionId);
          if (index < 0) throw new OpError(`There is no custom section "${op.sectionId}".`);
          const [gone] = data.customSections.splice(index, 1);
          for (const page of data.metadata.layout.pages) {
            page.main = page.main.filter((id) => id !== op.sectionId);
            page.sidebar = page.sidebar.filter((id) => id !== op.sectionId);
          }
          said.push(`removed the section ${gone?.title ?? ""}`.trim());
          break;
        }
        case "set_template": {
          data.metadata.template = op.template;
          said.push(`switched to the ${op.template} template`);
          break;
        }
        case "set_layout": {
          data.metadata.layout = op.layout;
          said.push("rearranged the layout");
          break;
        }
        case "set_design": {
          const m = data.metadata;
          if (op.colors) m.colors = { ...m.colors, ...op.colors };
          if (op.page) m.page = { ...m.page, ...op.page };
          if (op.level) m.level = op.level;
          if (op.typography?.body)
            m.typography.body = { ...m.typography.body, ...op.typography.body };
          if (op.typography?.heading)
            m.typography.heading = { ...m.typography.heading, ...op.typography.heading };
          said.push("changed the design");
          break;
        }
        case "replace_data": {
          data = parseResumeData(op.data);
          said.push("replaced the whole resume");
          break;
        }
      }
    } catch (error) {
      if (error instanceof OpError) throw new OpError(`${at}: ${error.message}`, error.hint);
      if (error instanceof z.ZodError) throw new OpError(`${at}: ${issues(error)}`);
      throw error;
    }
  });

  const unique = [...new Set(said)];
  const summary = unique.length === 0 ? "No change" : unique.join(", ");
  return {
    data: parseResumeData(data),
    itemIds,
    summary: summary.charAt(0).toUpperCase() + summary.slice(1),
  };
}
