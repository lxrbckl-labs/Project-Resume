import { type AppSettings, type AppSettingsInput, TRASH_DAYS_DEFAULT } from "@maiora/schema";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { meta } from "../db/schema.js";

const TRASH_DAYS = "trash_days";

/** The few app-wide choices kept on the server, as rows of the `meta` table. */
export function createSettingsService(db: Db) {
  const read = (key: string) => db.select().from(meta).where(eq(meta.key, key)).get()?.value;
  const write = (key: string, value: string) =>
    db
      .insert(meta)
      .values({ key, value })
      .onConflictDoUpdate({ target: meta.key, set: { value } })
      .run();

  return {
    get(): AppSettings {
      const days = Number(read(TRASH_DAYS));
      return { trashDays: Number.isInteger(days) && days > 0 ? days : TRASH_DAYS_DEFAULT };
    },
    update(input: AppSettingsInput): AppSettings {
      if (input.trashDays !== undefined) write(TRASH_DAYS, String(input.trashDays));
      return this.get();
    },
  };
}
