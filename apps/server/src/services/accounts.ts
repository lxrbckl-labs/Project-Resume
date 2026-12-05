import { createHmac, timingSafeEqual } from "node:crypto";
import type { Actor, AgentToken } from "@resume/schema";
import { desc, eq, lt } from "drizzle-orm";
import type { Config } from "../config.js";
import type { Db } from "../db/client.js";
import { agentTokens, meta, sessions } from "../db/schema.js";
import { AppError, notFound } from "../errors.js";
import { newId, nowIso, randomText, sha256 } from "../ids.js";
import type { Audit } from "./audit.js";

type TokenRow = typeof agentTokens.$inferSelect;

const toToken = (row: TokenRow): AgentToken => ({
  id: row.id,
  name: row.name,
  prefix: row.prefix,
  scope: row.scope === "read" ? "read" : "write",
  createdAt: row.createdAt,
  lastUsedAt: row.lastUsedAt,
  revokedAt: row.revokedAt,
});

const same = (a: string, b: string): boolean =>
  timingSafeEqual(Buffer.from(sha256(a), "hex"), Buffer.from(sha256(b), "hex"));

/** The one account's sign-in (from the environment), browser sessions, and agent tokens. */
export function createAccountsService(db: Db, config: Config, audit: Audit) {
  // Failed sign-ins, to slow down guessing: after 8 in ten minutes, wait.
  const failures: number[] = [];
  const WINDOW = 10 * 60_000;

  let secret = db.select().from(meta).where(eq(meta.key, "signing_secret")).get()?.value;
  if (!secret) {
    secret = randomText(48);
    db.insert(meta).values({ key: "signing_secret", value: secret }).run();
  }
  const signingSecret = secret;

  return {
    login(username: string, password: string): { sessionId: string; expiresAt: Date } {
      const now = Date.now();
      while (failures.length > 0 && now - (failures[0] ?? 0) > WINDOW) failures.shift();
      if (failures.length >= 8) {
        const wait = Math.ceil((WINDOW - (now - (failures[0] ?? now))) / 1000);
        throw new AppError("rate_limited", "Too many wrong sign-ins. Wait a few minutes.", {
          hint: `Try again in ${wait} seconds.`,
        });
      }
      const ok = same(username, config.USERNAME) && same(password, config.PASSWORD);
      if (!ok) {
        failures.push(now);
        throw new AppError("unauthenticated", "The username or password is wrong.");
      }
      const sessionId = randomText(48);
      const expiresAt = new Date(now + config.SESSION_DAYS * 86_400_000);
      db.delete(sessions).where(lt(sessions.expiresAt, nowIso())).run();
      db.insert(sessions)
        .values({
          idHash: sha256(sessionId),
          createdAt: nowIso(),
          expiresAt: expiresAt.toISOString(),
        })
        .run();
      audit.record({ type: "user", label: "You" }, "session.started", "session", null, "Signed in");
      return { sessionId, expiresAt };
    },

    logout(sessionId: string): void {
      db.delete(sessions)
        .where(eq(sessions.idHash, sha256(sessionId)))
        .run();
    },

    sessionValid(sessionId: string | undefined): boolean {
      if (!sessionId) return false;
      const row = db
        .select()
        .from(sessions)
        .where(eq(sessions.idHash, sha256(sessionId)))
        .get();
      return Boolean(row && row.expiresAt > nowIso());
    },

    tokens(): AgentToken[] {
      return db.select().from(agentTokens).orderBy(desc(agentTokens.createdAt)).all().map(toToken);
    },

    createToken(
      actor: Actor,
      name: string,
      scope: "read" | "write",
    ): { token: AgentToken; secret: string } {
      const id = newId("tok");
      const tokenSecret = `mai_${randomText(40)}`;
      db.insert(agentTokens)
        .values({
          id,
          name,
          tokenHash: sha256(tokenSecret),
          prefix: tokenSecret.slice(0, 10),
          scope,
          createdAt: nowIso(),
        })
        .run();
      audit.record(
        actor,
        "token.created",
        "token",
        id,
        `Made the agent token "${name}" (${scope === "read" ? "read only" : "read and write"})`,
      );
      const row = db.select().from(agentTokens).where(eq(agentTokens.id, id)).get();
      if (!row) throw notFound("token", id);
      return { token: toToken(row), secret: tokenSecret };
    },

    revokeToken(actor: Actor, id: string): AgentToken {
      const row = db.select().from(agentTokens).where(eq(agentTokens.id, id)).get();
      if (!row) throw notFound("token", id);
      if (!row.revokedAt) {
        db.update(agentTokens).set({ revokedAt: nowIso() }).where(eq(agentTokens.id, id)).run();
        audit.record(actor, "token.revoked", "token", id, `Revoked the agent token "${row.name}"`);
      }
      return toToken({ ...row, revokedAt: row.revokedAt ?? nowIso() });
    },

    /** The live token for a bearer secret, marking it used. */
    authenticateToken(tokenSecret: string): AgentToken | undefined {
      const row = db
        .select()
        .from(agentTokens)
        .where(eq(agentTokens.tokenHash, sha256(tokenSecret)))
        .get();
      if (!row || row.revokedAt) return undefined;
      const at = nowIso();
      // Once a minute is enough for "last used".
      if (!row.lastUsedAt || Date.parse(at) - Date.parse(row.lastUsedAt) > 60_000)
        db.update(agentTokens).set({ lastUsedAt: at }).where(eq(agentTokens.id, row.id)).run();
      return toToken(row);
    },

    /** A signature for a time-limited link (the PDF link an agent is handed). */
    sign(value: string): string {
      return createHmac("sha256", signingSecret).update(value).digest("hex").slice(0, 40);
    },
    verify(value: string, signature: string): boolean {
      return same(this.sign(value), signature);
    },
  };
}

export type AccountsService = ReturnType<typeof createAccountsService>;
