import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AppSettings, Resume, ShareLink, ShareViewStats } from "@resume/schema";
import { beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { openDatabase } from "../src/db/client.js";
import { createApp } from "../src/http/app.js";
import { createServices } from "../src/services/index.js";
import { isPreviewBot } from "../src/services/shares.js";

const CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function setup() {
  const config = loadConfig(
    { NODE_ENV: "test", DATA_DIR: mkdtempSync(join(tmpdir(), "resume-")) },
    "9.9.9",
  );
  const services = createServices(openDatabase(":memory:"), config);
  const app = createApp(services);
  let cookie = "";
  const call = async (
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) => {
    const response = await app.request(`http://localhost${path}`, {
      method,
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(method === "GET" ? {} : { "X-Requested-With": "resume" }),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = response.headers.get("set-cookie");
    if (set?.startsWith("resume_session=")) cookie = set.split(";")[0] ?? "";
    return response;
  };
  const json = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const response = await call(method, path, body);
    if (!response.ok)
      throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
    return (await response.json()) as T;
  };
  const login = () => json("POST", "/api/auth/login", { username: "admin", password: "resume" });
  let id = 0;
  const mcp = async (secret: string, name: string, args: unknown) => {
    const response = await app.request("http://localhost/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "User-Agent": "claude-code/2.1.0",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: ++id,
        method: "tools/call",
        params: { name, arguments: args },
      }),
    });
    const parsed = (await response.json()) as {
      result: {
        isError?: boolean;
        content: Array<{ text: string }>;
        structuredContent?: Record<string, unknown>;
      };
    };
    return parsed.result;
  };
  return { app, services, call, json, login, mcp };
}

describe("sign-in", () => {
  it("refuses the API without a session, and a wrong password", async () => {
    const t = setup();
    expect((await t.call("GET", "/api/resumes")).status).toBe(401);
    expect(
      (await t.call("POST", "/api/auth/login", { username: "admin", password: "nope" })).status,
    ).toBe(401);
    await t.login();
    expect((await t.call("GET", "/api/me")).status).toBe(200);
  });

  it("refuses a changing request without the app's header", async () => {
    const t = setup();
    await t.login();
    const response = await t.call(
      "POST",
      "/api/resumes",
      { title: "x" },
      { "X-Requested-With": "" },
    );
    expect(response.status).toBe(403);
  });

  it("changes the password from Settings, and signs out other browsers", async () => {
    const t = setup();
    await t.login();
    const other = t.services.accounts.login("admin", "resume").sessionId;
    expect(t.services.accounts.sessionValid(other)).toBe(true);

    const change = (current: string, next: string) =>
      t.call("POST", "/api/auth/password", { current, next });
    expect((await change("wrong-password", "a-new-password-1")).status).toBe(403);
    expect((await change("resume", "short")).status).toBe(400);
    expect((await change("resume", "a-new-password-1")).status).toBe(200);

    // This browser stays signed in; the other one is signed out.
    expect((await t.call("GET", "/api/me")).status).toBe(200);
    expect(t.services.accounts.sessionValid(other)).toBe(false);

    // The old password stops working and the new one works, and only a hash is kept.
    expect(
      (await t.call("POST", "/api/auth/login", { username: "admin", password: "resume" })).status,
    ).toBe(401);
    expect(
      (await t.call("POST", "/api/auth/login", { username: "admin", password: "a-new-password-1" }))
        .status,
    ).toBe(200);
    expect((await change("a-new-password-1", "a-new-password-1")).status).toBe(400);
  });

  it("refuses a password change without a session", async () => {
    const t = setup();
    const response = await t.call("POST", "/api/auth/password", {
      current: "resume",
      next: "a-new-password-1",
    });
    expect(response.status).toBe(401);
  });

  it("requires real credentials in production", () => {
    expect(() => loadConfig({ NODE_ENV: "production" })).toThrow(/RESUME_USERNAME/);
    expect(() =>
      loadConfig({ NODE_ENV: "production", RESUME_USERNAME: "a", RESUME_PASSWORD: "resume" }),
    ).toThrow();
  });
});

