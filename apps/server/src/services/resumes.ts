import {
  type Actor,
  applyOps,
  type CreateResumeInput,
  defaultResumeData,
  type JobPosting,
  OpError,
  parseResumeData,
  type Resume,
  type ResumeData,
  type ResumeFilter,
  type ResumeOp,
  type ResumeSummary,
  type SaveResumeDataInput,
  sampleResumeData,
  type UpdateResumeInput,
  type Version,
  type VersionSummary,
} from "@maiora/schema";
import { and, desc, eq, lt } from "drizzle-orm";
import { ZodError } from "zod";
import type { Db } from "../db/client.js";
import { resumes, resumeVersions } from "../db/schema.js";
import { AppError, notFound } from "../errors.js";
import { newId, nowIso } from "../ids.js";
import type { Audit } from "./audit.js";

type Row = typeof resumes.$inferSelect;

/** Quick saves by the user within this window fold into one history entry. */
const FOLD_MS = 3 * 60_000;
const EDITOR_SUMMARY = "Edited in the editor";

function toSummary(row: Row): ResumeSummary {
  const data = JSON.parse(row.data) as ResumeData;
  const job = row.jobPosting ? (JSON.parse(row.jobPosting) as JobPosting) : null;
  return {
    id: row.id,
    title: row.title,
    tags: JSON.parse(row.tags) as string[],
    template: data.metadata.template,
    name: data.basics.name,
    headline: data.basics.headline,
    job: job ? { title: job.title, company: job.company, url: job.url } : null,
    revision: row.revision,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    trashedAt: row.trashedAt,
    pinnedAt: row.pinnedAt,
  };
}

function toResume(row: Row): Resume {
  return {
    ...toSummary(row),
    data: JSON.parse(row.data) as ResumeData,
    jobPosting: row.jobPosting ? (JSON.parse(row.jobPosting) as JobPosting) : null,
  };
}

function parseData(input: unknown): ResumeData {
  try {
    return parseResumeData(input);
  } catch (error) {
    if (error instanceof ZodError) {
      throw new AppError(
        "invalid_input",
        `The resume data is not valid: ${error.issues
          .slice(0, 8)
          .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
          .join("; ")}`,
      );
    }
    throw error;
  }
}

export interface EditOptions {
  expectedRevision?: number;
}

