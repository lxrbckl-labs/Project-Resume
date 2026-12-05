/**
 * The MCP tools: a thin layer over the same services the web API uses, so every rule lives in one
 * place. Tools that share a subject fold into one tool with an `action`. Inputs are flat objects
 * (clients reject a union at the top of a tool schema): each field says which actions use it.
 */
import {
  type Actor,
  CUSTOM_SECTION_TYPES,
  FONT_FAMILIES,
  type Instruction,
  itemSchemas,
  KB_KINDS,
  type KbEntrySummary,
  type KbFolder,
  LEVEL_TYPES,
  RESUME_FILTERS,
  type Resume,
  resumeOp,
  SECTION_TYPES,
  TEMPLATES,
  templateInfo,
} from "@maiora/schema";
import { z } from "zod";
import { AppError } from "../errors.js";
import type { Services } from "../services/index.js";
import { resolveJobPosting } from "../services/job-posting.js";

export interface ToolContext {
  services: Services;
  actor: Actor;
  scope: "read" | "write";
  origin: string;
}

export interface ToolOutput {
  /** Readable text, carrying every ID the agent needs. */
  text: string;
  /** The same facts as JSON. */
  data?: Record<string, unknown>;
}

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  schema: z.ZodObject;
  /** True when this input changes something (needs a write token). */
  writes(input: Record<string, unknown>): boolean;
  readOnly: boolean;
  destructive: boolean;
  example: unknown;
  run(ctx: ToolContext, input: never): Promise<ToolOutput> | ToolOutput;
}

function need<T>(value: T | undefined | null, field: string, action: string): T {
  if (value === undefined || value === null || value === "")
    throw new AppError("invalid_input", `"${field}" is required for action "${action}".`);
  return value;
}

const instructionLines = (list: Instruction[]): string =>
  list.length === 0
    ? "(none)"
    : list
        .map(
          (i) =>
            `- [${i.id}] ${i.title} (${i.scope === "all" ? "all resumes" : `resume ${i.resumeId}`}):\n  ${i.body.replace(/\n/g, "\n  ")}`,
        )
        .join("\n");

function outline(resume: Resume): string {
  const { data } = resume;
  const lines = [
    `Resume ${resume.id} "${resume.title}" (revision ${resume.revision}, template ${data.metadata.template}${resume.trashedAt ? ", IN TRASH" : ""})`,
    `Name: ${data.basics.name || "(empty)"} | Headline: ${data.basics.headline || "(empty)"}`,
    `Summary: ${
      data.summary.content
        ? `${data.summary.content
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 160)}`
        : "(empty)"
    }`,
  ];
  const label = (item: Record<string, unknown>): string =>
    ["company", "school", "name", "title", "organization", "network", "language"]
      .map((key) => item[key])
      .find((value) => typeof value === "string" && value) as string;
  for (const type of SECTION_TYPES) {
    const items = data.sections[type].items as Array<Record<string, unknown>>;
    if (items.length === 0) continue;
    lines.push(`${type} (${items.length}):`);
    for (const item of items)
      lines.push(`  - ${item.id} ${label(item) ?? ""}${item.hidden ? " (hidden)" : ""}`);
  }
  for (const custom of data.customSections) {
    lines.push(
      `custom section ${custom.id} "${custom.title}" (type ${custom.type}, ${custom.items.length} items)`,
    );
  }
  if (resume.jobPosting)
    lines.push(
      `Job posting: ${resume.jobPosting.title || "(untitled)"}${resume.jobPosting.company ? ` at ${resume.jobPosting.company}` : ""} (read it with job_posting get)`,
    );
  return lines.join("\n");
}

const folderPaths = (folders: KbFolder[]): Map<string, string> => {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const paths = new Map<string, string>();
  for (const folder of folders) {
    const parts: string[] = [];
    let at: KbFolder | undefined = folder;
    while (at && parts.length < 50) {
      parts.unshift(at.name);
      at = at.parentId ? byId.get(at.parentId) : undefined;
    }
    paths.set(folder.id, parts.join(" / "));
  }
  return paths;
};

const entryLine = (e: KbEntrySummary, paths: Map<string, string>): string =>
  `- ${e.id} [${e.kind}] ${e.title}${e.folderId ? ` (in ${paths.get(e.folderId) ?? e.folderId})` : ""}${e.tags.length ? ` #${e.tags.join(" #")}` : ""}: ${e.preview.slice(0, 120)}`;

// ---------- start_here ----------

const TOPICS = ["overview", "resume_format", "editing", "design"] as const;

