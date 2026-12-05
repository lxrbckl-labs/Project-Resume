import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const meta = sqliteTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const sessions = sqliteTable("sessions", {
  idHash: text("id_hash").primaryKey(),
  createdAt: text("created_at").notNull(),
  expiresAt: text("expires_at").notNull(),
});

export const resumes = sqliteTable("resumes", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  tags: text("tags").notNull().default("[]"),
  data: text("data").notNull(),
  jobPosting: text("job_posting"),
  revision: integer("revision").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  trashedAt: text("trashed_at"),
  pinnedAt: text("pinned_at"),
});

export const resumeVersions = sqliteTable(
  "resume_versions",
  {
    resumeId: text("resume_id").notNull(),
    revision: integer("revision").notNull(),
    title: text("title").notNull(),
    data: text("data").notNull(),
    actorType: text("actor_type").notNull(),
    actorLabel: text("actor_label").notNull(),
    tokenId: text("token_id"),
    summary: text("summary").notNull(),
    restoredFrom: integer("restored_from"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.resumeId, t.revision] })],
);

export const kbFolders = sqliteTable("kb_folders", {
  id: text("id").primaryKey(),
  parentId: text("parent_id"),
  name: text("name").notNull(),
  createdAt: text("created_at").notNull(),
});

export const kbEntries = sqliteTable("kb_entries", {
  id: text("id").primaryKey(),
  folderId: text("folder_id"),
  title: text("title").notNull(),
  kind: text("kind").notNull(),
  content: text("content").notNull(),
  tags: text("tags").notNull().default("[]"),
  fileName: text("file_name"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const instructions = sqliteTable("instructions", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  scope: text("scope").notNull(),
  resumeId: text("resume_id"),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const shareLinks = sqliteTable("share_links", {
  id: text("id").primaryKey(),
  resumeId: text("resume_id").notNull(),
  name: text("name").notNull(),
  token: text("token").notNull(),
  createdAt: text("created_at").notNull(),
  revokedAt: text("revoked_at"),
});

export const shareViews = sqliteTable("share_views", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  linkId: text("link_id").notNull(),
  viewedAt: text("viewed_at").notNull(),
  device: text("device").notNull(),
  referrer: text("referrer").notNull(),
  visitorHash: text("visitor_hash").notNull(),
});

export const agentTokens = sqliteTable("agent_tokens", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  tokenHash: text("token_hash").notNull(),
  prefix: text("prefix").notNull(),
  scope: text("scope").notNull(),
  createdAt: text("created_at").notNull(),
  lastUsedAt: text("last_used_at"),
  revokedAt: text("revoked_at"),
});

export const auditLog = sqliteTable("audit_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  at: text("at").notNull(),
  actorType: text("actor_type").notNull(),
  actorLabel: text("actor_label").notNull(),
  tokenId: text("token_id"),
  action: text("action").notNull(),
  targetType: text("target_type").notNull(),
  targetId: text("target_id"),
  summary: text("summary").notNull(),
});
