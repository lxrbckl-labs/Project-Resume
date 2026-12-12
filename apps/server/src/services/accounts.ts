import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { type Actor, type AgentToken, PASSWORD_MIN_LENGTH } from "@resume/schema";
import { desc, eq, lt, ne } from "drizzle-orm";
import { type Config, DEV_PASSWORD } from "../config.js";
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

/** The `meta` row holding a password set in Settings. While it exists it replaces RESUME_PASSWORD. */
export const PASSWORD_KEY = "password_hash";

const hashPassword = (password: string): string => {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${scryptSync(password, salt, 64).toString("hex")}`;
};

const matchesHash = (password: string, stored: string): boolean => {
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, Buffer.from(salt, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

/**
 * The one account's sign-in, browser sessions, and agent tokens. The password is RESUME_PASSWORD until
 * the user changes it in Settings; from then on its scrypt hash in `meta` is used instead, and
 * deploy/tools/reset-password.mjs removes that hash to fall back to the environment's.
 */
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

  const storedHash = () => db.select().from(meta).where(eq(meta.key, PASSWORD_KEY)).get()?.value;
  const passwordMatches = (password: string): boolean => {
    const stored = storedHash();
    return stored ? matchesHash(password, stored) : same(password, config.PASSWORD);
  };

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
      const nameOk = same(username, config.USERNAME);
      const ok = passwordMatches(password) && nameOk;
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

    /**
     * Change the password from Settings. Needs the current one, keeps only a hash of the new one, and
     * signs out every other browser (agent tokens keep working).
     */
    changePassword(sessionId: string, current: string, next: string): void {
      if (!passwordMatches(current))
        throw new AppError("forbidden", "The current password is wrong.");
      if (next.length < PASSWORD_MIN_LENGTH)
        throw new AppError(
          "invalid_input",
          `The new password needs at least ${PASSWORD_MIN_LENGTH} characters.`,
        );
      if (next === DEV_PASSWORD)
        throw new AppError("invalid_input", "That is the development password; choose another.");
      if (next === current)
        throw new AppError("invalid_input", "The new password is the same as the current one.");
      const value = hashPassword(next);
      db.insert(meta)
        .values({ key: PASSWORD_KEY, value })
        .onConflictDoUpdate({ target: meta.key, set: { value } })
        .run();
      db.delete(sessions)
        .where(ne(sessions.idHash, sha256(sessionId)))
        .run();
      audit.record(
        { type: "user", label: "You" },
        "password.changed",
        "session",
        null,
        "Changed the password and signed out other browsers",
      );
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