function formatTopic(): string {
  const fields = (type: (typeof SECTION_TYPES)[number]) =>
    Object.keys(itemSchemas[type].shape)
      .filter((key) => key !== "id" && key !== "hidden")
      .join(", ");
  return [
    "RESUME FORMAT",
    "A resume's data has: picture, basics {name, headline, email, phone, location, website {url, label}, customFields}, summary {title, columns, hidden, content}, sections, customSections, metadata.",
    "Text fields named description, content (and the summary) are HTML: use <p>, <ul><li>, <strong>, <em>, <a href>. Achievements read best as a <ul> of short <li> lines.",
    'Periods and dates are plain text as they should print: "Mar 2022 - Present".',
    "",
    "Built-in sections and their item fields (every item also has id and hidden):",
    ...SECTION_TYPES.map((type) => `- ${type}: ${fields(type)}`),
    "experience.roles is a list of {id, position, period, description} for several roles at one company.",
    "skills.level and languages.level are 0 to 5 (0 hides the marks). keywords are short strings.",
    "",
    `Custom sections hold items shaped like one of: ${CUSTOM_SECTION_TYPES.join(", ")} (summary = {content}).`,
    "Each section has title (empty = default name), columns (1-6), hidden.",
    "",
    "metadata.layout.pages is a list of pages, each {fullWidth, main: [section IDs], sidebar: [section IDs]}. A section ID is \"summary\", a built-in section name, or a custom section's id. A section prints only if it is in a page's main or sidebar list.",
  ].join("\n");
}

function editingTopic(): string {
  return [
    "EDITING A RESUME (edit_resume)",
    'Send {"resumeId": "res_...", "ops": [...]}. All ops apply together or none do; each call is one entry in the history (undo with resume_history).',
    "Write only what the knowledge base supports. Never invent facts that are in no entry.",
    "",
    "Ops:",
    '- {"op":"set_basics","basics":{"name":"...","headline":"...","email":"...","phone":"...","location":"...","website":{"url":"https://...","label":""}}}',
    '- {"op":"set_summary","content":"<p>...</p>"}',
    '- {"op":"upsert_item","section":"experience","item":{"company":"Acme","position":"Engineer","location":"Remote","period":"2021 - Present","description":"<ul><li>...</li></ul>"}}   (no id: adds; with an existing id: only the fields you give change)',
    '- {"op":"remove_item","section":"skills","itemId":"itm_..."}',
    '- {"op":"move_item","section":"experience","itemId":"itm_...","index":0}',
    '- {"op":"set_section","section":"skills","title":"Technical skills","columns":2,"hidden":false}',
    '- {"op":"remove_custom_section","sectionId":"itm_..."}',
    '- {"op":"set_template","template":"azurill"}',
    '- {"op":"set_layout","layout":{"sidebarWidth":32,"pages":[{"fullWidth":false,"main":["summary","experience"],"sidebar":["skills","education"]}]}}',
    '- {"op":"set_design","colors":{"primary":"rgba(13, 148, 136, 1)"},"typography":{"body":{"fontFamily":"Inter","fontSize":10}},"page":{"format":"letter"},"level":"circle"}',
    '- {"op":"replace_data","data":{...the whole document...}}  (rarely needed)',
    "",
    "Pass expectedRevision (the revision you read) to be refused if someone changed the resume meanwhile.",
  ].join("\n");
}

function designTopic(): string {
  return [
    "DESIGN",
    `Templates: ${TEMPLATES.map((t) => `${t} (${templateInfo[t].description})`).join("; ")}.`,
    `Fonts (metadata.typography.body|heading.fontFamily): ${FONT_FAMILIES.join(", ")}.`,
    `Level styles: ${LEVEL_TYPES.join(", ")}. Page formats: a4, letter. Sizes are points.`,
    "Colours are rgba(r, g, b, a) strings: metadata.colors.primary (accent), text, background.",
    "Two-column templates use each page's main and sidebar lists and layout.sidebarWidth (percent). Onyx prints main, then sidebar, in one column.",
    "Keep a resume to one page unless the user's instructions say otherwise: fewer, stronger bullets beat a second page.",
  ].join("\n");
}

