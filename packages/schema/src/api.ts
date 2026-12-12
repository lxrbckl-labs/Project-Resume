/**
 * Everything that crosses the wire between the server, the web app and MCP: the stored objects
 * and the inputs that change them. The route table is in docs/api.md.
 */
import { z } from "zod";
import { type ResumeData, resumeDataSchema, type Template } from "./resume.js";

export type Iso = string;

export interface ApiError {
  code:
    | "unauthenticated"
    | "forbidden"
    | "not_found"
    | "invalid_input"
    | "conflict"
    | "read_only_token"
    | "rate_limited"
    | "unavailable"
    | "internal";
  message: string;
  hint?: string;
  example?: unknown;
}

/** Who did something: the one user, or an agent through a token. */
export interface Actor {
  type: "user" | "agent";
  /** "You" for the user; the agent's name ("Claude Code", "Codex", or the token's name). */
  label: string;
  tokenId?: string;
}

// ---------- Resumes ----------

export interface JobPosting {
  url: string;
  title: string;
  company: string;
  /** The posting as plain text. */
  text: string;
  /** How the text got here: fetched from the URL, or pasted. */
  origin: "fetched" | "pasted";
  savedAt: Iso;
}

export interface ResumeSummary {
  id: string;
  title: string;
  tags: string[];
  template: Template;
  /** The name on the resume, for the list card. */
  name: string;
  headline: string;
  /** Present when the resume is tailored to a posting. */
  job: { title: string; company: string; url: string } | null;
  revision: number;
  createdAt: Iso;
  updatedAt: Iso;
  trashedAt: Iso | null;
  /** When it was pinned to the top of the list, or null. */
  pinnedAt: Iso | null;
}

export interface Resume extends ResumeSummary {
  data: ResumeData;
  jobPosting: JobPosting | null;
}

export const RESUME_FILTERS = ["all", "base", "tailored", "trashed"] as const;
export type ResumeFilter = (typeof RESUME_FILTERS)[number];

export const createResumeInput = z.object({
  title: z.string().trim().min(1).max(200),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  /** Copy this resume (data and posting). */
  fromResumeId: z.string().optional(),
  /** Start from the sample content instead of an empty resume. */
  sample: z.boolean().optional(),
});
export type CreateResumeInput = z.infer<typeof createResumeInput>;

export const updateResumeInput = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  /** Pin to, or unpin from, the top of the list. Not an edit: the resume's date stays. */
  pinned: z.boolean().optional(),
});
export type UpdateResumeInput = z.infer<typeof updateResumeInput>;

export const saveResumeDataInput = z.object({
  data: resumeDataSchema,
  /** The revision the editor loaded; a mismatch is a `conflict`. */
  expectedRevision: z.number().int().optional(),
});
export type SaveResumeDataInput = z.infer<typeof saveResumeDataInput>;

export const jobPostingInput = z
  .object({
    url: z.string().trim().max(2000).optional(),
    text: z.string().max(100_000).optional(),
    title: z.string().trim().max(300).optional(),
    company: z.string().trim().max(300).optional(),
  })
  .refine((v) => Boolean(v.url) || Boolean(v.text), {
    message: "Give a url, or paste the posting as text.",
  });
export type JobPostingInput = z.infer<typeof jobPostingInput>;

// ---------- Version history ----------

export interface VersionSummary {
  resumeId: string;
  revision: number;
  actor: Actor;
  /** One line in plain words: "Edited the summary", "Restored version 4". */
  summary: string;
  createdAt: Iso;
}

export interface Version extends VersionSummary {
  title: string;
  data: ResumeData;
}

// ---------- Knowledge base ----------

export const KB_KINDS = [
  "experience",
  "education",
  "project",
  "skill",
  "achievement",
  "certification",
  "profile",
  "document",
  "note",
] as const;
export type KbKind = (typeof KB_KINDS)[number];

export interface KbFolder {
  id: string;
  parentId: string | null;
  name: string;
  createdAt: Iso;
}

export interface KbEntrySummary {
  id: string;
  folderId: string | null;
  title: string;
  kind: KbKind;
  tags: string[];
  /** The uploaded file's name, when the entry came from an upload. */
  fileName: string | null;
  /** First 200 characters of the content. */
  preview: string;
  createdAt: Iso;
  updatedAt: Iso;
}

export interface KbEntry extends KbEntrySummary {
  /** Markdown or plain text. */
  content: string;
}

export interface KbTree {
  folders: KbFolder[];
  entries: KbEntrySummary[];
}

export const kbEntryInput = z.object({
  title: z.string().trim().min(1).max(300),
  kind: z.enum(KB_KINDS).default("note"),
  content: z.string().max(500_000).default(""),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  folderId: z.string().nullable().default(null),
});
export type KbEntryInput = z.input<typeof kbEntryInput>;

export const kbEntryPatch = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  kind: z.enum(KB_KINDS).optional(),
  content: z.string().max(500_000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  folderId: z.string().nullable().optional(),
});
export type KbEntryPatch = z.infer<typeof kbEntryPatch>;

