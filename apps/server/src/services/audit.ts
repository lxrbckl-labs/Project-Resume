import type { Actor, AuditEntry } from "@maiora/schema";
import { and, desc, eq, lt } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { auditLog } from "../db/schema.js";
import { nowIso } from "../ids.js";

/** One trail for everything that changes: the user's actions and every agent's, in plain words. */
export function createAudit(db: Db) {
  return {
    record(
      actor: Actor,
      action: string,
      targetType: AuditEntry["targetType"],
      targetId: string | null,
      summary: string,
      options: { foldMs?: number } = {},
    ): void {
      const at = nowIso();
      if (options.foldMs) {
        // A run of the same action on the same thing (autosaves) is one line, kept current.
        const last = db.select().from(auditLog).orderBy(desc(auditLog.id)).limit(1).get();
        if (
          last &&
          last.action === action &&
          last.targetId === targetId &&
          last.actorType === actor.type &&
          last.actorLabel === actor.label &&
          Date.now() - Date.parse(last.at) < options.foldMs
        ) {
          db.update(auditLog).set({ at, summary }).where(eq(auditLog.id, last.id)).run();
          return;
        }
      }
      db.insert(auditLog)
        .values({
          at,
          actorType: actor.type,
          actorLabel: actor.label,
          tokenId: actor.tokenId ?? null,
          action,
          targetType,
          targetId,
          summary,
        })
        .run();
    },

    list(params: { actor?: "all" | "agent" | "user"; limit?: number; before?: string } = {}): {
      entries: AuditEntry[];
      next: string | null;
    } {
      const limit = Math.min(Math.max(params.limit ?? 50, 1), 200);
      const conditions = [];
      if (params.actor === "agent" || params.actor === "user")
        conditions.push(eq(auditLog.actorType, params.actor));
      const before = Number(params.before);
      if (params.before && Number.isFinite(before)) conditions.push(lt(auditLog.id, before));
      const rows = db
        .select()
        .from(auditLog)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(auditLog.id))
        .limit(limit + 1)
        .all();
      const page = rows.slice(0, limit);
      return {
        entries: page.map((r) => ({
          id: String(r.id),
          at: r.at,
          actor: {
            type: r.actorType as Actor["type"],
            label: r.actorLabel,
            ...(r.tokenId ? { tokenId: r.tokenId } : {}),
          },
          action: r.action,
          targetType: r.targetType as AuditEntry["targetType"],
          targetId: r.targetId,
          summary: r.summary,
        })),
        next: rows.length > limit ? String(page[page.length - 1]?.id) : null,
      };
    },
  };
}

export type Audit = ReturnType<typeof createAudit>;