const startHere: ToolDef = {
  name: "start_here",
  title: "Start here",
  description:
    "Call this first. Explains what this resume builder holds, the job in order, the rules, the user's build instructions, and what exists right now. Pass topic for detail: resume_format, editing, design.",
  schema: z.object({
    topic: z
      .enum(TOPICS)
      .optional()
      .describe("overview (default), resume_format, editing or design."),
  }),
  writes: () => false,
  readOnly: true,
  destructive: false,
  example: {},
  run(ctx, input: { topic?: (typeof TOPICS)[number] }) {
    if (input.topic === "resume_format") return { text: formatTopic() };
    if (input.topic === "editing") return { text: editingTopic() };
    if (input.topic === "design") return { text: designTopic() };
    const { resumes, kb, instructions } = ctx.services;
    const list = resumes.list().resumes;
    const tree = kb.tree();
    const rules = instructions.applicable();
    const text = [
      "MAIORA: a self-hosted resume builder for one person. You operate it for them: everything they can do in the app, you can do with these tools.",
      `You are signed in as "${ctx.actor.label}" with a ${ctx.scope === "write" ? "read and write" : "READ-ONLY"} token. Every change you make is recorded in their activity log under that name.`,
      "",
      "WHAT IS HERE",
      "- Knowledge base (tool: knowledge): the facts about the person's career. It is the ONLY source of truth for resume content.",
      "- Resumes (tools: resumes, edit_resume, resume_history): documents built from those facts.",
      "- Build instructions (tool: instructions): the person's standing rules for how resumes are written. Follow them.",
      "- Job postings (tool: job_posting): a posting saved on a resume, which that resume is tailored to.",
      "- Share links and who viewed them (tool: share_links), PDF export (tool: export_pdf), activity log (tool: activity).",
      "",
      "THE JOB, IN ORDER",
      "1. Read the build instructions that apply (below, and `resumes get` returns the ones for that resume).",
      "2. Read the knowledge base: `knowledge` tree, then get the entries that matter (several ids per call).",
      "3. Building a new resume: `resumes create`, then `edit_resume` with ops. Tailoring: `resumes create` with fromResumeId (a copy of a base resume), `job_posting set` (or read the one already saved), then `edit_resume` so the content answers the posting.",
      "4. Check your work with `resumes get`. Hand the person a PDF link with `export_pdf` if they asked for one.",
      "",
      "RULES",
      "- Never invent facts. Every item, bullet and number must come from a knowledge base entry (or from the person in this conversation; then also save it to the knowledge base).",
      "- Tailoring means choosing, ordering and wording true facts for the posting. It never means adding skills or experience the person does not have.",
      "- The build instructions win over your own style preferences. A resume's own instructions win over the ones for all resumes.",
      `- You cannot delete a resume for good, manage tokens, change the person's settings, or sign in as the person. Move a resume to the trash instead: the app deletes trashed resumes for good after ${ctx.services.settings.get().trashDays} days (the person's setting), so trash only what should go.`,
      "",
      `BUILD INSTRUCTIONS FOR ALL RESUMES (${rules.length})`,
      instructionLines(rules),
      "",
      `RIGHT NOW: ${list.length} resume${list.length === 1 ? "" : "s"}, ${tree.entries.length} knowledge base entr${tree.entries.length === 1 ? "y" : "ies"} in ${tree.folders.length} folder${tree.folders.length === 1 ? "" : "s"}.`,
      ...list
        .slice(0, 20)
        .map(
          (r) =>
            `- ${r.id} "${r.title}"${r.pinnedAt ? " [pinned]" : ""}${r.job ? ` (tailored: ${r.job.title}${r.job.company ? ` at ${r.job.company}` : ""})` : ""}`,
        ),
      "",
      'More: start_here {"topic":"resume_format"} (the data shape), {"topic":"editing"} (ops with examples), {"topic":"design"} (templates, fonts, layout).',
    ].join("\n");
    return {
      text,
      data: { resumes: list.length, entries: tree.entries.length, instructions: rules },
    };
  },
};

// ---------- resumes ----------

