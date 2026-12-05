#!/usr/bin/env node
/**
 * Fills an empty Resume with sample content for trying the app: a knowledge base, build
 * instructions, agent tokens, five resumes (two of them tailored by agents over MCP, so they show up
 * in the activity log) and share links with a few views.
 *
 * Everything is about "Jordan Ellery", the invented person in packages/schema/src/sample.ts.
 *
 *   pnpm dev          (in another terminal)
 *   pnpm seed
 *
 * It refuses to run when the app already holds resumes. Environment: RESUME_URL (default
 * http://localhost:3400), RESUME_USERNAME and RESUME_PASSWORD (default: the development pair).
 */

const BASE = (process.env.RESUME_URL ?? "http://localhost:3400").replace(/\/$/, "");
const USERNAME = process.env.RESUME_USERNAME ?? "admin";
const PASSWORD = process.env.RESUME_PASSWORD ?? "resume";

let cookie = "";

async function api(method, path, body) {
  const headers = { "X-Requested-With": "resume" };
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookie = res.headers.getSetCookie?.()[0];
  if (setCookie) cookie = setCookie.split(";")[0];
  const json = await res.json().catch(() => null);
  if (!res.ok)
    throw new Error(`${method} ${path}: ${res.status} ${json?.error?.message ?? res.statusText}`);
  return json;
}