describe("resumes and history", () => {
  let t: ReturnType<typeof setup>;
  beforeEach(async () => {
    t = setup();
    await t.login();
  });

  it("saves, folds quick editor saves into one version, and walks back with undo", async () => {
    const made = await t.json<Resume>("POST", "/api/resumes", { title: "Base", sample: true });
    const edit = async (name: string, revision: number) =>
      t.json<Resume>("PUT", `/api/resumes/${made.id}/data`, {
        data: { ...made.data, basics: { ...made.data.basics, name } },
        expectedRevision: revision,
      });
    const a = await edit("A", 1);
    const b = await edit("B", a.revision);
    expect(b.revision).toBe(3);
    const { versions } = await t.json<{ versions: Array<{ revision: number }> }>(
      "GET",
      `/api/resumes/${made.id}/versions`,
    );
    expect(versions.map((v) => v.revision)).toEqual([3, 1]);
    // A stale save is refused, not merged.
    expect(
      (
        await t.call("PUT", `/api/resumes/${made.id}/data`, {
          data: made.data,
          expectedRevision: 1,
        })
      ).status,
    ).toBe(409);
    const undone = await t.json<Resume>("POST", `/api/resumes/${made.id}/undo`);
    expect(undone.data.basics.name).toBe(made.data.basics.name);
    expect((await t.call("POST", `/api/resumes/${made.id}/undo`)).status).toBe(409);
    // Undo after restoring an old version goes back to what was there before the restore.
    const edited = await edit("C", undone.revision);
    await t.json<Resume>("POST", `/api/resumes/${made.id}/versions/1/restore`);
    const back = await t.json<Resume>("POST", `/api/resumes/${made.id}/undo`);
    expect(back.data.basics.name).toBe(edited.data.basics.name);
  });

  it("filters the list and deletes only from the trash", async () => {
    const base = await t.json<Resume>("POST", "/api/resumes", {
      title: "Base resume",
      tags: ["eng"],
    });
    const tailored = await t.json<Resume>("POST", "/api/resumes", {
      title: "For Acme",
      fromResumeId: base.id,
    });
    await t.json("PUT", `/api/resumes/${tailored.id}/job-posting`, {
      text: "Engineer at Acme",
      title: "Engineer",
      company: "Acme",
    });
    const list = (query: string) =>
      t.json<{ resumes: Resume[]; tags: string[] }>("GET", `/api/resumes${query}`);
    expect((await list("?filter=tailored")).resumes.map((r) => r.id)).toEqual([tailored.id]);
    expect((await list("?filter=base")).resumes.map((r) => r.id)).toEqual([base.id]);
    expect((await list("?q=acme")).resumes).toHaveLength(1);
    expect((await list("?tag=eng")).resumes).toHaveLength(1);
    // The older resume, once pinned, leads the list; pinning leaves its date alone.
    expect((await list("")).resumes.map((r) => r.id)).toEqual([tailored.id, base.id]);
    const pinned = await t.json<Resume>("PATCH", `/api/resumes/${base.id}`, { pinned: true });
    expect(pinned.pinnedAt).toBeTruthy();
    expect(pinned.updatedAt).toBe(base.updatedAt);
    expect((await list("")).resumes.map((r) => r.id)).toEqual([base.id, tailored.id]);
    await t.json("PATCH", `/api/resumes/${base.id}`, { pinned: false });
    expect((await list("")).resumes.map((r) => r.id)).toEqual([tailored.id, base.id]);
    expect((await t.call("DELETE", `/api/resumes/${base.id}`)).status).toBe(409);
    await t.json("POST", `/api/resumes/${base.id}/trash`);
    expect((await list("")).resumes).toHaveLength(1);
    expect((await list("?filter=trashed")).resumes).toHaveLength(1);
    expect((await t.call("DELETE", `/api/resumes/${base.id}`)).status).toBe(200);
  });

  it("clears the trash after the chosen number of days, and only the trash", async () => {
    const kept = await t.json<Resume>("POST", "/api/resumes", { title: "Kept" });
    const old = await t.json<Resume>("POST", "/api/resumes", { title: "Old" });
    await t.json("POST", `/api/resumes/${old.id}/trash`);
    const ids = async () =>
      (await t.json<{ resumes: Resume[] }>("GET", "/api/resumes?filter=trashed")).resumes.map(
        (r) => r.id,
      );

    expect((await t.json<AppSettings>("GET", "/api/settings")).trashDays).toBe(30);
    expect((await t.call("PUT", "/api/settings", { trashDays: 7 })).status).toBe(400);
    expect((await t.json<AppSettings>("PUT", "/api/settings", { trashDays: 5 })).trashDays).toBe(5);

    const day = 86_400_000;
    // Four days in the trash: still there. Six days: gone, with nothing else touched.
    expect(t.services.resumes.purgeTrash(5, Date.now() + 4 * day)).toBe(0);
    expect(await ids()).toEqual([old.id]);
    expect(t.services.resumes.purgeTrash(5, Date.now() + 6 * day)).toBe(1);
    expect(await ids()).toEqual([]);
    expect((await t.call("GET", `/api/resumes/${kept.id}`)).status).toBe(200);
  });
});