const resumesTool: ToolDef = {
  name: "resumes",
  title: "Resumes",
  description:
    "List, read, create, rename, tag, pin, trash and restore resumes. Actions: list (q, filter, tag; newest edit first, pinned resumes ahead), get (id; view outline or full), create (title; fromResumeId to copy, sample for sample content), update (id; title, tags, pinned), trash (id; the app deletes trashed resumes for good after a number of days the person chose), restore (id). get returns the data, the job posting summary and the build instructions that apply.",
  schema: z.object({
    action: z.enum(["list", "get", "create", "update", "trash", "restore"]),
    id: z.string().optional().describe("Resume ID (res_...). For get, update, trash, restore."),
    q: z.string().optional().describe("list: words to search for in titles, names, tags and jobs."),
    filter: z
      .enum(RESUME_FILTERS)
      .optional()
      .describe("list: all (default), base, tailored or trashed."),
    tag: z.string().optional().describe("list: only resumes with this tag."),
    view: z
      .enum(["outline", "full"])
      .optional()
      .describe(
        "get: outline (default: sections and item IDs) or full (the whole document as JSON).",
      ),
    title: z.string().optional().describe("create, update: the resume's title in the list."),
    tags: z.array(z.string()).optional().describe("create, update: tags."),
    pinned: z
      .boolean()
      .optional()
      .describe("update: true pins the resume to the top of the list, false unpins it."),
    fromResumeId: z
      .string()
      .optional()
      .describe("create: copy this resume (the way to start a tailored version)."),
    sample: z.boolean().optional().describe("create: start from sample content."),
  }),
  writes: (input) => !["list", "get"].includes(input.action as string),
  readOnly: false,
  destructive: false,
  example: { action: "get", id: "res_0123456789abcdef", view: "full" },
  run(
    ctx,
    input: {
      action: string;
      id?: string;
      q?: string;
      filter?: (typeof RESUME_FILTERS)[number];
      tag?: string;
      view?: string;
      title?: string;
      tags?: string[];
      pinned?: boolean;
      fromResumeId?: string;
      sample?: boolean;
    },
  ) {
    const { resumes, instructions, settings } = ctx.services;
    switch (input.action) {
      case "list": {
        const found = resumes.list({ q: input.q, filter: input.filter, tag: input.tag });
        return {
          text:
            found.resumes.length === 0
              ? "No resumes match."
              : [
                  `${found.resumes.length} resume(s):`,
                  ...found.resumes.map(
                    (r) =>
                      `- ${r.id} "${r.title}"${r.pinnedAt ? " [pinned]" : ""} (${r.template}, revision ${r.revision}${r.tags.length ? `, tags: ${r.tags.join(", ")}` : ""}${r.job ? `, tailored to ${r.job.title || "a posting"}${r.job.company ? ` at ${r.job.company}` : ""}` : ""}, updated ${r.updatedAt})`,
                  ),
                ].join("\n"),
          data: { resumes: found.resumes, tags: found.tags },
        };
      }
      case "get": {
        const resume = resumes.get(need(input.id, "id", "get"));
        const rules = instructions.applicable(resume.id);
        const head = `${outline(resume)}\n\nBuild instructions that apply (${rules.length}):\n${instructionLines(rules)}`;
        if (input.view === "full") {
          return {
            text: `${head}\n\nData:\n${JSON.stringify(resume.data)}`,
            data: {
              resume: {
                ...resume,
                jobPosting: resume.jobPosting ? { ...resume.jobPosting, text: undefined } : null,
              },
              instructions: rules,
            },
          };
        }
        return {
          text: `${head}\n\nFor the whole document: resumes {"action":"get","id":"${resume.id}","view":"full"}.`,
          data: { id: resume.id, revision: resume.revision, instructions: rules },
        };
      }
      case "create": {
        const resume = resumes.create(ctx.actor, {
          title: need(input.title, "title", "create"),
          tags: input.tags,
          fromResumeId: input.fromResumeId,
          sample: input.sample,
        });
        return {
          text: `Created resume ${resume.id} "${resume.title}" (revision ${resume.revision}).\nNext: edit_resume with ops.`,
          data: { id: resume.id, revision: resume.revision },
        };
      }
      case "update": {
        const resume = resumes.update(ctx.actor, need(input.id, "id", "update"), {
          title: input.title,
          tags: input.tags,
          pinned: input.pinned,
        });
        return {
          text: `Updated resume ${resume.id}: "${resume.title}", tags: ${resume.tags.join(", ") || "none"}, ${resume.pinnedAt ? "pinned to the top of the list" : "not pinned"}.`,
          data: { id: resume.id },
        };
      }
      case "trash": {
        const resume = resumes.trash(ctx.actor, need(input.id, "id", "trash"));
        return {
          text: `Moved "${resume.title}" to the trash. Restore it with action restore: the app deletes trashed resumes for good after ${settings.get().trashDays} days.`,
          data: { id: resume.id },
        };
      }
      case "restore": {
        const resume = resumes.restore(ctx.actor, need(input.id, "id", "restore"));
        return { text: `Restored "${resume.title}" from the trash.`, data: { id: resume.id } };
      }
    }
    throw new AppError("invalid_input", `Unknown action "${input.action}".`);
  },
};

// ---------- edit_resume ----------

const editResume: ToolDef = {
  name: "edit_resume",
  title: "Edit a resume",
  description:
    'Change a resume with named ops, applied together or not at all. Ops: set_basics, set_summary, upsert_item, remove_item, move_item, set_section, remove_custom_section, set_template, set_layout, set_design, replace_data. Examples of each: start_here {"topic":"editing"}.',
  schema: z.object({
    resumeId: z.string().describe("Resume ID (res_...)."),
    ops: z
      .array(z.record(z.string(), z.unknown()))
      .min(1)
      .max(100)
      .describe('The changes, in order. Each is an object with "op" and that op\'s fields.'),
    expectedRevision: z
      .number()
      .int()
      .optional()
      .describe("The revision you read; the edit is refused if the resume changed since."),
  }),
  writes: () => true,
  readOnly: false,
  destructive: true,
  example: {
    resumeId: "res_0123456789abcdef",
    ops: [
      {
        op: "upsert_item",
        section: "skills",
        item: { name: "Languages", keywords: ["TypeScript", "Python"] },
      },
    ],
  },
  run(ctx, input: { resumeId: string; ops: unknown[]; expectedRevision?: number }) {
    const ops = input.ops.map((raw, n) => {
      const parsed = resumeOp.safeParse(raw);
      if (parsed.success) return parsed.data;
      const name = (raw as { op?: unknown }).op;
      throw new AppError(
        "invalid_input",
        `ops[${n}]${typeof name === "string" ? ` (${name})` : ""}: ${parsed.error.issues
          .slice(0, 6)
          .map((i) => `${i.path.join(".") || "op"}: ${i.message}`)
          .join("; ")}`,
        { hint: 'Each op\'s exact shape, with examples: start_here {"topic":"editing"}.' },
      );
    });
    const result = ctx.services.resumes.edit(ctx.actor, input.resumeId, ops, {
      expectedRevision: input.expectedRevision,
    });
    return {
      text: `${result.summary}. "${result.title}" is now at revision ${result.revision}.${result.itemIds.length ? `\nItem IDs made or changed, in op order: ${result.itemIds.join(", ")}` : ""}`,
      data: { id: result.id, revision: result.revision, itemIds: result.itemIds },
    };
  },
};

