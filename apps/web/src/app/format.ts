/** Small formatting helpers shared by the screens. */
import { ApiFailure } from "@/lib/api";

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const dateOnly = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

const STEPS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["minute", 60],
  ["hour", 60 * 60],
  ["day", 60 * 60 * 24],
  ["week", 60 * 60 * 24 * 7],
  ["month", 60 * 60 * 24 * 30],
  ["year", 60 * 60 * 24 * 365],
];

/** "3 minutes ago", "yesterday", "last month". */
export function timeAgo(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.round((then - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return "just now";
  let unit: Intl.RelativeTimeFormatUnit = "minute";
  let size = 60;
  for (const [nextUnit, nextSize] of STEPS) {
    if (abs < nextSize) break;
    unit = nextUnit;
    size = nextSize;
  }
  return relative.format(Math.round(seconds / size), unit);
}

export function fullDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dateTime.format(date);
}

export function shortDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dateOnly.format(date);
}

/** The message to show for a failed request, with the server's hint when it gave one. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiFailure)
    return error.error.hint ? `${error.message} ${error.error.hint}` : error.message;
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong.";
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
