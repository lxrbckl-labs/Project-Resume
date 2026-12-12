// Forget a password set in Settings, so RESUME_PASSWORD from deploy/.env works again. For when the
// owner has forgotten the one they chose:
//   docker compose ... exec app node /app/tools/reset-password.mjs
//
// It touches one row, the `password_hash` key of the `meta` table, and also signs out every browser.
// Agent tokens, resumes and everything else stay as they are. No restart is needed.

import Database from "better-sqlite3";

const target = process.env.DB_PATH ?? `${process.env.DATA_DIR ?? "/data"}/resume.db`;
const db = new Database(target, { fileMustExist: true });
const removed = db.prepare("DELETE FROM meta WHERE key = 'password_hash'").run().changes;
db.prepare("DELETE FROM sessions").run();
db.close();
console.log(
  removed
    ? "reset-password: the password from Settings is gone; sign in with RESUME_PASSWORD."
    : "reset-password: no password was set in Settings; RESUME_PASSWORD already applies.",
);
