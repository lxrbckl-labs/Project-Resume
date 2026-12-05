import { createHash, randomBytes } from "node:crypto";

const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";

/** Random text of `length` characters from a 32-letter alphabet (5 bits each). */
export function randomText(length: number): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[(bytes[i] ?? 0) % 32];
  return out;
}

export type IdPrefix = "res" | "kbe" | "kbf" | "ins" | "shr" | "tok" | "itm";

export const newId = (prefix: IdPrefix): string => `${prefix}_${randomText(16)}`;

export const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

export const nowIso = (): string => new Date().toISOString();
