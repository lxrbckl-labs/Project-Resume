#!/usr/bin/env node
/**
 * Adds made-up, backdated views to the share links of a development database, so the activity
 * heatmap on the Resumes page has several weeks to show. Views can only be recorded "now" through
 * the app, so this writes to the SQLite file directly. For trying the app only: never run it
 * against real data.
 *
 *   pnpm seed:views            add sample views over the last six weeks
 *   pnpm seed:views --clear    remove every sample view this script added
 *
 * Sample rows are marked by a visitor hash starting with "sample-", which is how --clear finds
 * them; views recorded by the app are never touched. Environment: RESUME_DB (default
 * ./data/resume.db). The dev server can stay running.
 */
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(new URL("../apps/server/package.json", import.meta.url));
const Database = require("better-sqlite3");

const path = resolve(process.env.RESUME_DB ?? "data/resume.db");
if (!existsSync(path)) {
  console.error(`No database at ${path}. Start the app once (pnpm dev) and run pnpm seed first.`);
  process.exit(1);
}
const db = new Database(path);
db.pragma("busy_timeout = 5000");

const removed = db.prepare("DELETE FROM share_views WHERE visitor_hash LIKE 'sample-%'").run();
if (process.argv.includes("--clear")) {
  console.log(`Removed ${removed.changes} sample views from ${path}`);
  process.exit(0);
}

const links = db
  .prepare("SELECT id, name, created_at AS createdAt FROM share_links ORDER BY created_at")
  .all();
if (links.length === 0) {
  console.error("There are no share links to add views to. Run pnpm seed, or share a resume.");
  process.exit(1);
}

// A small fixed-seed generator, so every run draws the same picture.
let state = 20261204;
const random = () => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};
const pick = (items) => items[Math.floor(random() * items.length)];

const DEVICES = [
  "Chrome on macOS",
  "Chrome on Windows",
  "Safari on macOS",
  "Safari on iPhone",
  "Edge on Windows",
  "Firefox on Linux",
  "Chrome on Android",
];
const REFERRERS = [
  "",
  "",
  "mail.google.com",
  "www.linkedin.com",
  "outlook.office.com",
  "boards.greenhouse.io",
];
const WEEKS = 6;
const DAY = 86_400_000;

const insert = db.prepare(
  "INSERT INTO share_views (link_id, viewed_at, device, referrer, visitor_hash) VALUES (?, ?, ?, ?, ?)",
);
const now = Date.now();
let added = 0;
db.transaction(() => {
  for (const [at, link] of links.entries()) {
    // Each link has its own rhythm: the first ones are looked at often, the later ones rarely,
    // and all of them more on weekdays and in bursts (a recruiter comes back the next day).
    const keenness = 0.42 / (1 + at * 0.55);
    let burst = 0;
    for (let back = WEEKS * 7; back >= 1; back--) {
      const day = new Date(now - back * DAY);
      const weekend = day.getDay() === 0 || day.getDay() === 6;
      const chance = (weekend ? keenness * 0.25 : keenness) + burst;
      burst = 0;
      if (random() > chance) continue;
      const views = 1 + Math.floor(random() * random() * 4);
      burst = 0.35;
      for (let n = 0; n < views; n++) {
        const when = new Date(day.getFullYear(), day.getMonth(), day.getDate());
        // Working hours, mostly.
        when.setHours(
          8 + Math.floor(random() * 11),
          Math.floor(random() * 60),
          Math.floor(random() * 60),
        );
        if (when.getTime() >= now) continue;
        insert.run(
          link.id,
          when.toISOString(),
          pick(DEVICES),
          pick(REFERRERS),
          `sample-${link.id.slice(-6)}-${back}-${n}`,
        );
        added++;
      }
    }
  }
})();

console.log(
  `Added ${added} sample views across ${links.length} share links over the last ${WEEKS} weeks in ${path}` +
    (removed.changes ? ` (replacing ${removed.changes} from an earlier run)` : ""),
);
console.log("Remove them with: pnpm seed:views --clear");