// ---------- resume_history ----------

const resumeHistory: ToolDef = {
  name: "resume_history",
  title: "Resume history",
  description:
    "Every change to a resume is a version. Actions: list (resumeId), get (resumeId, revision: that version's data), restore (resumeId, revision: makes it current again as a new version), undo (resumeId: one step back; repeat to go further).",
  schema: z.object({
    action: z.enum(["list", "get", "restore", "undo"]),
    resumeId: z.string().describe("Resume ID (res_...)."),
    revision: z.number().int().optional().describe("get, restore: the version number from list."),
  }),
  writes: (input) => input.action === "restore" || input.action === "undo",
  readOnly: false,
  destructive: true,
  example: { action: "list", resumeId: "res_0123456789abcdef" },
  run(ctx, input: { action: string; resumeId: string; revision?: number }) {
    const { resumes } = ctx.services;
    switch (input.action) {
      case "list": {
        const versions = resumes.versions(input.resumeId);
        return {
          text: [
            `${versions.length} version(s), newest first:`,
            ...versions.map(
              (v) => `- ${v.revision}: ${v.summary} (${v.actor.label}, ${v.createdAt})`,
            ),
          ].join("\n"),
          data: { versions },
        };
      }
      case "get": {
        const version = resumes.version(input.resumeId, need(input.revision, "revision", "get"));
        return {
          text: `Version ${version.revision}: ${version.summary} (${version.actor.label}, ${version.createdAt})\n\nData:\n${JSON.stringify(version.data)}`,
          data: { revision: version.revision },
        };
      }
      case "restore": {
        const resume = resumes.restoreVersion(
          ctx.actor,
          input.resumeId,
          need(input.revision, "revision", "restore"),
        );
        return {
          text: `Restored version ${input.revision}. "${resume.title}" is now at revision ${resume.revision}.`,
          data: { id: resume.id, revision: resume.revision },
        };
      }
      case "undo": {
        const resume = resumes.undo(ctx.actor, input.resumeId);
        return {
          text: `Undid the last change. "${resume.title}" is now at revision ${resume.revision}.`,
          data: { id: resume.id, revision: resume.revision },
        };
      }
    }
    throw new AppError("invalid_input", `Unknown action "${input.action}".`);
  },
};

// ---------- knowledge ----------

