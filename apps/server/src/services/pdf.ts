import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { type ResumeData, renderResumeHtml } from "@maiora/schema";
import type { Browser } from "puppeteer-core";
import type { Config } from "../config.js";
import { AppError } from "../errors.js";

/** A Chromium to print with: the configured one, else the usual places on Linux and macOS. */
export function findChromium(configured: string): string | undefined {
  if (configured) return existsSync(configured) ? configured : undefined;
  const candidates = [
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ];
  const cache = join(homedir(), "Library/Caches/ms-playwright");
  if (existsSync(cache)) {
    for (const dir of readdirSync(cache)
      .filter((d) => /^chromium-\d+$/.test(d))
      .sort()
      .reverse()) {
      for (const arch of ["chrome-mac-arm64", "chrome-mac"]) {
        candidates.push(
          join(
            cache,
            dir,
            arch,
            "Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
          ),
          join(cache, dir, arch, "Chromium.app/Contents/MacOS/Chromium"),
        );
      }
    }
  }
  return candidates.find((path) => existsSync(path));
}

/**
 * PDF export: the same HTML the preview and the share page show, printed by headless Chromium, so
 * the text in the file is real, selectable text. One browser is kept and closed after a quiet minute.
 */
export function createPdfService(config: Config) {
  let browser: Promise<Browser> | undefined;
  let idle: NodeJS.Timeout | undefined;

  const launch = async (): Promise<Browser> => {
    const executablePath = findChromium(config.CHROMIUM_PATH);
    if (!executablePath)
      throw new AppError("unavailable", "No Chromium was found for PDF export.", {
        hint: "Set CHROMIUM_PATH to a Chromium or Chrome binary.",
      });
    const puppeteer = await import("puppeteer-core");
    return puppeteer.default.launch({
      executablePath,
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--font-render-hinting=none",
      ],
    });
  };

  const close = async () => {
    const current = browser;
    browser = undefined;
    if (current) await current.then((b) => b.close()).catch(() => undefined);
  };

  return {
    async render(data: ResumeData, title: string): Promise<Uint8Array> {
      if (idle) clearTimeout(idle);
      browser ??= launch().catch((error) => {
        browser = undefined;
        throw error;
      });
      const instance = await browser;
      const page = await instance.newPage();
      try {
        await page.setJavaScriptEnabled(false);
        // Pictures are stored as /uploads/... paths; give them this server to resolve against.
        const html = renderResumeHtml(data, { mode: "print", title }).replace(
          /<head([^>]*)>/i,
          `<head$1><base href="http://127.0.0.1:${config.PORT}/">`,
        );
        await page.setContent(html, { waitUntil: "load", timeout: 30_000 });
        // Web fonts load after the page does; print only once they are in.
        await page.waitForNetworkIdle({ idleTime: 300, timeout: 15_000 }).catch(() => undefined);
        await page.evaluate("document.fonts.ready.then(() => true)").catch(() => undefined);
        return await page.pdf({ printBackground: true, preferCSSPageSize: true });
      } finally {
        await page.close().catch(() => undefined);
        idle = setTimeout(() => void close(), 60_000);
        idle.unref();
      }
    },
    close,
  };
}

export type PdfService = ReturnType<typeof createPdfService>;