describe("agents (MCP)", () => {
  let t: ReturnType<typeof setup>;
  let secret: string;
  let resume: Resume;
  beforeEach(async () => {
    t = setup();
    await t.login();
    secret = (
      await t.json<{ secret: string }>("POST", "/api/tokens", { name: "test", scope: "write" })
    ).secret;
    resume = await t.json<Resume>("POST", "/api/resumes", { title: "Base" });
  });

  it("needs a token", async () => {
    const response = await t.app.request("http://localhost/mcp", { method: "POST", body: "{}" });
    expect(response.status).toBe(401);
  });

  it("refuses a misspelled field, and records an agent's edit under its name", async () => {
    const typo = await t.mcp(secret, "edit_resume", {
      resumeId: resume.id,
      ops: [{ op: "upsert_item", section: "experience", item: { compny: "Acme" } }],
    });
    expect(typo.content[0]?.text).toMatch(/unknown field compny[\s\S]*company/);
    const ok = await t.mcp(secret, "edit_resume", {
      resumeId: resume.id,
      ops: [
        { op: "set_summary", content: "<p>Cut costs 30%.</p>" },
        {
          op: "upsert_item",
          section: "experience",
          item: { company: "Acme", roles: [{ position: "Lead" }] },
        },
      ],
    });
    expect(ok.isError).toBeFalsy();
    const after = await t.json<Resume>("GET", `/api/resumes/${resume.id}`);
    const item = after.data.sections.experience.items[0];
    expect(after.data.summary.content).toBe("<p>Cut costs 30%.</p>");
    expect(item?.roles[0]?.position).toBe("Lead");
    // The agent's work is in the audit log under its name, and in the history.
    const audit = await t.json<{ entries: Array<{ actor: { label: string; type: string } }> }>(
      "GET",
      "/api/audit?actor=agent",
    );
    expect(audit.entries[0]?.actor.label).toBe("Claude Code");
    await t.mcp(secret, "edit_resume", {
      resumeId: resume.id,
      ops: [{ op: "remove_item", section: "experience", itemId: item?.id }],
    });
    const gone = await t.json<Resume>("GET", `/api/resumes/${resume.id}`);
    expect(gone.data.sections.experience.items).toEqual([]);
  });

  it("pins, reports views across links, names the trash limit, and has no custom-section op", async () => {
    // The whole reply is in structuredContent.message; the text block is only its first line.
    const say = async (name: string, args: unknown) =>
      String((await t.mcp(secret, name, args)).structuredContent?.message ?? "");

    expect(await say("resumes", { action: "update", id: resume.id, pinned: true })).toMatch(
      /pinned to the top/,
    );
    expect(await say("resumes", { action: "list" })).toMatch(/"Base" \[pinned\]/);
    expect((await t.json<Resume>("GET", `/api/resumes/${resume.id}`)).pinnedAt).toBeTruthy();

    const link = await t.json<ShareLink>("POST", `/api/resumes/${resume.id}/shares`, {
      name: "Recruiter",
    });
    await t.app.request(`http://localhost/r/${link.token}`, { headers: { "User-Agent": CHROME } });
    expect(await say("share_links", { action: "activity", days: 7 })).toMatch(
      /1 view\(s\) across 1 share link[\s\S]*"Recruiter" \(Base\) 1/,
    );

    await t.json("PUT", "/api/settings", { trashDays: 10 });
    expect(await say("resumes", { action: "trash", id: resume.id })).toMatch(
      /for good after 10 days/,
    );
    expect(await say("start_here", {})).toMatch(/after 10 days/);
    await t.mcp(secret, "resumes", { action: "restore", id: resume.id });

    const custom = await t.mcp(secret, "edit_resume", {
      resumeId: resume.id,
      ops: [{ op: "add_custom_section", title: "Talks", type: "projects" }],
    });
    expect(custom.isError).toBeTruthy();
    expect((await t.json<Resume>("GET", `/api/resumes/${resume.id}`)).data.customSections).toEqual(
      [],
    );
  });

  it("lets a read-only token read and refuses its writes", async () => {
    const read = (
      await t.json<{ secret: string }>("POST", "/api/tokens", { name: "reader", scope: "read" })
    ).secret;
    expect((await t.mcp(read, "resumes", { action: "list" })).isError).toBeFalsy();
    const refused = await t.mcp(read, "resumes", { action: "create", title: "x" });
    expect(refused.content[0]?.text).toMatch(/read_only_token/);
  });

  it("never deletes a resume for good, and a revoked token stops working", async () => {
    await t.mcp(secret, "resumes", { action: "trash", id: resume.id });
    expect(() => t.services.resumes.remove({ type: "agent", label: "x" }, resume.id)).toThrow(
      /Only the user/,
    );
    const { tokens } = await t.json<{ tokens: Array<{ id: string }> }>("GET", "/api/tokens");
    await t.json("POST", `/api/tokens/${tokens[0]?.id}/revoke`);
    const response = await t.app.request("http://localhost/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
      body: "{}",
    });
    expect(response.status).toBe(401);
  });

  it("covers every tool with a small, described schema", async () => {
    const response = await t.app.request("http://localhost/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    const { result } = (await response.json()) as {
      result: {
        tools: Array<{
          name: string;
          inputSchema: { properties: Record<string, { description?: string; enum?: unknown }> };
        }>;
      };
    };
    expect(result.tools.map((tool) => tool.name)).toEqual([
      "start_here",
      "resumes",
      "edit_resume",
      "resume_history",
      "knowledge",
      "instructions",
      "job_posting",
      "share_links",
      "export_pdf",
      "activity",
    ]);
    expect(JSON.stringify(result.tools).length).toBeLessThan(20_000);
    for (const tool of result.tools)
      for (const [field, schema] of Object.entries(tool.inputSchema.properties))
        expect(schema.description ?? schema.enum, `${tool.name}.${field}`).toBeTruthy();
  });
});