const knowledge: ToolDef = {
  name: "knowledge",
  title: "Knowledge base",
  description:
    "The person's career facts: the only source for resume content. Actions: tree (all folders and entries, with previews), search (q), get (ids: full text of up to 20 entries), create (title, content; kind, tags, folderId), update (id; any field), delete (id), create_folder (name; parentId), update_folder (id; name, parentId), delete_folder (id: also deletes what is inside). Save new facts the person tells you here, so later resumes can use them.",
  schema: z.object({
    action: z.enum([
      "tree",
      "search",
      "get",
      "create",
      "update",
      "delete",
      "create_folder",
      "update_folder",
      "delete_folder",
    ]),
    q: z.string().optional().describe("search: words to look for in titles, tags and content."),
    ids: z.array(z.string()).max(20).optional().describe("get: entry IDs (kbe_...)."),
    id: z
      .string()
      .optional()
      .describe("update, delete: entry ID. update_folder, delete_folder: folder ID (kbf_...)."),
    title: z.string().optional().describe("create, update: the entry's title."),
    kind: z.enum(KB_KINDS).optional().describe("create, update: what the entry is."),
    content: z
      .string()
      .optional()
      .describe("create, update: the facts, as Markdown or plain text."),
    tags: z.array(z.string()).optional().describe("create, update: tags."),
    folderId: z
      .string()
      .nullable()
      .optional()
      .describe("create, update: the folder (kbf_...), or null for the top level."),
    name: z.string().optional().describe("create_folder, update_folder: the folder's name."),
    parentId: z
      .string()
      .nullable()
      .optional()
      .describe("create_folder, update_folder: the folder it sits in, or null."),
  }),
  writes: (input) => !["tree", "search", "get"].includes(input.action as string),
  readOnly: false,
  destructive: true,
  example: { action: "get", ids: ["kbe_0123456789abcdef"] },
  run(
    ctx,
    input: {
      action: string;
      q?: string;
      ids?: string[];
      id?: string;
      title?: string;
      kind?: (typeof KB_KINDS)[number];
      content?: string;
      tags?: string[];
      folderId?: string | null;
      name?: string;
      parentId?: string | null;
    },
  ) {
    const { kb } = ctx.services;
    switch (input.action) {
      case "tree": {
        const tree = kb.tree();
        const paths = folderPaths(tree.folders);
        return {
          text: [
            `${tree.folders.length} folder(s):`,
            ...tree.folders.map((f) => `- ${f.id} ${paths.get(f.id)}`),
            `${tree.entries.length} entr${tree.entries.length === 1 ? "y" : "ies"}:`,
            ...tree.entries.map((e) => entryLine(e, paths)),
            'Read entries in full with knowledge {"action":"get","ids":[...]}.',
          ].join("\n"),
          data: {
            folders: tree.folders,
            entries: tree.entries.map(({ preview: _preview, ...rest }) => rest),
          },
        };
      }
      case "search": {
        const entries = kb.search(need(input.q, "q", "search"));
        const paths = folderPaths(kb.tree().folders);
        return {
          text:
            entries.length === 0
              ? "No entries match."
              : [`${entries.length} match(es):`, ...entries.map((e) => entryLine(e, paths))].join(
                  "\n",
                ),
          data: { ids: entries.map((e) => e.id) },
        };
      }
      case "get": {
        const ids = need(input.ids, "ids", "get");
        const entries = ids.map((id) => kb.get(id));
        return {
          text: entries
            .map(
              (e) =>
                `=== ${e.id} [${e.kind}] ${e.title}${e.fileName ? ` (file ${e.fileName})` : ""} ===\n${e.content}`,
            )
            .join("\n\n"),
          data: { ids: entries.map((e) => e.id) },
        };
      }
      case "create": {
        const entry = kb.create(ctx.actor, {
          title: need(input.title, "title", "create"),
          content: input.content ?? "",
          kind: input.kind,
          tags: input.tags,
          folderId: input.folderId ?? null,
        });
        return { text: `Added entry ${entry.id} "${entry.title}".`, data: { id: entry.id } };
      }
      case "update": {
        const entry = kb.update(ctx.actor, need(input.id, "id", "update"), {
          title: input.title,
          kind: input.kind,
          content: input.content,
          tags: input.tags,
          ...(input.folderId !== undefined ? { folderId: input.folderId } : {}),
        });
        return { text: `Updated entry ${entry.id} "${entry.title}".`, data: { id: entry.id } };
      }
      case "delete": {
        const id = need(input.id, "id", "delete");
        const entry = kb.get(id);
        kb.remove(ctx.actor, id);
        return {
          text: `Deleted entry ${id} "${entry.title}".`,
        };
      }
      case "create_folder": {
        const folder = kb.createFolder(
          ctx.actor,
          need(input.name, "name", "create_folder"),
          input.parentId ?? null,
        );
        return { text: `Made folder ${folder.id} "${folder.name}".`, data: { id: folder.id } };
      }
      case "update_folder": {
        const folder = kb.updateFolder(ctx.actor, need(input.id, "id", "update_folder"), {
          name: input.name,
          ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
        });
        return { text: `Updated folder ${folder.id} "${folder.name}".`, data: { id: folder.id } };
      }
      case "delete_folder": {
        const id = need(input.id, "id", "delete_folder");
        kb.removeFolder(ctx.actor, id);
        return { text: `Deleted folder ${id} and what was in it.` };
      }
    }
    throw new AppError("invalid_input", `Unknown action "${input.action}".`);
  },
};

// ---------- instructions ----------

const instructionsTool: ToolDef = {
  name: "instructions",
  title: "Build instructions",
  description:
    "The person's standing rules for building resumes; follow the enabled ones. Actions: list (resumeId optional: those for all resumes plus that resume's), create (title, body; scope all or resume with resumeId), update (id; any field), delete (id). Add or change one only when the person asks.",
  schema: z.object({
    action: z.enum(["list", "create", "update", "delete"]),
    id: z.string().optional().describe("update, delete: instruction ID (ins_...)."),
    resumeId: z
      .string()
      .nullable()
      .optional()
      .describe("list: a resume. create, update: the resume a scope-resume instruction is for."),
    title: z.string().optional().describe("create, update."),
    body: z.string().optional().describe("create, update: what to do, in plain words."),
    scope: z.enum(["all", "resume"]).optional().describe("create, update: all resumes, or one."),
    enabled: z.boolean().optional().describe("create, update: off means agents ignore it."),
  }),
  writes: (input) => input.action !== "list",
  readOnly: false,
  destructive: true,
  example: { action: "list" },
  run(
    ctx,
    input: {
      action: string;
      id?: string;
      resumeId?: string | null;
      title?: string;
      body?: string;
      scope?: "all" | "resume";
      enabled?: boolean;
    },
  ) {
    const { instructions } = ctx.services;
    switch (input.action) {
      case "list": {
        const list = instructions.list(input.resumeId ?? undefined);
        return {
          text:
            list.length === 0
              ? "There are no build instructions."
              : list
                  .map(
                    (i) =>
                      `- [${i.id}] ${i.title} (${i.scope === "all" ? "all resumes" : `resume ${i.resumeId}`}, ${i.enabled ? "on" : "OFF"}):\n  ${i.body.replace(/\n/g, "\n  ")}`,
                  )
                  .join("\n"),
          data: { instructions: list },
        };
      }
      case "create": {
        const made = instructions.create(ctx.actor, {
          title: need(input.title, "title", "create"),
          body: need(input.body, "body", "create"),
          scope: input.scope,
          resumeId: input.resumeId ?? null,
          enabled: input.enabled,
        });
        return { text: `Added instruction ${made.id} "${made.title}".`, data: { id: made.id } };
      }
      case "update": {
        const changed = instructions.update(ctx.actor, need(input.id, "id", "update"), {
          title: input.title,
          body: input.body,
          scope: input.scope,
          enabled: input.enabled,
          ...(input.resumeId !== undefined ? { resumeId: input.resumeId } : {}),
        });
        return {
          text: `Updated instruction ${changed.id} "${changed.title}".`,
          data: { id: changed.id },
        };
      }
      case "delete": {
        const id = need(input.id, "id", "delete");
        instructions.remove(ctx.actor, id);
        return { text: `Deleted instruction ${id}.` };
      }
    }
    throw new AppError("invalid_input", `Unknown action "${input.action}".`);
  },
};