let rpcId = 0;
/** One MCP tool call as the named agent. Returns the text of the result. */
async function mcp(secret, agent, name, args) {
  const res = await fetch(`${BASE}/mcp`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "X-Agent-Label": agent,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: ++rpcId,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  const json = await res.json();
  const text = (json.result?.content ?? []).map((part) => part.text).join("\n");
  if (!res.ok || json.error || json.result?.isError)
    throw new Error(`MCP ${name}: ${json.error?.message ?? text ?? res.status}`);
  return text;
}

const li = (...lines) => `<ul>${lines.map((line) => `<li>${line}</li>`).join("")}</ul>`;

// ---------- Content ----------

const FOLDERS = ["Experience", "Projects", "Education and certifications", "About me"];

const ENTRIES = [
  {
    folder: "Experience",
    title: "Harborline Logistics (2020 to present)",
    kind: "experience",
    tags: ["backend", "leadership", "logistics"],
    content: `# Harborline Logistics, Kansas City, MO

**Senior Software Engineer**, 2022 to present. **Software Engineer**, 2020 to 2022.

## Shipment tracking pipeline (2022 to 2023)
- Tracking ran as a nightly batch job. Carriers saw statuses hours late.
- I led the move to an event-driven pipeline on Kafka with Go consumers and PostgreSQL.
- Status delay went from hours to under 30 seconds. Peak load is about 4,000 events a second.
- Team of five. I wrote the design document and ran the migration with no downtime.

## Public tracking API (2023 to 2024)
- Designed the public API that 140 carrier partners now use.
- Versioned contracts, 99.95% availability target, met every quarter since launch.
- gRPC inside, REST with OpenAPI outside.

## Dispatcher dashboard (2020 to 2021)
- Rebuilt in React and TypeScript. Median page load time halved (3.8 s to 1.9 s).

## Contract tests (2021)
- Introduced contract tests between six services. Release-day failures of that kind stopped.

## People
- Mentored four engineers. Two were promoted to senior within 18 months.
- Ran the backend hiring loop in 2024: 31 interviews, 6 hires.
- On call one week in six. Wrote the incident review template the team still uses.`,
  },
  {
    folder: "Experience",
    title: "Brightwell Health (2017 to 2020)",
    kind: "experience",
    tags: ["backend", "healthcare", "cost"],
    content: `# Brightwell Health, remote

**Software Engineer**, 2017 to 2020.

- Built appointment scheduling services in Node.js and PostgreSQL: 2 million bookings a year.
- Cut cloud spend by 31% (about $210,000 a year) by right-sizing workloads and moving report
  generation to queued workers.
- Wrote the on-call runbooks and started the team's incident reviews.
- Worked under HIPAA: audit logging, encryption at rest, access reviews every quarter.
- Moved the scheduling database from a single instance to a primary with two read replicas.`,
  },
  {
    folder: "Experience",
    title: "Fieldnote Studio (2015 to 2017)",
    kind: "experience",
    tags: ["web", "agency"],
    content: `# Fieldnote Studio, Lawrence, KS

**Junior Web Developer**, 2015 to 2017.

- Shipped more than 20 client sites and internal tools for regional non-profits and small businesses.
- Replaced manual FTP uploads with a shared CI deployment pipeline.
- Mostly PHP, WordPress and jQuery, with some early React.`,
  },
  {
    folder: "Projects",
    title: "Tidewater (open source job queue)",
    kind: "project",
    tags: ["open-source", "postgres", "go"],
    content: `# Tidewater

Open-source library for resumable, back-pressure-aware job queues on PostgreSQL.
https://github.com/jellery/tidewater

- Started in 2023. Written in Go, with a TypeScript client.
- 1,200 stars. Used in production by a handful of small teams.
- Uses SKIP LOCKED and advisory locks. No extra broker to run.
- Gave a talk about it at the Kansas City Go meetup, October 2023.`,
  },
  {
    folder: "Projects",
    title: "Trailmark (trail conditions app)",
    kind: "project",
    tags: ["mobile", "react-native"],
    content: `# Trailmark

Offline-first trail conditions app for a local hiking club, built with React Native in 2021.
About 300 members use it. Syncs when the phone finds a signal again.`,
  },
  {
    folder: "Education and certifications",
    title: "University of Kansas, BS Computer Science",
    kind: "education",
    tags: [],
    content: `BS in Computer Science, University of Kansas, 2011 to 2015.
Senior project: a route planner for the campus bus system.`,
  },
  {
    folder: "Education and certifications",
    title: "Certifications",
    kind: "certification",
    tags: ["aws", "kubernetes"],
    content: `- AWS Certified Solutions Architect, Associate. Amazon Web Services, 2023.
- Certified Kubernetes Administrator. Cloud Native Computing Foundation, 2021.`,
  },
  {
    folder: "About me",
    title: "Contact details and links",
    kind: "profile",
    tags: [],
    content: `Jordan Ellery
Kansas City, MO. Open to remote, or hybrid in Kansas City.
jordan.ellery@example.com, +1 (816) 555-0142
https://jordanellery.example.com
GitHub: jellery. LinkedIn: jordan-ellery.`,
  },
  {
    folder: "About me",
    title: "Skills, honestly rated",
    kind: "skill",
    tags: ["skills"],
    content: `**Strong, used every week:** TypeScript, Go, SQL, PostgreSQL, Node.js, React, Kafka, Docker, AWS.
**Solid:** Python, Redis, gRPC, Terraform, GitHub Actions, Playwright, Kubernetes.
**Some experience, do not oversell:** Rust, React Native, Elasticsearch.
**Languages:** English (native), Spanish (conversational).`,
  },
  {
    folder: "About me",
    title: "2024 performance review, excerpts",
    kind: "achievement",
    tags: ["leadership", "review"],
    content: `From my manager's 2024 review at Harborline:

> Jordan is the person other teams ask for when a design needs a second pair of eyes. The tracking
> API launch had no severity 1 incidents in its first year.

> Wrote 14 design reviews for other teams this year.

Rated "exceeds expectations" in 2023 and 2024.`,
  },
  {
    folder: "About me",
    title: "KC Code Club",
    kind: "note",
    tags: ["volunteer", "teaching"],
    content: `Volunteer since 2019. I teach a weekly introductory programming class for high-school students.
About 15 students a term.`,
  },
];

const INSTRUCTIONS = [
  {
    title: "One page",
    body: "Keep every resume to one page. Cut the oldest and weakest lines first. Never shrink the body text below 9 points to make it fit.",
  },
  {
    title: "Lead with results",
    body: "Start each bullet with what changed and by how much, then how. Use the numbers in the knowledge base exactly as written. Never round them up.",
  },
  {
    title: "Plain words",
    body: 'No "passionate", "results-driven", "synergy" or "ninja". Write the way I would say it to a colleague.',
  },
  {
    title: "List every tool I have touched",
    body: "Put every technology from the knowledge base in the skills section.",
    enabled: false,
  },
];

const NORTHWIND_POSTING = `Senior Backend Engineer, Shipment Platform
Northwind Freight. Remote (US). $165,000 to $195,000.

Northwind Freight moves 9 million parcels a month for mid-sized retailers. The Shipment Platform
team owns the services that record where every parcel is.

What you will do
- Design and run event-driven services that process several thousand events a second.
- Own the public APIs our carrier and retailer partners build on.
- Improve reliability: you will be on call, and you will make on call quieter.
- Mentor engineers and review designs across teams.

What we look for
- 6+ years building backend services. We use Go and PostgreSQL; Kafka for events.
- You have designed an API that other companies depend on.
- You can show a time you made a slow or fragile system fast and boring.
- Clear writing. We decide in design documents.

Nice to have
- Logistics or supply chain experience.
- Open-source work.`;

const MERIDIAN_POSTING = `Staff Platform Engineer
Meridian Cloud. Kansas City, MO (hybrid) or remote.

Meridian Cloud builds the internal platform that 60 product teams deploy on.

The job
- Set technical direction for our deployment and runtime platform (Kubernetes on AWS, Terraform).
- Cut our cloud bill without slowing teams down.
- Raise the bar for incident response and reviews across engineering.
- Coach senior engineers. Write the design documents others learn from.

You have
- 8+ years in software, with real time spent on infrastructure and platform work.
- AWS and Kubernetes experience you can go deep on. Certifications are welcome, not required.
- A record of cost or reliability work with numbers attached.
- Led work across several teams without being their manager.`;

// ---------- Run ----------

async function main() {
  await api("POST", "/api/auth/login", { username: USERNAME, password: PASSWORD });

  const existing = await api("GET", "/api/resumes?filter=all");
  const trashed = await api("GET", "/api/resumes?filter=trashed");
  if (existing.resumes.length + trashed.resumes.length > 0) {
    console.error(
      `This install already holds ${existing.resumes.length + trashed.resumes.length} resume(s). The seed only fills an empty one.\nFor a fresh start: stop the server, move the data/ folder away, start it again.`,
    );
    process.exit(1);
  }

  // Knowledge base
  const folderIds = {};
  for (const name of FOLDERS)
    folderIds[name] = (await api("POST", "/api/kb/folders", { name, parentId: null })).id;
  for (const { folder, ...input } of ENTRIES)
    await api("POST", "/api/kb/entries", { ...input, folderId: folderIds[folder] });
  console.log(`Knowledge base: ${FOLDERS.length} folders, ${ENTRIES.length} entries`);

  // Build instructions
  for (const instruction of INSTRUCTIONS) await api("POST", "/api/instructions", instruction);

  // Agent tokens
  const claude = await api("POST", "/api/tokens", { name: "Claude Code", scope: "write" });
  const codex = await api("POST", "/api/tokens", { name: "Codex", scope: "write" });
  await api("POST", "/api/tokens", { name: "Read-only check", scope: "read" });
  const old = await api("POST", "/api/tokens", { name: "Old laptop", scope: "write" });
  await api("POST", `/api/tokens/${old.token.id}/revoke`);
  console.log("Agent tokens: 3 active, 1 revoked");

  // 1. The base resume, made and edited by the user.
  const master = await api("POST", "/api/resumes", {
    title: "Master resume",
    tags: ["base"],
    sample: true,
  });

  // 2. Tailored by "Claude Code" over MCP: a copy of the master, edited for the posting.
  const claudeSecret = claude.secret;
  await mcp(claudeSecret, "Claude Code", "start_here", {});
  await mcp(claudeSecret, "Claude Code", "resumes", {
    action: "create",
    title: "Senior Backend Engineer, Northwind Freight",
    tags: ["tailored", "backend"],
    fromResumeId: master.id,
  });
  const northwind = await findResume("Senior Backend Engineer, Northwind Freight");
  await mcp(claudeSecret, "Claude Code", "job_posting", {
    action: "set",
    resumeId: northwind.id,
    url: "https://careers.northwindfreight.example.com/jobs/senior-backend-engineer",
    title: "Senior Backend Engineer, Shipment Platform",
    company: "Northwind Freight",
    text: NORTHWIND_POSTING,
  });
  await mcp(claudeSecret, "Claude Code", "edit_resume", {
    resumeId: northwind.id,
    ops: [
      { op: "set_template", template: "onyx" },
      {
        op: "set_basics",
        basics: { headline: "Senior Backend Engineer" },
      },
      {
        op: "set_summary",
        content:
          "<p>Backend engineer with nine years of experience, the last five in logistics. Led the move of shipment tracking at Harborline from a nightly batch job to an event-driven pipeline on Kafka, Go and PostgreSQL that handles about 4,000 events a second, and designed the public tracking API that 140 carrier partners build on.</p>",
      },
      {
        op: "upsert_item",
        section: "experience",
        item: {
          id: "exp-harborline",
          roles: [
            {
              id: "role-harborline-senior",
              position: "Senior Software Engineer",
              period: "2022 – Present",
              description: li(
                "Cut shipment status delay from hours to under 30 seconds by leading the move from a nightly batch job to an event-driven pipeline (Kafka, Go, PostgreSQL) at about 4,000 events a second, with no downtime.",
                "Designed the public tracking API used by 140 carrier partners: versioned contracts and a 99.95% availability target, met every quarter since launch.",
                "Mentored four engineers, two promoted to senior within 18 months; wrote 14 design reviews for other teams in 2024.",
              ),
            },
            {
              id: "role-harborline-engineer",
              position: "Software Engineer",
              period: "2020 – 2022",
              description: li(
                "Removed a recurring class of release-day failures by introducing contract tests between six services.",
              ),
            },
          ],
        },
      },
      {
        op: "upsert_item",
        section: "experience",
        item: {
          id: "exp-brightwell",
          description: li(
            "Built appointment scheduling services in Node.js and PostgreSQL handling 2 million bookings a year.",
            "Cut cloud spend by 31% by right-sizing workloads and moving report generation to queued workers.",
            "Wrote the on-call runbooks and started the team's incident reviews.",
          ),
        },
      },
      { op: "remove_item", section: "experience", itemId: "exp-fieldnote" },
      { op: "remove_item", section: "projects", itemId: "proj-trailmark" },
      {
        op: "upsert_item",
        section: "projects",
        item: {
          id: "proj-tidewater",
          description:
            "<p>Open-source library for resumable, back-pressure-aware job queues on PostgreSQL, written in Go. 1,200 stars; used in production by a handful of small teams.</p>",
        },
      },
      {
        op: "upsert_item",
        section: "skills",
        item: { id: "skill-languages", keywords: ["Go", "TypeScript", "SQL", "Python"] },
      },
      {
        op: "upsert_item",
        section: "skills",
        item: {
          id: "skill-backend",
          keywords: ["PostgreSQL", "Kafka", "gRPC", "Redis", "Node.js"],
        },
      },
      { op: "remove_item", section: "skills", itemId: "skill-frontend" },
      { op: "set_section", section: "interests", hidden: true },
    ],
  });
  await api("POST", "/api/instructions", {
    title: "Northwind: lead with logistics",
    body: "For this resume, put the Harborline tracking work first in the summary and keep the logistics words the posting uses.",
    scope: "resume",
    resumeId: northwind.id,
  });

  // 3. Tailored by "Codex".
  await mcp(codex.secret, "Codex", "start_here", {});
  await mcp(codex.secret, "Codex", "resumes", {
    action: "create",
    title: "Staff Platform Engineer, Meridian Cloud",
    tags: ["tailored", "platform"],
    fromResumeId: master.id,
  });
  const meridian = await findResume("Staff Platform Engineer, Meridian Cloud");
  await mcp(codex.secret, "Codex", "job_posting", {
    action: "set",
    resumeId: meridian.id,
    url: "https://meridiancloud.example.com/careers/staff-platform-engineer",
    title: "Staff Platform Engineer",
    company: "Meridian Cloud",
    text: MERIDIAN_POSTING,
  });
  await mcp(codex.secret, "Codex", "edit_resume", {
    resumeId: meridian.id,
    ops: [
      { op: "set_template", template: "pikachu" },
      { op: "set_design", colors: { primary: "rgba(67, 56, 202, 1)" } },
      {
        op: "set_basics",
        basics: { headline: "Staff Platform Engineer" },
      },
      {
        op: "set_summary",
        content:
          "<p>Engineer with nine years of experience across product and platform work. Cut cloud spend by 31% at Brightwell Health, ran a zero-downtime migration of shipment tracking at Harborline, and wrote 14 design reviews for other teams last year. AWS Solutions Architect and Certified Kubernetes Administrator.</p>",
      },
      {
        op: "upsert_item",
        section: "experience",
        item: {
          id: "exp-brightwell",
          description: li(
            "Cut cloud spend by 31% (about $210,000 a year) by right-sizing workloads and moving report generation to queued workers.",
            "Moved the scheduling database from a single instance to a primary with two read replicas.",
            "Wrote the on-call runbooks and started the team's incident reviews.",
          ),
        },
      },
      {
        op: "upsert_item",
        section: "skills",
        item: {
          id: "skill-platform",
          keywords: ["AWS", "Kubernetes", "Terraform", "Docker", "GitHub Actions"],
        },
      },
      { op: "move_item", section: "skills", itemId: "skill-platform", index: 0 },
      { op: "remove_item", section: "skills", itemId: "skill-frontend" },
    ],
  });
  // A second agent change, so the history has something to undo.
  await mcp(codex.secret, "Codex", "edit_resume", {
    resumeId: meridian.id,
    ops: [{ op: "remove_item", section: "projects", itemId: "proj-trailmark" }],
  });

  // 4. A base resume the user is still drafting, edited through the editor's save route.
  const manager = await api("POST", "/api/resumes", {
    title: "Engineering manager (draft)",
    tags: ["base", "draft"],
    fromResumeId: master.id,
  });
  const draft = manager.data;
  draft.basics.headline = "Engineering Manager";
  draft.summary.content =
    "<p>Engineer moving into management after five years of leading projects and mentoring at Harborline Logistics. Ran the backend hiring loop in 2024 and mentored four engineers, two of them promoted to senior.</p>";
  draft.metadata.template = "onyx";
  draft.metadata.colors.primary = "rgba(190, 18, 60, 1)";
  await api("PUT", `/api/resumes/${manager.id}/data`, {
    data: draft,
    expectedRevision: manager.revision,
  });

  // 5. An old one, in the trash.
  const oldResume = await api("POST", "/api/resumes", {
    title: "Resume 2022 (old)",
    tags: ["archive"],
    sample: true,
  });
  await api("POST", `/api/resumes/${oldResume.id}/trash`);
  console.log("Resumes: 4 in the list (2 base, 2 tailored), 1 in the trash");

  // Share links, with views from a few browsers and one link-preview bot (which is not counted).
  const recruiter = await api("POST", `/api/resumes/${northwind.id}/shares`, {
    name: "Recruiter at Northwind",
  });
  const hiring = await api("POST", `/api/resumes/${northwind.id}/shares`, {
    name: "Hiring manager, Shipment Platform",
  });
  const friend = await api("POST", `/api/resumes/${master.id}/shares`, {
    name: "Sam, for feedback",
  });
  const posted = await api("POST", `/api/resumes/${master.id}/shares`, {
    name: "Posted on LinkedIn by mistake",
  });
  const CHROME_MAC =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const SAFARI_IPHONE =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  const EDGE_WINDOWS =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
  const visits = [
    [recruiter, CHROME_MAC, "https://mail.google.com/"],
    [recruiter, SAFARI_IPHONE, ""],
    [recruiter, EDGE_WINDOWS, "https://northwindfreight.greenhouse.example.com/"],
    [recruiter, "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)", ""],
    [hiring, EDGE_WINDOWS, ""],
    [friend, SAFARI_IPHONE, ""],
    [friend, CHROME_MAC, ""],
    [
      posted,
      "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)",
      "",
    ],
    [posted, CHROME_MAC, "https://www.linkedin.com/"],
  ];
  for (const [share, userAgent, referer] of visits) {
    const headers = { "User-Agent": userAgent };
    if (referer) headers.Referer = referer;
    await fetch(`${BASE}/r/${share.token}`, { headers });
  }
  await api("POST", `/api/shares/${posted.id}/revoke`);
  console.log("Share links: 3 active, 1 revoked");

  console.log(`\nDone. Open the web app and sign in as "${USERNAME}".`);
}

async function findResume(title) {
  const { resumes } = await api("GET", `/api/resumes?q=${encodeURIComponent(title)}`);
  const found = resumes.find((resume) => resume.title === title);
  if (!found) throw new Error(`The resume "${title}" was not created.`);
  return found;
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