describe("sharing", () => {
  it("counts people, not preview bots, repeats or the owner; a revoked link is gone", async () => {
    const t = setup();
    await t.login();
    const resume = await t.json<Resume>("POST", "/api/resumes", { title: "Base", sample: true });
    const link = await t.json<ShareLink>("POST", `/api/resumes/${resume.id}/shares`, {
      name: "Recruiter",
    });
    const visit = (userAgent: string, headers: Record<string, string> = {}) =>
      t.app.request(`http://localhost/r/${link.token}`, {
        headers: { "User-Agent": userAgent, ...headers },
      });
    const page = await visit(CHROME);
    expect(page.status).toBe(200);
    expect(await page.text()).not.toMatch(/<script/i);
    await visit(CHROME);
    await visit("Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)");
    await visit("facebookexternalhit/1.1 Facebot Twitterbot/1.0");
    await visit(`${CHROME} Firefox/1`, { Purpose: "prefetch" });
    await t.call("GET", `/r/${link.token}`, undefined, { "User-Agent": `${CHROME} Edg/1` });
    const [after] = (
      await t.json<{ shares: ShareLink[] }>("GET", `/api/resumes/${resume.id}/shares`)
    ).shares;
    expect(after?.views30d).toBe(1);
    const stats = await t.json<ShareViewStats>("GET", "/api/share-views?days=7");
    expect(stats.links).toMatchObject([{ id: link.id, name: "Recruiter", resumeTitle: "Base" }]);
    expect(stats.views.map((view) => view.linkId)).toEqual([link.id]);
    await t.json("POST", `/api/shares/${link.id}/revoke`);
    expect((await visit(CHROME)).status).toBe(404);
  });

  it("knows the usual link-preview agents", () => {
    for (const ua of [
      "Twitterbot/1.0",
      "WhatsApp/2.23.20 A",
      "LinkedInBot/1.0 (compatible; Mozilla/5.0)",
      "TelegramBot (like TwitterBot)",
      "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
      "curl/8.4.0",
      "",
    ])
      expect(isPreviewBot(ua), ua).toBe(true);
    expect(isPreviewBot(CHROME)).toBe(false);
  });
});

describe("knowledge base upload", () => {
  it("keeps folders, reuses existing ones, and says what it skipped", async () => {
    const t = setup();
    await t.login();
    const files = (names: string[]) =>
      names.map((path) => ({ path, bytes: new TextEncoder().encode(`notes for ${path}`) }));
    const user = { type: "user" as const, label: "You" };
    const first = await t.services.kb.upload(
      user,
      files(["Jobs/Acme/notes.md", "Jobs/Beta/review.txt", "Jobs/.DS_Store", "Jobs/logo.xyz"]),
      null,
    );
    expect(first.folders.map((f) => f.name).sort()).toEqual(["Acme", "Beta", "Jobs"]);
    expect(first.entries).toHaveLength(2);
    expect(first.skipped.map((s) => s.path)).toEqual(["Jobs/logo.xyz"]);
    const second = await t.services.kb.upload(user, files(["Jobs/Acme/more.md"]), null);
    expect(second.folders).toHaveLength(0);
    expect(t.services.kb.tree().folders).toHaveLength(3);
  });
});
