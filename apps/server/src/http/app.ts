import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, normalize } from "node:path";
import {
  type Actor,
  agentTokenInput,
  appSettingsInput,
  changePasswordInput,
  createResumeInput,
  FONT_SLUGS,
  instructionInput,
  instructionPatch,
  jobPostingInput,
  kbEntryInput,
  kbEntryPatch,
  kbFolderInput,
  kbFolderPatch,
  loginInput,
  type Me,
  RESUME_FILTERS,
  type ResumeFilter,
  renderResumeHtml,
  saveResumeDataInput,
  shareLinkInput,
  updateResumeInput,
} from "@resume/schema";
import { type Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { z } from "zod";
import { ZodError } from "zod";
import { AppError } from "../errors.js";
import { randomText } from "../ids.js";
import { agentGuide } from "../mcp/guide.js";
import { mcpRoutes } from "../mcp/index.js";
import type { Services } from "../services/index.js";
import { resolveJobPosting } from "../services/job-posting.js";

const require = createRequire(import.meta.url);

const COOKIE = "resume_session";
const USER: Actor = { type: "user", label: "You" };

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json",
};

const PICTURE_TYPES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
};

/** What the public share page may load: its own inline styles, Google Fonts, pictures. No scripts. */
const SHARE_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self' data: https:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new AppError(
    "invalid_input",
    result.error.issues
      .slice(0, 8)
      .map((i) => `${i.path.join(".") || "(body)"}: ${i.message}`)
      .join("; "),
  );
}

async function body(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new AppError("invalid_input", "The request body must be JSON.");
  }
}

const fileNameFor = (name: string, fallback: string): string =>
  `${(name || fallback).replace(/[^\p{L}\p{N} _.-]+/gu, "").trim() || "Resume"}.pdf`;