// ---------- job_posting ----------

const jobPosting: ToolDef = {
  name: "job_posting",
  title: "Job posting",
  description:
    "The posting a resume is tailored to, stored on the resume. Actions: get (resumeId: the posting's text), set (resumeId and url: the app fetches the page; or text: the posting pasted, with optional title, company, url), clear (resumeId). If fetching a url fails, read the page yourself and call set with text.",
  schema: z.object({
    action: z.enum(["get", "set", "clear"]),
    resumeId: z.string().describe("Resume ID (res_...)."),
    url: z.string().optional().describe("set: the posting's link."),
    text: z
      .string()
      .optional()
      .describe("set: the posting as plain text (wins over fetching the url)."),
    title: z.string().optional().describe("set: the job title."),
    company: z.string().optional().describe("set: the company."),
  }),
  writes: (input) => input.action !== "get",
  readOnly: false,
  destructive: false,
  example: { action: "set", resumeId: "res_0123456789abcdef", url: "https://example.com/jobs/123" },
  async run(
    ctx,
    input: {
      action: string;
      resumeId: string;
      url?: string;
      text?: string;
      title?: string;
      company?: string;
    },
  ) {
    const { resumes } = ctx.services;
    switch (input.action) {
      case "get": {
        const posting = resumes.get(input.resumeId).jobPosting;
        if (!posting) return { text: "This resume has no job posting. Save one with action set." };
        return {
          text: `${posting.title || "(untitled posting)"}${posting.company ? ` at ${posting.company}` : ""}\n${posting.url || "(no link)"} (${posting.origin}, saved ${posting.savedAt})\n\n${posting.text}`,
          data: { title: posting.title, company: posting.company, url: posting.url },
        };
      }
      case "set": {
        if (!input.url && !input.text)
          throw new AppError("invalid_input", 'Give "url" or "text" for action "set".');
        resumes.get(input.resumeId);
        const posting = await resolveJobPosting({
          url: input.url,
          text: input.text,
          title: input.title,
          company: input.company,
        });
        resumes.setJobPosting(ctx.actor, input.resumeId, posting);
        return {
          text: `Saved the posting ${posting.title ? `"${posting.title}" ` : ""}${posting.company ? `at ${posting.company} ` : ""}(${posting.text.length} characters, ${posting.origin}). Read it with action get.`,
          data: { title: posting.title, company: posting.company },
        };
      }
      case "clear": {
        resumes.clearJobPosting(ctx.actor, input.resumeId);
        return { text: "Removed the job posting from the resume." };
      }
    }
    throw new AppError("invalid_input", `Unknown action "${input.action}".`);
  },
};

// ---------- share_links ----------

