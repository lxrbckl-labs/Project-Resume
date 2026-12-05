import type { Actor, ShareLink, ShareView, ShareViewStats } from "@maiora/schema";
import { and, asc, desc, eq, gt } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { resumes, shareLinks, shareViews } from "../db/schema.js";
import { notFound } from "../errors.js";
import { newId, nowIso, randomText, sha256 } from "../ids.js";
import type { Audit } from "./audit.js";

type Row = typeof shareLinks.$inferSelect;

const DAY = 86_400_000;
/** The same visitor reloading within this window is one view. */
const REPEAT_MS = 30 * 60_000;

/**
 * Programs that fetch a link to draw a preview card or index it, not people reading the resume.
 * Messaging apps identify themselves this way (iMessage sends facebookexternalhit and Twitterbot).
 */
const BOT =
  /bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|facebookcatalog|meta-external|whatsapp|telegram|slack|discord|skype|linkedin|pinterest|embedly|quora|vkshare|redditbot|applebot|google|bing|yandex|baidu|duckduck|ia_archiver|curl|wget|python-|okhttp|go-http|java\/|axios|node-fetch|undici|headless|lighthouse|pingdom|uptime|monitor|scrapy|httpclient|postman|insomnia/i;

export function isPreviewBot(userAgent: string | undefined): boolean {
  return !userAgent || userAgent.length < 20 || BOT.test(userAgent);
}

/** "Chrome on macOS" from a User-Agent. */
export function describeDevice(userAgent: string): string {
  const browser = /edg\//i.test(userAgent)
    ? "Edge"
    : /opr\/|opera/i.test(userAgent)
      ? "Opera"
      : /firefox|fxios/i.test(userAgent)
        ? "Firefox"
        : /chrome|crios/i.test(userAgent)
          ? "Chrome"
          : /safari/i.test(userAgent)
            ? "Safari"
            : "A browser";
  const system = /iphone/i.test(userAgent)
    ? "iPhone"
    : /ipad/i.test(userAgent)
      ? "iPad"
      : /android/i.test(userAgent)
        ? "Android"
        : /mac os x|macintosh/i.test(userAgent)
          ? "macOS"
          : /windows/i.test(userAgent)
            ? "Windows"
            : /linux|cros/i.test(userAgent)
              ? "Linux"
              : "an unknown system";
  return `${browser} on ${system}`;
}

/** Named public links to a resume, each with its own address, its own off switch and a view log. */
export function createSharesService(db: Db, audit: Audit) {
  const toLink = (row: Row, origin: string): ShareLink => {
    const views = db
      .select({ viewedAt: shareViews.viewedAt })
      .from(shareViews)
      .where(eq(shareViews.linkId, row.id))
      .orderBy(desc(shareViews.viewedAt))
      .all();
    const since = new Date(Date.now() - 30 * DAY).toISOString();
    return {
      id: row.id,
      resumeId: row.resumeId,
      name: row.name,
      token: row.token,
      url: `${origin}/r/${row.token}`,
      createdAt: row.createdAt,
      revokedAt: row.revokedAt,
      views30d: views.filter((v) => v.viewedAt >= since).length,
      viewsTotal: views.length,
      lastViewedAt: views[0]?.viewedAt ?? null,
    };
  };
  const row = (id: string): Row => {
    const found = db.select().from(shareLinks).where(eq(shareLinks.id, id)).get();
    if (!found) throw notFound("share link", id);
    return found;
  };
  const resumeTitle = (id: string): string => {
    const found = db.select({ title: resumes.title }).from(resumes).where(eq(resumes.id, id)).get();
    if (!found) throw notFound("resume", id);
    return found.title;
  };
  return {
    list(resumeId: string, origin: string): ShareLink[] {
      resumeTitle(resumeId);
      return db
        .select()
        .from(shareLinks)
        .where(eq(shareLinks.resumeId, resumeId))
        .orderBy(desc(shareLinks.createdAt))
        .all()
        .map((r) => toLink(r, origin));
    },
    create(actor: Actor, resumeId: string, name: string, origin: string): ShareLink {
      const title = resumeTitle(resumeId);
      const id = newId("shr");
      db.insert(shareLinks)
        .values({ id, resumeId, name, token: randomText(20), createdAt: nowIso() })
        .run();
      audit.record(
        actor,
        "share.created",
        "share",
        id,
        `Made the share link "${name}" for "${title}"`,
      );
      return toLink(row(id), origin);
    },
    revoke(actor: Actor, id: string, origin: string): ShareLink {
      const current = row(id);
      if (!current.revokedAt) {
        db.update(shareLinks).set({ revokedAt: nowIso() }).where(eq(shareLinks.id, id)).run();
        audit.record(
          actor,
          "share.revoked",
          "share",
          id,
          `Revoked the share link "${current.name}"`,
        );
      }
      return toLink(row(id), origin);
    },
    views(id: string): ShareView[] {
      row(id);
      return db
        .select()
        .from(shareViews)
        .where(eq(shareViews.linkId, id))
        .orderBy(desc(shareViews.viewedAt))
        .limit(200)
        .all()
        .map((v) => ({
          id: String(v.id),
          viewedAt: v.viewedAt,
          device: v.device,
          referrer: v.referrer,
        }));
    },
    /** Views of all links over the last `days` days, with the links they belong to. */
    stats(days: number): ShareViewStats {
      const since = new Date(Date.now() - days * DAY).toISOString();
      const links = db
        .select({
          id: shareLinks.id,
          name: shareLinks.name,
          resumeId: shareLinks.resumeId,
          resumeTitle: resumes.title,
          revokedAt: shareLinks.revokedAt,
        })
        .from(shareLinks)
        .innerJoin(resumes, eq(resumes.id, shareLinks.resumeId))
        .orderBy(asc(shareLinks.createdAt))
        .all();
      const known = new Set(links.map((link) => link.id));
      const views = db
        .select({ linkId: shareViews.linkId, viewedAt: shareViews.viewedAt })
        .from(shareViews)
        .where(gt(shareViews.viewedAt, since))
        .orderBy(asc(shareViews.viewedAt))
        .all()
        .filter((view) => known.has(view.linkId));
      return { days, links, views };
    },
    /** The live link for a public token, or undefined when unknown or revoked. */
    resolve(token: string): Row | undefined {
      const found = db.select().from(shareLinks).where(eq(shareLinks.token, token)).get();
      return found && !found.revokedAt ? found : undefined;
    },
    /** Log one view by a person. Preview bots and quick repeats by the same visitor are left out. */
    recordView(
      linkId: string,
      visitor: { userAgent?: string; ip: string; referrer?: string },
    ): boolean {
      if (isPreviewBot(visitor.userAgent)) return false;
      const userAgent = visitor.userAgent ?? "";
      const visitorHash = sha256(`${linkId}|${visitor.ip}|${userAgent}`).slice(0, 32);
      const recent = db
        .select({ id: shareViews.id })
        .from(shareViews)
        .where(
          and(
            eq(shareViews.linkId, linkId),
            eq(shareViews.visitorHash, visitorHash),
            gt(shareViews.viewedAt, new Date(Date.now() - REPEAT_MS).toISOString()),
          ),
        )
        .get();
      if (recent) return false;
      let referrer = "";
      try {
        if (visitor.referrer) referrer = new URL(visitor.referrer).hostname;
      } catch {
        referrer = "";
      }
      db.insert(shareViews)
        .values({
          linkId,
          viewedAt: nowIso(),
          device: describeDevice(userAgent),
          referrer,
          visitorHash,
        })
        .run();
      return true;
    },
  };
}

export type SharesService = ReturnType<typeof createSharesService>;