export function createResumesService(db: Db, audit: Audit) {
  const row = (id: string): Row => {
    const found = db.select().from(resumes).where(eq(resumes.id, id)).get();
    if (!found) throw notFound("resume", id);
    return found;
  };

  const live = (id: string): Row => {
    const found = row(id);
    if (found.trashedAt)
      throw new AppError("conflict", `The resume "${found.title}" is in the trash.`, {
        hint: "Restore it first.",
      });
    return found;
  };

  /** Write a new revision and its history entry. */
  function commit(
    current: Row,
    actor: Actor,
    next: { data: ResumeData; summary: string; restoredFrom?: number },
  ): Resume {
    const at = nowIso();
    const revision = current.revision + 1;
    db.transaction((tx) => {
      const latest = tx
        .select()
        .from(resumeVersions)
        .where(eq(resumeVersions.resumeId, current.id))
        .orderBy(desc(resumeVersions.revision))
        .limit(1)
        .get();
      const fold =
        actor.type === "user" &&
        next.summary === EDITOR_SUMMARY &&
        latest?.actorType === "user" &&
        latest.summary === EDITOR_SUMMARY &&
        Date.now() - Date.parse(latest.createdAt) < FOLD_MS;
      if (fold && latest) {
        tx.delete(resumeVersions)
          .where(
            and(
              eq(resumeVersions.resumeId, current.id),
              eq(resumeVersions.revision, latest.revision),
            ),
          )
          .run();
      }
      tx.insert(resumeVersions)
        .values({
          resumeId: current.id,
          revision,
          title: current.title,
          data: JSON.stringify(next.data),
          actorType: actor.type,
          actorLabel: actor.label,
          tokenId: actor.tokenId ?? null,
          summary: next.summary,
          restoredFrom: next.restoredFrom ?? null,
          // A folded entry keeps the time the run of edits began, so the window does not slide forever.
          createdAt: fold && latest ? latest.createdAt : at,
        })
        .run();
      tx.update(resumes)
        .set({
          data: JSON.stringify(next.data),
          revision,
          updatedAt: at,
        })
        .where(eq(resumes.id, current.id))
        .run();
    });
    return toResume(row(current.id));
  }

  function checkRevision(current: Row, expected: number | undefined) {
    if (expected !== undefined && expected !== current.revision) {
      throw new AppError(
        "conflict",
        `The resume changed since revision ${expected}: it is now at revision ${current.revision}.`,
        { hint: "Load the resume again, then make the change on top of the latest version." },
      );
    }
  }

  return {
    list(params: { q?: string; filter?: ResumeFilter; tag?: string } = {}): {
      resumes: ResumeSummary[];
      tags: string[];
    } {
      const all = db.select().from(resumes).orderBy(desc(resumes.updatedAt)).all();
      const filter = params.filter ?? "all";
      const q = params.q?.trim().toLowerCase();
      const tags = new Set<string>();
      const out: ResumeSummary[] = [];
      for (const r of all) {
        const summary = toSummary(r);
        if (!r.trashedAt) for (const tag of summary.tags) tags.add(tag);
        if (filter === "trashed" ? !r.trashedAt : Boolean(r.trashedAt)) continue;
        if (filter === "base" && summary.job) continue;
        if (filter === "tailored" && !summary.job) continue;
        if (params.tag && !summary.tags.includes(params.tag)) continue;
        if (q) {
          const hay = [
            summary.title,
            summary.name,
            summary.headline,
            summary.tags.join(" "),
            summary.job?.title ?? "",
            summary.job?.company ?? "",
          ]
            .join(" ")
            .toLowerCase();
          if (!q.split(/\s+/).every((word) => hay.includes(word))) continue;
        }
        out.push(summary);
      }
      // Newest edit first (the order they were read in); pinned resumes go ahead of the rest,
      // keeping that order among themselves. The sort is stable.
      out.sort((a, b) => Number(Boolean(b.pinnedAt)) - Number(Boolean(a.pinnedAt)));
      return { resumes: out, tags: [...tags].sort((a, b) => a.localeCompare(b)) };
    },

    get(id: string): Resume {
      return toResume(row(id));
    },

    create(actor: Actor, input: CreateResumeInput): Resume {
      const at = nowIso();
      const id = newId("res");
      let data: ResumeData;
      let jobPosting: string | null = null;
      if (input.fromResumeId) {
        const from = row(input.fromResumeId);
        data = JSON.parse(from.data) as ResumeData;
        jobPosting = from.jobPosting;
      } else {
        data = input.sample ? sampleResumeData() : defaultResumeData();
      }
      data = parseData(data);
      const tags = input.tags ?? [];
      db.transaction((tx) => {
        tx.insert(resumes)
          .values({
            id,
            title: input.title,
            tags: JSON.stringify(tags),
            data: JSON.stringify(data),
            jobPosting,
            revision: 1,
            createdAt: at,
            updatedAt: at,
          })
          .run();
        tx.insert(resumeVersions)
          .values({
            resumeId: id,
            revision: 1,
            title: input.title,
            data: JSON.stringify(data),
            actorType: actor.type,
            actorLabel: actor.label,
            tokenId: actor.tokenId ?? null,
            summary: input.fromResumeId ? "Created as a copy" : "Created",
            createdAt: at,
          })
          .run();
      });
      audit.record(actor, "resume.created", "resume", id, `Created the resume "${input.title}"`);
      return toResume(row(id));
    },

    update(actor: Actor, id: string, input: UpdateResumeInput): Resume {
      const current = row(id);
      const set: Partial<Row> = {};
      if (input.title !== undefined) set.title = input.title;
      if (input.tags !== undefined) set.tags = JSON.stringify(input.tags);
      // Pinning is not an edit, so on its own it leaves the resume's date alone.
      if (set.title !== undefined || set.tags !== undefined) set.updatedAt = nowIso();
      const pin = input.pinned !== undefined && input.pinned !== Boolean(current.pinnedAt);
      if (pin) set.pinnedAt = input.pinned ? nowIso() : null;
      if (Object.keys(set).length === 0) return toResume(current);
      db.update(resumes).set(set).where(eq(resumes.id, id)).run();
      if (set.updatedAt) {
        const what =
          input.title !== undefined && input.title !== current.title
            ? `Renamed the resume "${current.title}" to "${input.title}"`
            : `Changed the tags of "${current.title}"`;
        audit.record(actor, "resume.updated", "resume", id, what);
      }
      if (pin)
        audit.record(
          actor,
          "resume.updated",
          "resume",
          id,
          `${input.pinned ? "Pinned" : "Unpinned"} "${set.title ?? current.title}"`,
        );
      return toResume(row(id));
    },

    /** The editor's save: the whole document. */
    saveData(actor: Actor, id: string, input: SaveResumeDataInput): Resume {
      const current = live(id);
      checkRevision(current, input.expectedRevision);
      const data = parseData(input.data);
      if (JSON.stringify(data) === current.data) return toResume(current);
      const saved = commit(current, actor, { data, summary: EDITOR_SUMMARY });
      audit.record(actor, "resume.edited", "resume", id, `Edited "${current.title}"`, {
        foldMs: FOLD_MS,
      });
      return saved;
    },

    /** Named changes, applied together or not at all. */
    edit(
      actor: Actor,
      id: string,
      ops: ResumeOp[],
      options: EditOptions = {},
    ): Resume & {
      itemIds: string[];
      summary: string;
    } {
      const current = live(id);
      checkRevision(current, options.expectedRevision);
      let result: ReturnType<typeof applyOps>;
      try {
        result = applyOps(JSON.parse(current.data) as ResumeData, ops, () => newId("itm"));
      } catch (error) {
        if (error instanceof OpError)
          throw new AppError("invalid_input", error.message, { hint: error.hint });
        throw error;
      }
      const saved = commit(current, actor, {
        data: result.data,
        summary: result.summary,
      });
      audit.record(actor, "resume.edited", "resume", id, `${result.summary} in "${current.title}"`);
      return { ...saved, itemIds: result.itemIds, summary: result.summary };
    },

    trash(actor: Actor, id: string): Resume {
      const current = row(id);
      if (!current.trashedAt) {
        db.update(resumes).set({ trashedAt: nowIso() }).where(eq(resumes.id, id)).run();
        audit.record(
          actor,
          "resume.trashed",
          "resume",
          id,
          `Moved "${current.title}" to the trash`,
        );
      }
      return toResume(row(id));
    },

    restore(actor: Actor, id: string): Resume {
      const current = row(id);
      if (current.trashedAt) {
        db.update(resumes).set({ trashedAt: null }).where(eq(resumes.id, id)).run();
        audit.record(
          actor,
          "resume.restored",
          "resume",
          id,
          `Restored "${current.title}" from the trash`,
        );
      }
      return toResume(row(id));
    },

    /** Permanent. Only the user, and only from the trash. */
    remove(actor: Actor, id: string): void {
      const current = row(id);
      if (actor.type !== "user")
        throw new AppError("forbidden", "Only the user can delete a resume for good.", {
          hint: "Agents move resumes to the trash (action trash); the user empties it in the app.",
        });
      if (!current.trashedAt)
        throw new AppError("conflict", "Move the resume to the trash before deleting it for good.");
      db.delete(resumes).where(eq(resumes.id, id)).run();
      audit.record(actor, "resume.deleted", "resume", id, `Deleted "${current.title}" for good`);
    },

    /**
     * Deletes for good every resume that has been in the trash longer than `days` days. Run by
     * the app itself on a timer, never by an agent. Returns how many went.
     */
    purgeTrash(days: number, now = Date.now()): number {
      const cutoff = new Date(now - days * 86_400_000).toISOString();
      const due = db
        .select({ id: resumes.id, title: resumes.title, trashedAt: resumes.trashedAt })
        .from(resumes)
        .all()
        .filter((r) => r.trashedAt !== null && r.trashedAt < cutoff);
      for (const r of due) {
        db.delete(resumes).where(eq(resumes.id, r.id)).run();
        audit.record(
          { type: "user", label: "Maiora" },
          "resume.deleted",
          "resume",
          r.id,
          `Cleared "${r.title}" from the trash after ${days} days`,
        );
      }
      return due.length;
    },

    versions(id: string): VersionSummary[] {
      row(id);
      return db
        .select()
        .from(resumeVersions)
        .where(eq(resumeVersions.resumeId, id))
        .orderBy(desc(resumeVersions.revision))
        .all()
        .map((v) => ({
          resumeId: v.resumeId,
          revision: v.revision,
          actor: {
            type: v.actorType as Actor["type"],
            label: v.actorLabel,
            ...(v.tokenId ? { tokenId: v.tokenId } : {}),
          },
          summary: v.summary,
          createdAt: v.createdAt,
        }));
    },

    version(id: string, revision: number): Version {
      const v = db
        .select()
        .from(resumeVersions)
        .where(and(eq(resumeVersions.resumeId, id), eq(resumeVersions.revision, revision)))
        .get();
      if (!v)
        throw new AppError("not_found", `The resume ${id} has no version ${revision}.`, {
          hint: "List the versions first; quick edits by the user are folded, so numbers can skip.",
        });
      return {
        resumeId: v.resumeId,
        revision: v.revision,
        actor: { type: v.actorType as Actor["type"], label: v.actorLabel },
        summary: v.summary,
        createdAt: v.createdAt,
        title: v.title,
        data: JSON.parse(v.data) as ResumeData,
      };
    },

    restoreVersion(actor: Actor, id: string, revision: number): Resume {
      const current = live(id);
      const v = this.version(id, revision);
      if (revision === current.revision) return toResume(current);
      const data = parseData(v.data);
      const saved = commit(current, actor, {
        data,
        summary: `Restored version ${revision}`,
        restoredFrom: revision,
      });
      audit.record(
        actor,
        "resume.restored_version",
        "resume",
        id,
        `Restored version ${revision} of "${current.title}"`,
      );
      return saved;
    },

    /** One step back. Repeated undo keeps walking back; an edit in between starts over. */
    undo(actor: Actor, id: string): Resume {
      const current = live(id);
      const latest = db
        .select()
        .from(resumeVersions)
        .where(eq(resumeVersions.resumeId, id))
        .orderBy(desc(resumeVersions.revision))
        .limit(1)
        .get();
      // Only a run of undos keeps walking back; undo after anything else (an edit, a restored
      // version) returns to the version just before it.
      const base =
        latest?.restoredFrom && latest.summary.startsWith("Undid")
          ? latest.restoredFrom
          : current.revision;
      const target = db
        .select()
        .from(resumeVersions)
        .where(and(eq(resumeVersions.resumeId, id), lt(resumeVersions.revision, base)))
        .orderBy(desc(resumeVersions.revision))
        .limit(1)
        .get();
      if (!target)
        throw new AppError("conflict", "There is nothing to undo: this is the first version.");
      const data = parseData(JSON.parse(target.data));
      const saved = commit(current, actor, {
        data,
        summary: `Undid a change (back to version ${target.revision})`,
        restoredFrom: target.revision,
      });
      audit.record(actor, "resume.undone", "resume", id, `Undid a change in "${current.title}"`);
      return saved;
    },

    setJobPosting(actor: Actor, id: string, posting: JobPosting): Resume {
      const current = live(id);
      db.update(resumes)
        .set({ jobPosting: JSON.stringify(posting), updatedAt: nowIso() })
        .where(eq(resumes.id, id))
        .run();
      audit.record(
        actor,
        "resume.posting_set",
        "resume",
        id,
        `Saved the job posting ${posting.title ? `"${posting.title}" ` : ""}on "${current.title}"`,
      );
      return toResume(row(id));
    },

    clearJobPosting(actor: Actor, id: string): Resume {
      const current = live(id);
      if (current.jobPosting) {
        db.update(resumes)
          .set({ jobPosting: null, updatedAt: nowIso() })
          .where(eq(resumes.id, id))
          .run();
        audit.record(
          actor,
          "resume.posting_cleared",
          "resume",
          id,
          `Removed the job posting from "${current.title}"`,
        );
      }
      return toResume(row(id));
    },
  };
}

export type ResumesService = ReturnType<typeof createResumesService>;
