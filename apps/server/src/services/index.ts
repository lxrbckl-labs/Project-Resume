import type { Config } from "../config.js";
import type { Db } from "../db/client.js";
import { createAccountsService } from "./accounts.js";
import { createAudit } from "./audit.js";
import { createInstructionsService } from "./instructions.js";
import { createKbService } from "./kb.js";
import { createPdfService } from "./pdf.js";
import { createResumesService } from "./resumes.js";
import { createSettingsService } from "./settings.js";
import { createSharesService } from "./shares.js";

/** One instance of every service, shared by the HTTP routes and the MCP tools. */
export function createServices(db: Db, config: Config) {
  const audit = createAudit(db);
  const resumes = createResumesService(db, audit);
  const settings = createSettingsService(db);
  return {
    settings,
    /** Empties the trash of resumes past the chosen age. Called at start-up and hourly. */
    purgeTrash: () => resumes.purgeTrash(settings.get().trashDays),
    config,
    audit,
    resumes,
    kb: createKbService(db, audit),
    instructions: createInstructionsService(db, audit),
    shares: createSharesService(db, audit),
    accounts: createAccountsService(db, config, audit),
    pdf: createPdfService(config),
  };
}

export type Services = ReturnType<typeof createServices>;