const notFoundPage = (): string =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Link not available</title><style>body{font:16px/1.5 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f5f5f5;color:#171717}main{max-width:26rem;padding:2rem;text-align:center}h1{font-size:1.25rem;margin:0 0 .5rem}p{margin:0;color:#525252}</style></head><body><main><h1>This link is not available</h1><p>It may have been turned off by its owner, or the address is mistyped.</p></main></body></html>`;

export function createApp(services: Services): Hono {
  const { config, resumes, kb, instructions, shares, accounts, audit, pdf, settings } = services;
  const app = new Hono();
  const uploadsDir = join(config.DATA_DIR, "uploads");
  mkdirSync(uploadsDir, { recursive: true });

  const origin = (c: Context): string => {
    if (config.APP_ORIGIN) return config.APP_ORIGIN;
    const url = new URL(c.req.url);
    const host = c.req.header("x-forwarded-host") ?? c.req.header("host") ?? url.host;
    const proto = c.req.header("x-forwarded-proto") ?? url.protocol.replace(":", "");
    return `${proto}://${host}`;
  };

  const clientIp = (c: Context): string =>
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
    (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming?.socket
      ?.remoteAddress ??
    "";

  app.onError((error, c) => {
    if (error instanceof AppError)
      return c.json({ error: error.toApiError() }, error.status as 400);
    if (error instanceof ZodError)
      return c.json(
        {
          error: {
            code: "invalid_input",
            message: error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
          },
        },
        400,
      );
    console.error(error);
    return c.json(
      { error: { code: "internal", message: "Something went wrong on the server." } },
      500,
    );
  });

  app.use("*", async (c, next) => {
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Referrer-Policy", "same-origin");
  });

  app.get("/healthz", (c) => c.json({ ok: true, version: config.VERSION }));
  app.get("/agents.txt", (c) => c.text(agentGuide(origin(c))));
  app.get("/robots.txt", (c) => c.text("User-agent: *\nDisallow: /\n"));

  // ---------- MCP (bearer tokens only) ----------
  app.route("/", mcpRoutes(services, origin));

  // ---------- Public share pages ----------
  app.get("/r/:token", (c) => {
    c.header("X-Robots-Tag", "noindex, nofollow");
    c.header("Content-Security-Policy", SHARE_CSP);
    c.header("Cache-Control", "no-store");
    const link = shares.resolve(c.req.param("token"));
    const resume = link ? resumes.get(link.resumeId) : undefined;
    if (!link || !resume || resume.trashedAt) return c.html(notFoundPage(), 404);
    // The owner looking at their own link, a prefetch, and preview bots are not views.
    const prefetch = /prefetch|preview/i.test(
      `${c.req.header("purpose") ?? ""} ${c.req.header("sec-purpose") ?? ""} ${c.req.header("x-purpose") ?? ""}`,
    );
    if (!prefetch && !accounts.sessionValid(getCookie(c, COOKIE)))
      shares.recordView(link.id, {
        userAgent: c.req.header("user-agent"),
        ip: clientIp(c),
        referrer: c.req.header("referer"),
      });
    const title = resume.data.basics.name || "Resume";
    const bar = `<style>.resume-bar{position:fixed;right:16px;bottom:16px;font:500 13px/1 system-ui,sans-serif}.resume-bar a{display:inline-block;padding:10px 14px;border-radius:999px;background:#171717;color:#fff;text-decoration:none;box-shadow:0 4px 16px rgba(0,0,0,.2)}@media print{.resume-bar{display:none}}</style><div class="resume-bar"><a href="/r/${link.token}/pdf">Download PDF</a></div>`;
    const html = renderResumeHtml(resume.data, { mode: "screen", title })
      .replace(/<head([^>]*)>/i, '<head$1><meta name="robots" content="noindex, nofollow">')
      .replace(/<\/body>/i, `${bar}</body>`);
    return c.html(html);
  });

  app.get("/r/:token/pdf", async (c) => {
    c.header("X-Robots-Tag", "noindex, nofollow");
    const link = shares.resolve(c.req.param("token"));
    const resume = link ? resumes.get(link.resumeId) : undefined;
    if (!link || !resume || resume.trashedAt) return c.html(notFoundPage(), 404);
    const bytes = await pdf.render(resume.data, resume.data.basics.name || "Resume");
    return pdfResponse(c, bytes, fileNameFor(resume.data.basics.name, "Resume"));
  });

  const pdfResponse = (c: Context, bytes: Uint8Array, name: string) => {
    c.header("Content-Type", "application/pdf");
    c.header(
      "Content-Disposition",
      `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    );
    c.header("Cache-Control", "no-store");
    return c.body(bytes as Uint8Array<ArrayBuffer>);
  };

  app.get("/uploads/:file", (c) => {
    const name = c.req.param("file");
    if (!/^[a-z0-9]+\.(png|jpg|webp)$/.test(name)) return c.notFound();
    const path = join(uploadsDir, name);
    if (!existsSync(path)) return c.notFound();
    c.header("Content-Type", MIME[extname(name)] ?? "application/octet-stream");
    c.header("Cache-Control", "public, max-age=31536000, immutable");
    return c.body(readFileSync(path));
  });

  // Resume fonts: static files from the @fontsource packages (see fontFaceCss in @resume/schema).
  app.get("/fonts/:family/:file", (c) => {
    const family = c.req.param("family");
    const file = c.req.param("file");
    if (!FONT_SLUGS.includes(family)) return c.notFound();
    if (!/^[a-z0-9-]+-(?:400|500|600|700)-(?:normal|italic)\.woff2$/.test(file))
      return c.notFound();
    if (!file.startsWith(`${family}-`)) return c.notFound();
    let path: string;
    try {
      path = require.resolve(`@fontsource/${family}/files/${file}`);
    } catch {
      return c.notFound();
    }
    c.header("Content-Type", "font/woff2");
    // Previews run in sandboxed frames and the PDF page has no origin: both fetch fonts cross-origin.
    c.header("Access-Control-Allow-Origin", "*");
    c.header("Cache-Control", "public, max-age=31536000, immutable");
    return c.body(readFileSync(path));
  });

  // ---------- The API (browser session) ----------
  const api = new Hono();

  api.use("*", async (c, next) => {
    // A changing request must carry this header, which another site's page cannot add.
    if (
      !["GET", "HEAD", "OPTIONS"].includes(c.req.method) &&
      c.req.header("x-requested-with") !== "resume"
    )
      throw new AppError("forbidden", "This request did not come from the app.", {
        hint: 'Send the header "X-Requested-With: resume".',
      });
    await next();
  });

  api.post("/auth/login", async (c) => {
    const input = parse(loginInput, await body(c));
    const { sessionId, expiresAt } = accounts.login(input.username, input.password);
    setCookie(c, COOKIE, sessionId, {
      httpOnly: true,
      sameSite: "Lax",
      secure: config.NODE_ENV === "production",
      path: "/",
      expires: expiresAt,
    });
    return c.json({ username: config.USERNAME, version: config.VERSION } satisfies Me);
  });

  // A signed, time-limited PDF link handed to an agent works without a session.
  api.get("/resumes/:id/pdf", async (c, next) => {
    const { expires, sig } = c.req.query();
    if (!expires || !sig) return next();
    const id = c.req.param("id");
    if (Number(expires) < Date.now() || !accounts.verify(`pdf:${id}:${expires}`, sig))
      throw new AppError("forbidden", "This download link has expired.", {
        hint: "Ask for a new one with the export_pdf tool.",
      });
    const resume = resumes.get(id);
    return pdfResponse(
      c,
      await pdf.render(resume.data, resume.data.basics.name || resume.title),
      fileNameFor(resume.data.basics.name || resume.title, "Resume"),
    );
  });

  api.use("*", async (c, next) => {
    if (!accounts.sessionValid(getCookie(c, COOKIE)))
      throw new AppError("unauthenticated", "Sign in to continue.");
    await next();
  });

  api.post("/auth/logout", (c) => {
    const session = getCookie(c, COOKIE);
    if (session) accounts.logout(session);
    deleteCookie(c, COOKIE, { path: "/" });
    return c.json({ ok: true });
  });

  api.post("/auth/password", async (c) => {
    const input = parse(changePasswordInput, await body(c));
    accounts.changePassword(getCookie(c, COOKIE) ?? "", input.current, input.next);
    return c.json({ ok: true });
  });

  api.get("/me", (c) =>
    c.json({ username: config.USERNAME, version: config.VERSION } satisfies Me),
  );

  // Resumes
  api.get("/resumes", (c) => {
    const { q, filter, tag } = c.req.query();
    return c.json(
      resumes.list({
        q,
        tag,
        filter: (RESUME_FILTERS as readonly string[]).includes(filter ?? "")
          ? (filter as ResumeFilter)
          : "all",
      }),
    );
  });
  api.post("/resumes", async (c) =>
    c.json(resumes.create(USER, parse(createResumeInput, await body(c)))),
  );
  api.get("/resumes/:id", (c) => c.json(resumes.get(c.req.param("id"))));
  api.patch("/resumes/:id", async (c) =>
    c.json(resumes.update(USER, c.req.param("id"), parse(updateResumeInput, await body(c)))),
  );
  api.put("/resumes/:id/data", async (c) =>
    c.json(resumes.saveData(USER, c.req.param("id"), parse(saveResumeDataInput, await body(c)))),
  );
  api.post("/resumes/:id/trash", (c) => c.json(resumes.trash(USER, c.req.param("id"))));
  api.post("/resumes/:id/restore", (c) => c.json(resumes.restore(USER, c.req.param("id"))));
  api.delete("/resumes/:id", (c) => {
    resumes.remove(USER, c.req.param("id"));
    return c.json({ ok: true });
  });
  api.get("/resumes/:id/versions", (c) =>
    c.json({ versions: resumes.versions(c.req.param("id")) }),
  );
  api.get("/resumes/:id/versions/:revision", (c) =>
    c.json(resumes.version(c.req.param("id"), Number(c.req.param("revision")))),
  );
  api.post("/resumes/:id/versions/:revision/restore", (c) =>
    c.json(resumes.restoreVersion(USER, c.req.param("id"), Number(c.req.param("revision")))),
  );
  api.post("/resumes/:id/undo", (c) => c.json(resumes.undo(USER, c.req.param("id"))));
  api.put("/resumes/:id/job-posting", async (c) => {
    const id = c.req.param("id");
    resumes.get(id);
    const posting = await resolveJobPosting(parse(jobPostingInput, await body(c)));
    return c.json(resumes.setJobPosting(USER, id, posting));
  });
  api.delete("/resumes/:id/job-posting", (c) =>
    c.json(resumes.clearJobPosting(USER, c.req.param("id"))),
  );
  api.get("/resumes/:id/pdf", async (c) => {
    const resume = resumes.get(c.req.param("id"));
    return pdfResponse(
      c,
      await pdf.render(resume.data, resume.data.basics.name || resume.title),
      fileNameFor(resume.data.basics.name || resume.title, "Resume"),
    );
  });

  // Settings
  api.get("/settings", (c) => c.json(settings.get()));
  api.put("/settings", async (c) => {
    const saved = settings.update(parse(appSettingsInput, await body(c)));
    // A shorter limit applies at once, not at the next hourly pass.
    services.purgeTrash();
    return c.json(saved);
  });

  // Sharing
  api.get("/resumes/:id/shares", (c) =>
    c.json({ shares: shares.list(c.req.param("id"), origin(c)) }),
  );
  api.post("/resumes/:id/shares", async (c) =>
    c.json(
      shares.create(USER, c.req.param("id"), parse(shareLinkInput, await body(c)).name, origin(c)),
    ),
  );
  api.post("/shares/:id/revoke", (c) => c.json(shares.revoke(USER, c.req.param("id"), origin(c))));
  api.get("/share-views", (c) => {
    const days = Number(c.req.query("days"));
    return c.json(shares.stats(Number.isFinite(days) ? Math.min(Math.max(days, 1), 365) : 30));
  });
  api.get("/shares/:id/views", (c) => c.json({ views: shares.views(c.req.param("id")) }));

  // Knowledge base
  api.get("/kb", (c) => c.json(kb.tree()));
  api.get("/kb/entries", (c) => c.json({ entries: kb.search(c.req.query("q") ?? "") }));
  api.post("/kb/entries", async (c) => c.json(kb.create(USER, parse(kbEntryInput, await body(c)))));
  api.get("/kb/entries/:id", (c) => c.json(kb.get(c.req.param("id"))));
  api.patch("/kb/entries/:id", async (c) =>
    c.json(kb.update(USER, c.req.param("id"), parse(kbEntryPatch, await body(c)))),
  );
  api.delete("/kb/entries/:id", (c) => {
    kb.remove(USER, c.req.param("id"));
    return c.json({ ok: true });
  });
  api.post("/kb/folders", async (c) => {
    const input = parse(kbFolderInput, await body(c));
    return c.json(kb.createFolder(USER, input.name, input.parentId));
  });
  api.patch("/kb/folders/:id", async (c) =>
    c.json(kb.updateFolder(USER, c.req.param("id"), parse(kbFolderPatch, await body(c)))),
  );
  api.delete("/kb/folders/:id", (c) => {
    kb.removeFolder(USER, c.req.param("id"));
    return c.json({ ok: true });
  });
  api.post("/kb/upload", async (c) => {
    const form = await c.req.formData();
    const files = [];
    for (const value of form.getAll("files")) {
      if (typeof value === "string") continue;
      files.push({ path: value.name, bytes: new Uint8Array(await value.arrayBuffer()) });
    }
    if (files.length === 0)
      throw new AppError("invalid_input", 'No files were sent (the form field is "files").');
    const folderId = form.get("folderId");
    return c.json(
      await kb.upload(USER, files, typeof folderId === "string" && folderId ? folderId : null),
    );
  });

  // Build instructions
  api.get("/instructions", (c) =>
    c.json({ instructions: instructions.list(c.req.query("resumeId")) }),
  );
  api.post("/instructions", async (c) =>
    c.json(instructions.create(USER, parse(instructionInput, await body(c)))),
  );
  api.patch("/instructions/:id", async (c) =>
    c.json(instructions.update(USER, c.req.param("id"), parse(instructionPatch, await body(c)))),
  );
  api.delete("/instructions/:id", (c) => {
    instructions.remove(USER, c.req.param("id"));
    return c.json({ ok: true });
  });

  // Agent tokens and the audit log
  api.get("/tokens", (c) => c.json({ tokens: accounts.tokens() }));
  api.post("/tokens", async (c) => {
    const input = parse(agentTokenInput, await body(c));
    return c.json(accounts.createToken(USER, input.name, input.scope));
  });
  api.post("/tokens/:id/revoke", (c) => c.json(accounts.revokeToken(USER, c.req.param("id"))));
  api.get("/audit", (c) => {
    const { actor, limit, before } = c.req.query();
    return c.json(
      audit.list({
        actor: actor === "agent" || actor === "user" ? actor : "all",
        limit: limit ? Number(limit) : undefined,
        before,
      }),
    );
  });

  api.post("/uploads/picture", async (c) => {
    const file = (await c.req.formData()).get("file");
    if (!file || typeof file === "string")
      throw new AppError("invalid_input", 'No picture was sent (the form field is "file").');
    const ext = PICTURE_TYPES[file.type];
    if (!ext) throw new AppError("invalid_input", "The picture must be a PNG, JPEG or WebP.");
    if (file.size > 5 * 1024 * 1024)
      throw new AppError("invalid_input", "The picture must be 5 MB or smaller.");
    const name = `${randomText(24)}${ext}`;
    writeFileSync(join(uploadsDir, name), new Uint8Array(await file.arrayBuffer()));
    return c.json({ url: `/uploads/${name}` });
  });

  api.all("*", () => {
    throw new AppError("not_found", "There is no such API route.");
  });

  app.route("/api", api);

  // ---------- The built web app (production) ----------
  if (config.WEB_DIST && existsSync(config.WEB_DIST)) {
    const root = config.WEB_DIST;
    const index = readFileSync(join(root, "index.html"));
    app.get("*", (c) => {
      const path = normalize(join(root, decodeURIComponent(new URL(c.req.url).pathname)));
      if (path.startsWith(root) && extname(path) && existsSync(path)) {
        c.header("Content-Type", MIME[extname(path)] ?? "application/octet-stream");
        if (path.includes(`${join(root, "assets")}`))
          c.header("Cache-Control", "public, max-age=31536000, immutable");
        return c.body(readFileSync(path));
      }
      c.header("Content-Type", "text/html; charset=utf-8");
      c.header("Cache-Control", "no-cache");
      return c.body(index);
    });
  }

  return app;
}
