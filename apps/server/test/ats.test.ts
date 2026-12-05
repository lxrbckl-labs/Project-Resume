/**
 * What a resume parser (an applicant tracking system) gets out of the PDF of each template: the
 * text, in the order it is stored in the file. Guards three things that have gone wrong before:
 * fonts embedded as Type 3 (bold text lost its spaces), section titles stored apart from their
 * content, and the sidebar stored before the main column.
 */
import { mkdtempSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { sampleResumeData, TEMPLATES } from "@resume/schema";
import { extractText, getDocumentProxy } from "unpdf";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { openDatabase } from "../src/db/client.js";
import { createApp } from "../src/http/app.js";
import { createServices, type Services } from "../src/services/index.js";
import { findChromium } from "../src/services/pdf.js";

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => resolve(typeof address === "object" && address ? address.port : 0));
    });
  });

describe.skipIf(!findChromium(process.env.CHROMIUM_PATH ?? ""))("PDF text for parsers", () => {
  let services: Services;
  let server: ReturnType<typeof serve>;

  beforeAll(async () => {
    // The PDF page loads its fonts from this server, so it has to be listening.
    const config = loadConfig(
      {
        NODE_ENV: "test",
        DATA_DIR: mkdtempSync(join(tmpdir(), "resume-")),
        PORT: String(await freePort()),
      },
      "9.9.9",
    );
    services = createServices(openDatabase(":memory:"), config);
    const app = createApp(services);
    await new Promise<void>((resolve) => {
      server = serve({ fetch: app.fetch, port: config.PORT, hostname: "127.0.0.1" }, () =>
        resolve(),
      );
    });
  });

  afterAll(async () => {
    await services.pdf.close();
    server.close();
  });

  for (const template of TEMPLATES) {
    it(`${template}: real fonts, whole words, sections in reading order`, async () => {
      const data = sampleResumeData();
      data.metadata.template = template;
      const bytes = await services.pdf.render(data, "Jordan Ellery");

      // A variable web font is embedded as Type 3, which parsers read badly.
      expect(Buffer.from(bytes).toString("latin1")).not.toContain("/Subtype /Type3");

      const { text } = await extractText(await getDocumentProxy(new Uint8Array(bytes)), {
        mergePages: true,
      });
      const flat = text.replace(/\s+/g, " ");
      const at = (needle: string) => {
        const index = flat.indexOf(needle);
        expect(index, `"${needle}" is in the PDF text`).toBeGreaterThanOrEqual(0);
        return index;
      };

      // Bold text keeps its spaces.
      at("Harborline Logistics");
      at("University of Kansas");
      at("jordan.ellery@example.com");

      // Name first, then each section title directly before its own content, main column
      // before the sidebar.
      const order = [
        at("Jordan Ellery"),
        at("Summary"),
        at("Software engineer with nine years"),
        at("Experience"),
        at("Harborline Logistics"),
        at("Fieldnote Studio"),
        at("Projects"),
        at("Tidewater"),
        at("Profiles"),
        at("jordan-ellery"),
        at("Education"),
        at("University of Kansas"),
        at("Certifications"),
        at("Certified Kubernetes Administrator"),
      ];
      expect(order).toEqual([...order].sort((a, b) => a - b));
    });
  }
});
