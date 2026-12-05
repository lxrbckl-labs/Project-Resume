import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { ConfigError, DEV_PASSWORD, loadConfig } from "./config.js";
import { openDatabase } from "./db/client.js";
import { createApp } from "./http/app.js";
import { createServices } from "./services/index.js";

function version(): string {
  for (const path of ["../../../package.json", "../package.json"]) {
    try {
      const pkg = JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as {
        version?: string;
      };
      if (pkg.version) return pkg.version;
    } catch {
      // Try the next place.
    }
  }
  return "0.0.0";
}

try {
  const config = loadConfig(process.env, version());
  const db = openDatabase(join(config.DATA_DIR, "maiora.db"));
  const services = createServices(db, config);
  const app = createApp(services);
  const server = serve({ fetch: app.fetch, port: config.PORT }, (info) => {
    console.log(
      `maiora ${config.VERSION} listening on :${info.port} (${config.NODE_ENV}), data in ${config.DATA_DIR}`,
    );
    if (config.PASSWORD === DEV_PASSWORD)
      console.log(
        `development sign-in: ${config.USERNAME} / ${DEV_PASSWORD} (set MAIORA_USERNAME and MAIORA_PASSWORD to change)`,
      );
  });
  // Resumes left in the trash past the chosen number of days are deleted for good.
  const clearTrash = () => {
    try {
      const cleared = services.purgeTrash();
      if (cleared > 0) console.log(`cleared ${cleared} resume(s) from the trash`);
    } catch (error) {
      console.error("clearing the trash failed:", error);
    }
  };
  clearTrash();
  setInterval(clearTrash, 60 * 60_000).unref();
  // A heartbeat file beside the database, kept fresh while the server runs. The restore tool
  // (deploy/tools/restore-db.mjs) refuses to replace the database while this file is recent.
  const heartbeat = join(config.DATA_DIR, ".maiora-live");
  const beat = () => {
    try {
      writeFileSync(heartbeat, `${new Date().toISOString()}\n`);
    } catch {
      // The data directory is checked elsewhere; a failed heartbeat must not stop the server.
    }
  };
  beat();
  setInterval(beat, 20_000).unref();
  const shutdown = () => {
    rmSync(heartbeat, { force: true });
    void services.pdf.close();
    server.close(() => {
      db.$client.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}
