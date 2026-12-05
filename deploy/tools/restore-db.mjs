// Put a database snapshot back as the live database. Run it with the app stopped (docs/deploy.md, "Restore"):
//   docker compose ... stop app
//   docker compose ... run --rm --no-deps --entrypoint node backup /app/tools/restore-db.mjs --from /backup/db/maiora-<stamp>.db
//   docker compose ... start app
//
// It never deletes anything. The current database (and its -wal and -shm files) is moved aside to
// maiora.db.before-restore-<stamp> first; remove those by hand once the restore is confirmed good.
// The snapshot is checked against the sha256 in its manifest (the .json beside it) and with
// PRAGMA integrity_check before it is used, and again after the copy.

import { createHash } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, join } from "node:path";
import Database from "better-sqlite3";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const from = opt("from");
const target = process.env.DB_PATH ?? "/data/maiora.db";
const die = (message) => {
  console.error(`restore-db: ${message}`);
  process.exit(1);
};
const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const integrity = (path) => {
  const db = new Database(path, { fileMustExist: true, readonly: true });
  const result = db.pragma("integrity_check").map((row) => row.integrity_check);
  db.close();
  return result.length === 1 && result[0] === "ok" ? null : result.slice(0, 3).join("; ");
};

if (!from) die("--from <snapshot file> is required");
if (!existsSync(from)) die(`${from} does not exist`);

const actual = sha256(from);
const manifestPath = `${from}.json`;
if (existsSync(manifestPath)) {
  const expected = JSON.parse(readFileSync(manifestPath, "utf8")).sha256;
  if (expected && expected !== actual)
    die(`the snapshot does not match its manifest (expected ${expected}, got ${actual})`);
} else {
  console.error("restore-db: no manifest beside the snapshot; its checksum cannot be confirmed");
}
const problem = integrity(from);
if (problem) die(`the snapshot fails integrity_check: ${problem}`);

// The app must not be running: an open database would keep writing to the file being replaced. While it runs,
// the server refreshes a heartbeat file beside the database every 20 seconds and removes it on a clean stop.
const heartbeat = join(dirname(target), ".maiora-live");
if (existsSync(heartbeat) && !args.includes("--force")) {
  const age = Math.round((Date.now() - statSync(heartbeat).mtimeMs) / 1000);
  if (age < 90)
    die(
      `the app is running (its heartbeat is ${age} s old). Stop the app first, then run this again. ` +
        "If the app crashed and is certainly stopped, wait 90 seconds or pass --force.",
    );
}

const stamp = new Date()
  .toISOString()
  .replace(/[-:]/g, "")
  .replace(/\.\d+Z$/, "Z");
const aside = [];
for (const suffix of ["", "-wal", "-shm"]) {
  if (!existsSync(target + suffix)) continue;
  const kept = `${target}.before-restore-${stamp}${suffix}`;
  renameSync(target + suffix, kept);
  aside.push(kept);
}

copyFileSync(from, target);
if (sha256(target) !== actual || integrity(target)) {
  rmSync(target, { force: true });
  for (const kept of aside) renameSync(kept, kept.replace(`.before-restore-${stamp}`, ""));
  die("the copy did not verify; the previous database was put back");
}
chmodSync(target, 0o600);
console.log(JSON.stringify({ restored: target, from, sha256: actual, previousKeptAs: aside }));
