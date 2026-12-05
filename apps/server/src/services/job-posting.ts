import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { JobPosting, JobPostingInput } from "@resume/schema";
import { AppError } from "../errors.js";
import { nowIso } from "../ids.js";

const MAX_BYTES = 3 * 1024 * 1024;
const MAX_TEXT = 60_000;

/** Addresses on this machine or the home network: a posting is never there, and a link must not probe them. */
function isPrivate(address: string): boolean {
  if (isIP(address) === 4) {
    const [a = 0, b = 0] = address.split(".").map(Number);
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  const v6 = address.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivate(v6.slice(7));
  return (
    v6 === "::1" ||
    v6 === "::" ||
    v6.startsWith("fc") ||
    v6.startsWith("fd") ||
    v6.startsWith("fe80")
  );
}

async function checkUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AppError("invalid_input", "That is not a web address.", {
      hint: "Give the full link, starting with https://.",
    });
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new AppError("invalid_input", "Only http and https links can be fetched.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host)
    ? [host]
    : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (addresses.length === 0 || addresses.some(isPrivate))
    throw new AppError("unavailable", "That address cannot be fetched from here.", {
      hint: "Paste the posting's text instead.",
    });
  return url;
}

const decode = (text: string): string =>
  text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(Number.parseInt(n, 16)));

/** HTML to readable plain text: blocks become lines, list items get a dash. */
export function htmlToText(html: string): string {
  return decode(
    html
      .replace(
        /<(script|style|noscript|svg|template|head|nav|footer|header|form|iframe)\b[\s\S]*?<\/\1>/gi,
        " ",
      )
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<li\b[^>]*>/gi, "\n- ")
      .replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/tr|\/section|\/article|\/ul|\/ol)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\f\v ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

interface Found {
  title: string;
  company: string;
  text: string;
}

/** Most job boards embed the posting as schema.org JobPosting data; that is the cleanest copy. */
function fromJsonLd(html: string): Found | undefined {
  for (const match of html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(match[1] ?? "");
    } catch {
      continue;
    }
    const queue: unknown[] = [parsed];
    while (queue.length > 0) {
      const node = queue.shift();
      if (Array.isArray(node)) queue.push(...node);
      else if (node && typeof node === "object") {
        const o = node as Record<string, unknown>;
        const type = o["@type"];
        if (type === "JobPosting" || (Array.isArray(type) && type.includes("JobPosting"))) {
          const org = o.hiringOrganization as Record<string, unknown> | string | undefined;
          const description =
            typeof o.description === "string" ? htmlToText(decode(o.description)) : "";
          if (description.length > 100) {
            return {
              title: typeof o.title === "string" ? decode(o.title) : "",
              company:
                typeof org === "string" ? org : typeof org?.name === "string" ? org.name : "",
              text: description,
            };
          }
        }
        if (o["@graph"]) queue.push(o["@graph"]);
      }
    }
  }
  return undefined;
}

async function fetchPosting(raw: string): Promise<Found> {
  let url = await checkUrl(raw);
  let response: Response | undefined;
  try {
    for (let hop = 0; hop < 5; hop++) {
      response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "en",
        },
      });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        url = await checkUrl(new URL(location, url).toString());
        continue;
      }
      break;
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("unavailable", "The page could not be reached.", {
      hint: "Paste the posting's text instead.",
    });
  }
  if (!response?.ok)
    throw new AppError(
      "unavailable",
      `The page answered ${response?.status ?? "nothing"}, so the posting could not be read.`,
      {
        hint: "Many job boards block automatic readers. Paste the posting's text instead.",
      },
    );
  const html = (await response.text()).slice(0, MAX_BYTES);
  const structured = fromJsonLd(html);
  if (structured) return structured;
  const title = decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "")
    .replace(/\s+/g, " ")
    .trim();
  const body =
    /<main\b[\s\S]*<\/main>/i.exec(html)?.[0] ?? /<body\b[\s\S]*<\/body>/i.exec(html)?.[0] ?? html;
  const text = htmlToText(body);
  if (text.length < 400)
    throw new AppError(
      "unavailable",
      "The page has too little text to be a posting (it is probably drawn by scripts).",
      {
        hint: "Paste the posting's text instead.",
      },
    );
  return { title, company: "", text };
}

/** A posting from a link (fetched here) or from pasted text. Text given always wins over fetching. */
export async function resolveJobPosting(input: JobPostingInput): Promise<JobPosting> {
  const url = input.url?.trim() ?? "";
  const pasted = input.text?.trim() ?? "";
  if (pasted) {
    return {
      url,
      title: input.title ?? "",
      company: input.company ?? "",
      text: pasted.slice(0, MAX_TEXT),
      origin: "pasted",
      savedAt: nowIso(),
    };
  }
  const found = await fetchPosting(url);
  return {
    url,
    title: input.title || found.title,
    company: input.company || found.company,
    text: found.text.slice(0, MAX_TEXT),
    origin: "fetched",
    savedAt: nowIso(),
  };
}
