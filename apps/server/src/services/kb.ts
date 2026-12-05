import {
  type Actor,
  KB_KINDS,
  type KbEntry,
  type KbEntryInput,
  type KbEntryPatch,
  type KbEntrySummary,
  type KbFolder,
  type KbKind,
  type KbTree,
  type KbUploadResult,
  kbEntryInput,
} from "@resume/schema";
import { asc, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { kbEntries, kbFolders } from "../db/schema.js";
import { AppError, notFound } from "../errors.js";
import { newId, nowIso } from "../ids.js";
import type { Audit } from "./audit.js";

type EntryRow = typeof kbEntries.$inferSelect;

const TEXT_EXTENSIONS = new Set([
  "md",
  "markdown",
  "txt",
  "text",
  "json",
  "yaml",
  "yml",
  "csv",
  "tsv",
  "tex",
  "html",
  "htm",
  "xml",
  "rst",
  "org",
  "rtf",
]);
const MAX_FILES = 2000;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_CONTENT_CHARS = 500_000;

export interface UploadFile {
  /** Path relative to what was picked, with `/` separators: `Jobs/Acme/notes.md`. */
  path: string;
  bytes: Uint8Array;
}

async function readText(name: string, bytes: Uint8Array): Promise<string | { skip: string }> {
  const ext = name.includes(".") ? (name.split(".").pop() ?? "").toLowerCase() : "";
  try {
    if (ext === "pdf") {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
      const merged = (Array.isArray(text) ? text.join("\n\n") : text).trim();
      return (
        merged || {
          skip: "The PDF has no text layer (a scan). Ask an agent to read it and add an entry.",
        }
      );
    }
    if (ext === "docx") {
      const mammoth = await import("mammoth");
      const { value } = await mammoth.default.extractRawText({ buffer: Buffer.from(bytes) });
      return value.trim() || { skip: "The document is empty." };
    }
  } catch {
    return { skip: `The ${ext.toUpperCase()} file could not be read.` };
  }
  if (!TEXT_EXTENSIONS.has(ext) && ext !== "")
    return {
      skip: `.${ext} files are not read. Text, Markdown, JSON, CSV, HTML, PDF and DOCX are.`,
    };
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (text.includes("\u0000")) return { skip: "The file is not text." };
  return text;
}

export function createKbService(db: Db, audit: Audit) {
  const summary = (row: EntryRow): KbEntrySummary => ({
    id: row.id,
    folderId: row.folderId,
    title: row.title,
    kind: (KB_KINDS as readonly string[]).includes(row.kind) ? (row.kind as KbKind) : "note",
    tags: JSON.parse(row.tags) as string[],
    fileName: row.fileName,
    preview: row.content.replace(/\s+/g, " ").trim().slice(0, 200),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });

  const entryRow = (id: string): EntryRow => {
    const row = db.select().from(kbEntries).where(eq(kbEntries.id, id)).get();
    if (!row) throw notFound("knowledge base entry", id);
    return row;
  };

  const folderRow = (id: string) => {
    const row = db.select().from(kbFolders).where(eq(kbFolders.id, id)).get();
    if (!row) throw notFound("knowledge base folder", id);
    return row;
  };

  const checkFolder = (id: string | null | undefined) => {
    if (id) folderRow(id);
  };

  const folders = (): KbFolder[] => db.select().from(kbFolders).orderBy(asc(kbFolders.name)).all();

  /** The folder's path in words: "Jobs / Acme". */
  const folderPath = (id: string | null): string => {
    const all = new Map(folders().map((f) => [f.id, f]));
    const parts: string[] = [];
    let at = id ? all.get(id) : undefined;
    while (at && parts.length < 50) {
      parts.unshift(at.name);
      at = at.parentId ? all.get(at.parentId) : undefined;
    }
    return parts.join(" / ");
  };

  return {
    tree(): KbTree {
      return {
        folders: folders(),
        entries: db
          .select()
          .from(kbEntries)
          .orderBy(asc(kbEntries.title))
          .all()
          .map((row) => summary(row)),
      };
    },

    search(q: string): KbEntrySummary[] {
      const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
      return db
        .select()
        .from(kbEntries)
        .orderBy(asc(kbEntries.title))
        .all()
        .filter((row) => {
          const hay =
            `${row.title}\n${row.tags}\n${row.kind}\n${row.fileName ?? ""}\n${row.content}`.toLowerCase();
          return words.every((word) => hay.includes(word));
        })
        .map((row) => summary(row));
    },

    get(id: string): KbEntry {
      const row = entryRow(id);
      return { ...summary(row), content: row.content };
    },

    folderPath,

    create(actor: Actor, input: KbEntryInput, fileName: string | null = null): KbEntry {
      const value = kbEntryInput.parse(input);
      checkFolder(value.folderId);
      const at = nowIso();
      const id = newId("kbe");
      db.insert(kbEntries)
        .values({
          id,
          folderId: value.folderId,
          title: value.title,
          kind: value.kind,
          content: value.content,
          tags: JSON.stringify(value.tags),
          fileName,
          createdAt: at,
          updatedAt: at,
        })
        .run();
      audit.record(
        actor,
        "kb.created",
        "kb_entry",
        id,
        `Added "${value.title}" to the knowledge base`,
      );
      return this.get(id);
    },

    update(actor: Actor, id: string, patch: KbEntryPatch): KbEntry {
      const current = entryRow(id);
      if (patch.folderId !== undefined) checkFolder(patch.folderId);
      db.update(kbEntries)
        .set({
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.kind !== undefined ? { kind: patch.kind } : {}),
          ...(patch.content !== undefined ? { content: patch.content } : {}),
          ...(patch.tags !== undefined ? { tags: JSON.stringify(patch.tags) } : {}),
          ...(patch.folderId !== undefined ? { folderId: patch.folderId } : {}),
          updatedAt: nowIso(),
        })
        .where(eq(kbEntries.id, id))
        .run();
      audit.record(
        actor,
        "kb.updated",
        "kb_entry",
        id,
        `Changed "${patch.title ?? current.title}" in the knowledge base`,
        { foldMs: 180_000 },
      );
      return this.get(id);
    },

    remove(actor: Actor, id: string): void {
      const current = entryRow(id);
      db.delete(kbEntries).where(eq(kbEntries.id, id)).run();
      audit.record(
        actor,
        "kb.deleted",
        "kb_entry",
        id,
        `Deleted "${current.title}" from the knowledge base`,
      );
    },

    createFolder(actor: Actor, name: string, parentId: string | null): KbFolder {
      checkFolder(parentId);
      const folder = { id: newId("kbf"), parentId, name, createdAt: nowIso() };
      db.insert(kbFolders).values(folder).run();
      audit.record(actor, "kb.folder_created", "kb_folder", folder.id, `Made the folder "${name}"`);
      return folder;
    },

    updateFolder(
      actor: Actor,
      id: string,
      patch: { name?: string; parentId?: string | null },
    ): KbFolder {
      const current = folderRow(id);
      if (patch.parentId) {
        // A folder cannot go inside itself or one of its own folders.
        const all = new Map(folders().map((f) => [f.id, f]));
        let at: KbFolder | undefined = folderRow(patch.parentId);
        for (let depth = 0; at && depth < 100; depth++) {
          if (at.id === id)
            throw new AppError("invalid_input", "A folder cannot be moved into itself.");
          at = at.parentId ? all.get(at.parentId) : undefined;
        }
      }
      db.update(kbFolders)
        .set({
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.parentId !== undefined ? { parentId: patch.parentId } : {}),
        })
        .where(eq(kbFolders.id, id))
        .run();
      audit.record(
        actor,
        "kb.folder_updated",
        "kb_folder",
        id,
        `Changed the folder "${patch.name ?? current.name}"`,
      );
      return folderRow(id);
    },

    removeFolder(actor: Actor, id: string): void {
      const current = folderRow(id);
      db.delete(kbFolders).where(eq(kbFolders.id, id)).run();
      audit.record(
        actor,
        "kb.folder_deleted",
        "kb_folder",
        id,
        `Deleted the folder "${current.name}" and what was in it`,
      );
    },

    /** Files keep their folders: `Jobs/Acme/notes.md` lands in Jobs / Acme under `folderId`. */
    async upload(
      actor: Actor,
      files: UploadFile[],
      folderId: string | null,
    ): Promise<KbUploadResult> {
      checkFolder(folderId);
      if (files.length > MAX_FILES)
        throw new AppError(
          "invalid_input",
          `At most ${MAX_FILES} files in one upload; this one has ${files.length}.`,
        );
      const result: KbUploadResult = { folders: [], entries: [], skipped: [] };
      // Read everything first, so a bad file never leaves half an upload behind.
      const read: Array<{ parts: string[]; name: string; text: string }> = [];
      for (const file of files) {
        const parts = file.path
          .split(/[\\/]+/)
          .filter((part) => part && part !== "." && part !== "..");
        const name = parts.pop();
        if (!name) continue;
        if (
          name.startsWith(".") ||
          parts.some((part) => part.startsWith(".") || part === "node_modules")
        )
          continue;
        if (file.bytes.byteLength > MAX_FILE_BYTES) {
          result.skipped.push({ path: file.path, reason: "Larger than 10 MB." });
          continue;
        }
        if (file.bytes.byteLength === 0) {
          result.skipped.push({ path: file.path, reason: "The file is empty." });
          continue;
        }
        const text = await readText(name, file.bytes);
        if (typeof text !== "string") {
          result.skipped.push({ path: file.path, reason: text.skip });
          continue;
        }
        read.push({ parts, name, text: text.slice(0, MAX_CONTENT_CHARS) });
      }
      const at = nowIso();
      db.transaction((tx) => {
        const cache = new Map<string, string>();
        const ensure = (parts: string[]): string | null => {
          let parent = folderId;
          let key = folderId ?? "";
          for (const part of parts) {
            key += `/${part}`;
            let id = cache.get(key);
            if (!id) {
              const existing = tx
                .select()
                .from(kbFolders)
                .where(parent ? eq(kbFolders.parentId, parent) : isNull(kbFolders.parentId))
                .all()
                .find((f) => f.name === part);
              if (existing) id = existing.id;
              else {
                const folder = { id: newId("kbf"), parentId: parent, name: part, createdAt: at };
                tx.insert(kbFolders).values(folder).run();
                result.folders.push(folder);
                id = folder.id;
              }
              cache.set(key, id);
            }
            parent = id;
          }
          return parent;
        };
        for (const file of read) {
          const row: EntryRow = {
            id: newId("kbe"),
            folderId: ensure(file.parts),
            title: file.name.replace(/\.[^.]+$/, "") || file.name,
            kind: "document",
            content: file.text,
            tags: "[]",
            fileName: file.name,
            createdAt: at,
            updatedAt: at,
          };
          tx.insert(kbEntries).values(row).run();
          result.entries.push(summary(row));
        }
      });
      if (result.entries.length > 0 || result.folders.length > 0) {
        audit.record(
          actor,
          "kb.uploaded",
          "kb_folder",
          folderId,
          `Uploaded ${result.entries.length} file${result.entries.length === 1 ? "" : "s"} to the knowledge base${result.folders.length ? ` (${result.folders.length} new folder${result.folders.length === 1 ? "" : "s"})` : ""}`,
        );
      }
      return result;
    },
  };
}

export type KbService = ReturnType<typeof createKbService>;
