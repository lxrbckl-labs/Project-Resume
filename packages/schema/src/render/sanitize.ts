/**
 * Escaping and allow-list sanitising for everything a resume puts into the rendered document.
 * Resume content is untrusted on the public share page, so nothing here trusts its input, and the
 * output is built only from escaped text and tags this file writes itself.
 */
import { FONT_FAMILIES } from "../resume.js";

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escape a plain-text value for use as HTML text or inside a quoted attribute. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ESCAPES[ch] ?? ch);
}

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "ul",
  "ol",
  "li",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "a",
  "span",
  "h1",
  "h2",
  "h3",
  "h4",
  "blockquote",
  "code",
  "mark",
]);

/** Elements removed together with everything inside them. */
const DROPPED_WITH_CONTENT = new Set([
  "script",
  "style",
  "iframe",
  "noscript",
  "noembed",
  "noframes",
  "textarea",
  "title",
  "template",
  "object",
  "embed",
  "svg",
  "math",
  "select",
  "xmp",
  "plaintext",
]);

const MAX_DEPTH = 48;
const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/y;
const ATTRIBUTE = /([^\s"'=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
const ENTITY = /&(#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{1,31});/g;
const BARE_AMPERSAND = /&(?!(?:#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{1,31});)/g;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  colon: ":",
  sol: "/",
  nbsp: " ",
  tab: "\t",
  newline: "\n",
};

function decodeEntities(value: string): string {
  return value.replace(ENTITY, (whole, body: string) => {
    if (body.startsWith("#")) {
      const hex = body.charAt(1) === "x" || body.charAt(1) === "X";
      const code = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return "";
      return String.fromCodePoint(code);
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return true;
  }
  return false;
}

/** Text between tags: keeps entities the author wrote, escapes everything else. */
function escapeText(value: string): string {
  return value.replace(BARE_AMPERSAND, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** A link target for rich text: http, https, mailto or tel only. Returns "" when not allowed. */
export function safeHref(raw: string): string {
  const value = decodeEntities(raw).trim();
  if (value === "" || value.length > 2048 || hasControlCharacter(value)) return "";
  return /^(?:https?:\/\/|mailto:|tel:)/i.test(value) ? value : "";
}

function hrefOf(attributes: string): string {
  ATTRIBUTE.lastIndex = 0;
  for (let m = ATTRIBUTE.exec(attributes); m; m = ATTRIBUTE.exec(attributes)) {
    if ((m[1] ?? "").toLowerCase() === "href") return safeHref(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return "";
}

/**
 * Sanitise an HTML fragment (a description or summary). Only the allow-listed tags survive, with no
 * attributes except a checked `href` on links; script/style/iframe and the like go with their
 * content; any other tag is dropped and its text kept. The result is always balanced.
 */
export function sanitizeHtml(input: string): string {
  const lower = input.toLowerCase();
  const open: string[] = [];
  const end = input.length;
  let out = "";
  let i = 0;

  while (i < end) {
    const lt = input.indexOf("<", i);
    if (lt === -1) {
      out += escapeText(input.slice(i));
      break;
    }
    out += escapeText(input.slice(i, lt));

    if (input.startsWith("<!--", lt)) {
      const close = input.indexOf("-->", lt + 4);
      i = close === -1 ? end : close + 3;
      continue;
    }
    if (!/[a-zA-Z/!?]/.test(input.charAt(lt + 1))) {
      out += "&lt;";
      i = lt + 1;
      continue;
    }

    TAG.lastIndex = lt;
    const match = TAG.exec(input);
    if (!match) {
      // A malformed or unterminated tag: drop it up to the next ">" (or the end).
      const gt = input.indexOf(">", lt);
      i = gt === -1 ? end : gt + 1;
      continue;
    }
    i = lt + match[0].length;
    const closing = match[1] === "/";
    const name = (match[2] ?? "").toLowerCase();

    if (DROPPED_WITH_CONTENT.has(name)) {
      if (!closing) {
        const close = lower.indexOf(`</${name}`, i);
        const gt = close === -1 ? -1 : input.indexOf(">", close);
        i = gt === -1 ? end : gt + 1;
      }
      continue;
    }
    if (!ALLOWED_TAGS.has(name)) continue;
    if (name === "br") {
      out += "<br>";
      continue;
    }
    if (closing) {
      const at = open.lastIndexOf(name);
      if (at !== -1) {
        while (open.length > at) out += `</${open.pop()}>`;
      }
      continue;
    }
    if (open.length >= MAX_DEPTH) continue;
    open.push(name);
    if (name === "a") {
      const href = hrefOf(match[3] ?? "");
      out += href
        ? `<a href="${escapeHtml(href)}" rel="noopener noreferrer" target="_blank">`
        : "<a>";
    } else {
      out += `<${name}>`;
    }
  }

  while (open.length > 0) out += `</${open.pop()}>`;
  return out;
}

/** True when sanitised HTML holds no visible text. */
export function isBlankHtml(html: string): boolean {
  return (
    html
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;|&#160;| /g, " ")
      .trim() === ""
  );
}

/**
 * A URL for a website link or the picture: http(s), or a root-relative path such as /uploads/x.png,
 * or (picture only) a base64 data:image/ URI. A bare domain gets https://. Returns "" otherwise.
 */
export function safeUrl(raw: string, kind: "link" | "picture" = "link"): string {
  const value = raw.trim();
  if (value === "" || hasControlCharacter(value)) return "";
  if (kind === "picture" && /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(value)) {
    return value;
  }
  if (value.length > 2048) return "";
  if (/^https?:\/\/[^/\\]/i.test(value)) return value;
  if (/^\/(?![/\\])/.test(value)) return value;
  if (kind === "link" && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#][^\\]*)?$/i.test(value)) {
    return `https://${value}`;
  }
  return "";
}

const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB_COLOR =
  /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d{1,4}|1\.0{1,4})\s*)?\)$/i;

/** A colour that is safe to write into CSS: #hex, rgb() or rgba(); anything else gives the fallback. */
export function safeColor(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const value = raw.trim();
  return HEX_COLOR.test(value) || RGB_COLOR.test(value) ? value : fallback;
}

/** A finite number within bounds, for values that are written into CSS. */
export function safeNumber(raw: unknown, fallback: number, min: number, max: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return fallback;
  return Math.round(Math.min(max, Math.max(min, raw)) * 1000) / 1000;
}

type FontFamily = (typeof FONT_FAMILIES)[number];

interface FontFace {
  generic: "serif" | "sans-serif";
  /** Weights the family has, out of 400/500/600/700. */
  weights: readonly number[];
  italic: boolean;
}

const ALL_WEIGHTS = [400, 500, 600, 700] as const;

const FONT_FACES: Record<FontFamily, FontFace> = {
  "IBM Plex Sans": { generic: "sans-serif", weights: ALL_WEIGHTS, italic: true },
  "IBM Plex Serif": { generic: "serif", weights: ALL_WEIGHTS, italic: true },
  Inter: { generic: "sans-serif", weights: ALL_WEIGHTS, italic: true },
  Lato: { generic: "sans-serif", weights: [400, 700], italic: true },
  "Libre Baskerville": { generic: "serif", weights: ALL_WEIGHTS, italic: true },
  Lora: { generic: "serif", weights: ALL_WEIGHTS, italic: true },
  Merriweather: { generic: "serif", weights: ALL_WEIGHTS, italic: true },
  "Open Sans": { generic: "sans-serif", weights: ALL_WEIGHTS, italic: true },
  Roboto: { generic: "sans-serif", weights: ALL_WEIGHTS, italic: true },
  "Roboto Slab": { generic: "serif", weights: ALL_WEIGHTS, italic: false },
  "Source Sans 3": { generic: "sans-serif", weights: ALL_WEIGHTS, italic: true },
  "Source Serif 4": { generic: "serif", weights: ALL_WEIGHTS, italic: true },
};

const DEFAULT_FONT: FontFamily = "IBM Plex Serif";

/** The family if it is one of FONT_FAMILIES, otherwise the default. */
export function safeFontFamily(raw: unknown): FontFamily {
  return (FONT_FAMILIES as readonly unknown[]).includes(raw) ? (raw as FontFamily) : DEFAULT_FONT;
}

/** A CSS font-family value with fallbacks, for a family already passed through safeFontFamily. */
export function fontStack(family: FontFamily): string {
  return FONT_FACES[family].generic === "serif"
    ? `"${family}", Georgia, "Times New Roman", serif`
    : `"${family}", system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif`;
}

const fontSlug = (family: FontFamily): string => family.toLowerCase().replace(/ /g, "-");

/** Folder names under /fonts that the server may serve: one per family. */
export const FONT_SLUGS: readonly string[] = FONT_FAMILIES.map(fontSlug);

const SUBSETS = [
  [
    "latin-ext",
    "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
  ],
  [
    "latin",
    "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  ],
] as const;

/**
 * @font-face rules for the given families, pointing at the app's own /fonts route. The files are
 * static (one per weight), not variable fonts: Chromium embeds a variable font in a PDF as a
 * Type 3 font, and text extracted from those loses the spaces in bold text ("JordanEllery"),
 * which is what a resume parser would read.
 */
export function fontFaceCss(families: readonly FontFamily[]): string {
  const rules: string[] = [];
  for (const family of new Set(families)) {
    const face = FONT_FACES[family];
    const slug = fontSlug(family);
    const styles = face.italic ? (["normal", "italic"] as const) : (["normal"] as const);
    for (const style of styles)
      for (const weight of face.weights)
        for (const [subset, range] of SUBSETS)
          rules.push(
            `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};font-display:swap;src:url(/fonts/${slug}/${slug}-${subset}-${weight}-${style}.woff2) format("woff2");unicode-range:${range}}`,
          );
  }
  return rules.join("\n");
}