const shareLinks: ToolDef = {
  name: "share_links",
  title: "Share links",
  description:
    "Named public links to a resume, each with its own address and view count. Actions: list (resumeId), create (resumeId, name: who it is for), revoke (id: the link stops working), views (id: when it was opened; preview bots are left out), activity (days, default 7: views of every link, by day and by who, as on the Resumes page).",
  schema: z.object({
    action: z.enum(["list", "create", "revoke", "views", "activity"]),
    resumeId: z.string().optional().describe("list, create: resume ID (res_...)."),
    id: z.string().optional().describe("revoke, views: share link ID (shr_...)."),
    name: z.string().optional().describe('create: a name such as "Recruiter at Acme".'),
    days: z
      .number()
      .int()
      .min(1)
      .max(365)
      .optional()
      .describe("activity: how many days back to look (default 7)."),
  }),
  writes: (input) => input.action === "create" || input.action === "revoke",
  readOnly: false,
  destructive: true,
  example: { action: "create", resumeId: "res_0123456789abcdef", name: "Recruiter at Acme" },
  run(
    ctx,
    input: { action: string; resumeId?: string; id?: string; name?: string; days?: number },
  ) {
    const { shares } = ctx.services;
    switch (input.action) {
      case "list": {
        const list = shares.list(need(input.resumeId, "resumeId", "list"), ctx.origin);
        return {
          text:
            list.length === 0
              ? "This resume has no share links."
              : list
                  .map(
                    (s) =>
                      `- ${s.id} "${s.name}": ${s.url}${s.revokedAt ? " (REVOKED)" : ""}, ${s.views30d} view(s) in the last 30 days, ${s.viewsTotal} in all${s.lastViewedAt ? `, last ${s.lastViewedAt}` : ""}`,
                  )
                  .join("\n"),
          data: { shares: list },
        };
      }
      case "create": {
        const link = shares.create(
          ctx.actor,
          need(input.resumeId, "resumeId", "create"),
          need(input.name, "name", "create"),
          ctx.origin,
        );
        return {
          text: `Made share link ${link.id} "${link.name}": ${link.url}`,
          data: { id: link.id, url: link.url },
        };
      }
      case "revoke": {
        const link = shares.revoke(ctx.actor, need(input.id, "id", "revoke"), ctx.origin);
        return {
          text: `Revoked "${link.name}". ${link.url} no longer works.`,
          data: { id: link.id },
        };
      }
      case "views": {
        const views = shares.views(need(input.id, "id", "views"));
        return {
          text:
            views.length === 0
              ? "No views yet."
              : [
                  `${views.length} view(s), newest first:`,
                  ...views.map(
                    (v) =>
                      `- ${v.viewedAt}: ${v.device}${v.referrer ? ` (from ${v.referrer})` : ""}`,
                  ),
                ].join("\n"),
          data: { views },
        };
      }
      case "activity": {
        const days = input.days ?? 7;
        const stats = shares.stats(days);
        const links = new Map(stats.links.map((link) => [link.id, link]));
        // Per day (UTC date), newest first: how many views, and through which link.
        const byDay = new Map<string, Map<string, number>>();
        for (const view of stats.views) {
          const day = view.viewedAt.slice(0, 10);
          const counts = byDay.get(day) ?? new Map<string, number>();
          counts.set(view.linkId, (counts.get(view.linkId) ?? 0) + 1);
          byDay.set(day, counts);
        }
        const lines = [...byDay.entries()]
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([day, counts]) => {
            const who = [...counts.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([id, count]) => {
                const link = links.get(id);
                return `"${link?.name ?? id}" (${link?.resumeTitle ?? "a resume"}) ${count}`;
              });
            const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
            return `- ${day}: ${total} view(s): ${who.join(", ")}`;
          });
        return {
          text:
            stats.views.length === 0
              ? `No views of any share link in the last ${days} days.`
              : [
                  `${stats.views.length} view(s) across ${links.size} share link(s) in the last ${days} days (dates in UTC, newest first):`,
                  ...lines,
                ].join("\n"),
          data: { days, links: stats.links, views: stats.views },
        };
      }
    }
    throw new AppError("invalid_input", `Unknown action "${input.action}".`);
  },
};

// ---------- export_pdf ----------

const exportPdf: ToolDef = {
  name: "export_pdf",
  title: "Export a PDF",
  description:
    "A download link for a resume's PDF (selectable text), valid for 15 minutes and needing no sign-in. Fetch it with curl -o to save the file, or hand the link to the person.",
  schema: z.object({ resumeId: z.string().describe("Resume ID (res_...).") }),
  writes: () => false,
  readOnly: true,
  destructive: false,
  example: { resumeId: "res_0123456789abcdef" },
  run(ctx, input: { resumeId: string }) {
    const resume = ctx.services.resumes.get(input.resumeId);
    const expires = Date.now() + 15 * 60_000;
    const sig = ctx.services.accounts.sign(`pdf:${resume.id}:${expires}`);
    const url = `${ctx.origin}/api/resumes/${resume.id}/pdf?expires=${expires}&sig=${sig}`;
    return {
      text: `PDF of "${resume.title}" (revision ${resume.revision}), valid for 15 minutes:\n${url}\nSave it with: curl -sS -o resume.pdf "${url}"`,
      data: { url },
    };
  },
};

// ---------- activity ----------

const activity: ToolDef = {
  name: "activity",
  title: "Activity log",
  description:
    "What changed and who did it (the person, or an agent by name), newest first. actor: all (default), agent or user. before: an entry ID for the next page.",
  schema: z.object({
    actor: z.enum(["all", "agent", "user"]).optional(),
    limit: z.number().int().min(1).max(100).optional().describe("Default 30."),
    before: z.string().optional().describe("An entry ID from a previous page."),
  }),
  writes: () => false,
  readOnly: true,
  destructive: false,
  example: { actor: "agent", limit: 20 },
  run(ctx, input: { actor?: "all" | "agent" | "user"; limit?: number; before?: string }) {
    const page = ctx.services.audit.list({
      actor: input.actor,
      limit: input.limit ?? 30,
      before: input.before,
    });
    return {
      text:
        page.entries.length === 0
          ? "Nothing yet."
          : [
              ...page.entries.map(
                (e) =>
                  `- ${e.at} ${e.actor.label}: ${e.summary}${e.targetId ? ` (${e.targetId})` : ""}`,
              ),
              page.next ? `More: before "${page.next}".` : "(end)",
            ].join("\n"),
      data: { next: page.next },
    };
  },
};

export const TOOLS: ToolDef[] = [
  startHere,
  resumesTool,
  editResume,
  resumeHistory,
  knowledge,
  instructionsTool,
  jobPosting,
  shareLinks,
  exportPdf,
  activity,
];