export const kbFolderInput = z.object({
  name: z.string().trim().min(1).max(200),
  parentId: z.string().nullable().default(null),
});
export const kbFolderPatch = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  parentId: z.string().nullable().optional(),
});

/** What an upload did: folders made, entries made, and files left out with the reason. */
export interface KbUploadResult {
  folders: KbFolder[];
  entries: KbEntrySummary[];
  skipped: Array<{ path: string; reason: string }>;
}

// ---------- Build instructions ----------

export interface Instruction {
  id: string;
  title: string;
  /** What agents must do, in plain words. */
  body: string;
  /** "all": every resume. "resume": only `resumeId`. */
  scope: "all" | "resume";
  resumeId: string | null;
  enabled: boolean;
  createdAt: Iso;
  updatedAt: Iso;
}

export const instructionInput = z
  .object({
    title: z.string().trim().min(1).max(200),
    body: z.string().trim().min(1).max(20_000),
    scope: z.enum(["all", "resume"]).default("all"),
    resumeId: z.string().nullable().default(null),
    enabled: z.boolean().default(true),
  })
  .refine((v) => v.scope === "all" || Boolean(v.resumeId), {
    message: 'An instruction with scope "resume" needs a resumeId.',
  });
export type InstructionInput = z.input<typeof instructionInput>;

export const instructionPatch = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  body: z.string().trim().min(1).max(20_000).optional(),
  scope: z.enum(["all", "resume"]).optional(),
  resumeId: z.string().nullable().optional(),
  enabled: z.boolean().optional(),
});
export type InstructionPatch = z.infer<typeof instructionPatch>;

// ---------- Settings ----------

/** How long a resume may sit in the trash before it is deleted for good: the choices, in days. */
export const TRASH_DAYS_OPTIONS = [5, 10, 15, 20, 25, 30] as const;
export const TRASH_DAYS_DEFAULT = 30;

export interface AppSettings {
  /** A trashed resume is deleted for good once it has been in the trash this many days. */
  trashDays: number;
}

export const appSettingsInput = z.object({
  trashDays: z
    .number()
    .int()
    .refine((days) => (TRASH_DAYS_OPTIONS as readonly number[]).includes(days), {
      message: `Choose one of ${TRASH_DAYS_OPTIONS.join(", ")} days.`,
    })
    .optional(),
});
export type AppSettingsInput = z.infer<typeof appSettingsInput>;

// ---------- Sharing ----------

export interface ShareLink {
  id: string;
  resumeId: string;
  name: string;
  /** The public page: `/r/<token>`. */
  token: string;
  url: string;
  createdAt: Iso;
  revokedAt: Iso | null;
  /** Views by people (link-preview bots left out) in the last 30 days. */
  views30d: number;
  viewsTotal: number;
  lastViewedAt: Iso | null;
}

export interface ShareView {
  id: string;
  viewedAt: Iso;
  /** "Chrome on macOS", from the User-Agent. */
  device: string;
  referrer: string;
}

/** Every view of every share link over a stretch of days, for the chart on the resumes page. */
export interface ShareViewStats {
  /** How many days back the views go. */
  days: number;
  /** Every share link, viewed or not: who each one was given to and which resume it shows. */
  links: Array<{
    id: string;
    name: string;
    resumeId: string;
    resumeTitle: string;
    revokedAt: Iso | null;
  }>;
  /** One per view by a person, oldest first. */
  views: Array<{ linkId: string; viewedAt: Iso }>;
}

export const shareLinkInput = z.object({ name: z.string().trim().min(1).max(120) });

// ---------- Agent tokens and the audit log ----------

export interface AgentToken {
  id: string;
  name: string;
  /** The first characters of the secret, to tell tokens apart. */
  prefix: string;
  scope: "read" | "write";
  createdAt: Iso;
  lastUsedAt: Iso | null;
  revokedAt: Iso | null;
}

export const agentTokenInput = z.object({
  name: z.string().trim().min(1).max(80),
  scope: z.enum(["read", "write"]).default("write"),
});

export interface AuditEntry {
  id: string;
  at: Iso;
  actor: Actor;
  /** `<area>.<past-tense verb>`: resume.created, resume.edited, kb.created, share.revoked ... */
  action: string;
  targetType: "resume" | "kb_entry" | "kb_folder" | "instruction" | "share" | "token" | "session";
  targetId: string | null;
  /** One line in plain words. */
  summary: string;
}

export interface Me {
  username: string;
  /** The app's version, from the root package.json. */
  version: string;
}

export const loginInput = z.object({ username: z.string(), password: z.string() });

/** The shortest password the app accepts, from the environment or set in Settings. */
export const PASSWORD_MIN_LENGTH = 12;

export const changePasswordInput = z.object({
  current: z.string().min(1, "Enter your current password."),
  next: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `The new password needs at least ${PASSWORD_MIN_LENGTH} characters.`)
    .max(200),
});
export type ChangePasswordInput = z.infer<typeof changePasswordInput>;
