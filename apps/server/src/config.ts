import { resolve } from "node:path";

export interface Config {
  NODE_ENV: "development" | "production" | "test";
  PORT: number;
  /** Where the database, uploads and pictures live. One directory to back up. */
  DATA_DIR: string;
  USERNAME: string;
  PASSWORD: string;
  /** The public address, for share links and the agent guide. Empty: taken from each request. */
  APP_ORIGIN: string;
  /** The built web app to serve, or empty in development (Vite serves it). */
  WEB_DIST: string;
  /** A Chromium or Chrome binary for PDF export. Empty: looked for in the usual places. */
  CHROMIUM_PATH: string;
  SESSION_DAYS: number;
  VERSION: string;
}

export class ConfigError extends Error {}

/** Development sign-in, used only when the environment sets none and this is not production. */
export const DEV_USERNAME = "admin";
export const DEV_PASSWORD = "resume";

export function loadConfig(env: NodeJS.ProcessEnv = process.env, version = "0.0.0"): Config {
  const NODE_ENV = (env.NODE_ENV ?? "development") as Config["NODE_ENV"];
  const username = env.RESUME_USERNAME?.trim();
  const password = env.RESUME_PASSWORD;
  if (NODE_ENV === "production") {
    if (!username || !password)
      throw new ConfigError(
        "RESUME_USERNAME and RESUME_PASSWORD must be set: they are the one account's sign-in.",
      );
    if (password.length < 12)
      throw new ConfigError("RESUME_PASSWORD must be at least 12 characters.");
    if (password === DEV_PASSWORD)
      throw new ConfigError("RESUME_PASSWORD is the development password; choose another.");
  }
  return {
    NODE_ENV,
    PORT: Number(env.PORT ?? 3400),
    DATA_DIR: resolve(env.DATA_DIR ?? "../../data"),
    USERNAME: username || DEV_USERNAME,
    PASSWORD: password || DEV_PASSWORD,
    APP_ORIGIN: (env.APP_ORIGIN ?? "").replace(/\/$/, ""),
    WEB_DIST: env.WEB_DIST ? resolve(env.WEB_DIST) : "",
    CHROMIUM_PATH: env.CHROMIUM_PATH ?? "",
    SESSION_DAYS: Number(env.SESSION_DAYS ?? 30),
    VERSION: version,
  };
}
