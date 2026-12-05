import {
  type Actor,
  type Instruction,
  type InstructionInput,
  type InstructionPatch,
  instructionInput,
} from "@resume/schema";
import { asc, eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { instructions, resumes } from "../db/schema.js";
import { AppError, notFound } from "../errors.js";
import { newId, nowIso } from "../ids.js";
import type { Audit } from "./audit.js";

type Row = typeof instructions.$inferSelect;

const toInstruction = (row: Row): Instruction => ({
  ...row,
  scope: row.scope === "resume" ? "resume" : "all",
});

/** Build instructions: the user's standing rules for agents, for every resume or for one. */
export function createInstructionsService(db: Db, audit: Audit) {
  const row = (id: string): Row => {
    const found = db.select().from(instructions).where(eq(instructions.id, id)).get();
    if (!found) throw notFound("instruction", id);
    return found;
  };
  const checkResume = (id: string | null) => {
    if (id && !db.select({ id: resumes.id }).from(resumes).where(eq(resumes.id, id)).get())
      throw notFound("resume", id);
  };
  return {
    /** Without `resumeId`: all. With it: those for every resume, then that resume's own. */
    list(resumeId?: string): Instruction[] {
      return db
        .select()
        .from(instructions)
        .orderBy(asc(instructions.createdAt))
        .all()
        .filter((r) => !resumeId || r.scope === "all" || r.resumeId === resumeId)
        .sort((a, b) => Number(a.scope === "resume") - Number(b.scope === "resume"))
        .map(toInstruction);
    },
    /** The enabled ones an agent must follow for a resume. */
    applicable(resumeId?: string): Instruction[] {
      return this.list(resumeId).filter(
        (i) => i.enabled && (i.scope === "all" || (resumeId && i.resumeId === resumeId)),
      );
    },
    create(actor: Actor, input: InstructionInput): Instruction {
      const value = instructionInput.parse(input);
      const resumeId = value.scope === "resume" ? value.resumeId : null;
      checkResume(resumeId);
      const at = nowIso();
      const id = newId("ins");
      db.insert(instructions)
        .values({
          id,
          title: value.title,
          body: value.body,
          scope: value.scope,
          resumeId,
          enabled: value.enabled,
          createdAt: at,
          updatedAt: at,
        })
        .run();
      audit.record(
        actor,
        "instruction.created",
        "instruction",
        id,
        `Added the build instruction "${value.title}"`,
      );
      return toInstruction(row(id));
    },
    update(actor: Actor, id: string, patch: InstructionPatch): Instruction {
      const current = row(id);
      const scope = patch.scope ?? current.scope;
      const resumeId =
        scope === "all" ? null : patch.resumeId !== undefined ? patch.resumeId : current.resumeId;
      if (scope === "resume" && !resumeId)
        throw new AppError("invalid_input", 'An instruction with scope "resume" needs a resumeId.');
      checkResume(resumeId);
      db.update(instructions)
        .set({
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.body !== undefined ? { body: patch.body } : {}),
          ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
          scope,
          resumeId,
          updatedAt: nowIso(),
        })
        .where(eq(instructions.id, id))
        .run();
      audit.record(
        actor,
        "instruction.updated",
        "instruction",
        id,
        `Changed the build instruction "${patch.title ?? current.title}"`,
      );
      return toInstruction(row(id));
    },
    remove(actor: Actor, id: string): void {
      const current = row(id);
      db.delete(instructions).where(eq(instructions.id, id)).run();
      audit.record(
        actor,
        "instruction.deleted",
        "instruction",
        id,
        `Deleted the build instruction "${current.title}"`,
      );
    },
  };
}

export type InstructionsService = ReturnType<typeof createInstructionsService>;
