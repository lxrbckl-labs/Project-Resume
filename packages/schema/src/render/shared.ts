/**
 * What the three templates share: the render context (every value checked before it reaches CSS),
 * header parts, the section and item renderers, and the base stylesheet.
 */
import {
  defaultSectionTitles,
  type ResumeData,
  SECTION_TYPES,
  type SectionType,
} from "../resume.js";
import { BRAND_HOSTS, BRAND_ICONS, BRAND_NAMES } from "./brand-icons.js";
import {
  escapeHtml,
  fontStack,
  isBlankHtml,
  safeColor,
  safeFontFamily,
  safeNumber,
  safeUrl,
  sanitizeHtml,
} from "./sanitize.js";

export type Placement = "main" | "sidebar";
export type RenderMode = "screen" | "print";

/** Checked, CSS-safe values derived from the resume. Sizes are points. */
export interface RenderContext {
  data: ResumeData;
  colors: { primary: string; text: string; background: string };
  paper: { width: string; height: string };
  marginX: number;
  marginY: number;
  gapX: number;
  gapY: number;
  sidebarWidth: number;
  hideIcons: boolean;
  hideLinkUnderline: boolean;
  level: string;
  body: { family: ReturnType<typeof safeFontFamily>; size: number; lineHeight: number };
  heading: { family: ReturnType<typeof safeFontFamily>; size: number; lineHeight: number };
  picture: { url: string; width: number; height: number; radius: number } | null;
}

/** The sections of one layout page, already rendered ("" when a column has nothing to show). */
export interface PageParts {
  main: string;
  sidebar: string;
  /** The header is drawn on the first page only. */
  first: boolean;
}

export interface TemplateRenderer {
  css(ctx: RenderContext): string;
  page(ctx: RenderContext, parts: PageParts): string;
}

type Rec = Record<string, unknown>;

const isRec = (value: unknown): value is Rec => typeof value === "object" && value !== null;

const str = (rec: Rec, key: string): string => {
  const value = rec[key];
  return typeof value === "string" ? value.trim() : "";
};

const strings = (rec: Rec, key: string): string[] => {
  const value = rec[key];
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim())
    .filter(Boolean);
};

const PAPER = {
  letter: { width: "8.5in", height: "11in" },
  a4: { width: "210mm", height: "297mm" },
} as const;

export function createContext(data: ResumeData): RenderContext {
  const { metadata, picture } = data;
  const { page, typography } = metadata;
  const pictureUrl = picture.hidden ? "" : safeUrl(picture.url, "picture");
  const size = safeNumber(picture.size, 80, 32, 512);
  const ratio = safeNumber(picture.aspectRatio, 1, 0.5, 2.5);

  return {
    data,
    colors: {
      primary: safeColor(metadata.colors.primary, "rgba(220, 38, 38, 1)"),
      text: safeColor(metadata.colors.text, "rgba(0, 0, 0, 1)"),
      background: safeColor(metadata.colors.background, "rgba(255, 255, 255, 1)"),
    },
    paper: page.format === "a4" ? PAPER.a4 : PAPER.letter,
    marginX: safeNumber(page.marginX, 14, 0, 100),
    marginY: safeNumber(page.marginY, 12, 0, 100),
    gapX: safeNumber(page.gapX, 4, 0, 100),
    gapY: safeNumber(page.gapY, 6, 0, 100),
    sidebarWidth: safeNumber(metadata.layout.sidebarWidth, 35, 10, 50),
    hideIcons: page.hideIcons === true,
    hideLinkUnderline: page.hideLinkUnderline === true,
    level: typeof metadata.level === "string" ? metadata.level : "circle",
    body: {
      family: safeFontFamily(typography.body.fontFamily),
      size: safeNumber(typography.body.fontSize, 10, 6, 24),
      lineHeight: safeNumber(typography.body.lineHeight, 1.5, 0.5, 4),
    },
    heading: {
      family: safeFontFamily(typography.heading.fontFamily),
      size: safeNumber(typography.heading.fontSize, 14, 6, 24),
      lineHeight: safeNumber(typography.heading.lineHeight, 1.5, 0.5, 4),
    },
    picture: pictureUrl
      ? {
          url: pictureUrl,
          width: size,
          height: Math.round((size / ratio) * 100) / 100,
          radius: safeNumber(picture.borderRadius, 0, 0, 100),
        }
      : null,
  };
}

/** Round a point value for CSS. */
export const pt = (value: number): string => `${Math.round(value * 100) / 100}pt`;

// --- icons -----------------------------------------------------------------------------------

const ICON_PATHS = {
  envelope: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7.5 8.5 6 8.5-6"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18h2"/>',
  "map-pin":
    '<path d="M12 21.5s-7-6.3-7-11.5a7 7 0 0 1 14 0c0 5.2-7 11.5-7 11.5z"/><circle cx="12" cy="10" r="2.5"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>',
} as const;

type IconName = keyof typeof ICON_PATHS;

const ICON_ALIASES: Record<string, IconName> = {
  envelope: "envelope",
  mail: "envelope",
  email: "envelope",
  at: "envelope",
  phone: "phone",
  mobile: "phone",
  "device-mobile": "phone",
  "map-pin": "map-pin",
  location: "map-pin",
  pin: "map-pin",
  globe: "globe",
  web: "globe",
  website: "globe",
  link: "link",
};

export function icon(ctx: RenderContext, name: IconName): string {
  if (ctx.hideIcons) return "";
  return `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name]}</svg>`;
}

/**
 * The logo for a profile or a link: by the network's name ("GitHub", "Stack Overflow"), else by
 * the host the link points at (github.com, a subdomain of it). "" when there is none or icons
 * are hidden.
 */
export function brandIcon(ctx: RenderContext, name: string, url: string): string {
  if (ctx.hideIcons) return "";
  let id = BRAND_NAMES[name.toLowerCase().replace(/[^a-z0-9]/g, "")];
  let host = /^https?:\/\/(?:www\.)?([^/?#:]+)/i.exec(url)?.[1]?.toLowerCase() ?? "";
  while (!id && host.includes(".")) {
    id = BRAND_HOSTS[host];
    host = host.slice(host.indexOf(".") + 1);
  }
  const brand = id ? BRAND_ICONS[id] : undefined;
  if (!brand) return "";
  return `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="${brand.box}" fill="currentColor" aria-hidden="true"><path d="${brand.d}"/></svg>`;
}

// --- header parts ----------------------------------------------------------------------------

const prettyUrl = (url: string): string => url.replace(/^https?:\/\//i, "").replace(/\/$/, "");

function anchor(href: string, text: string): string {
  const external = /^https?:/i.test(href) ? ' rel="noopener noreferrer" target="_blank"' : "";
  return `<a href="${escapeHtml(href)}"${external}>${escapeHtml(text)}</a>`;
}

function contact(ctx: RenderContext, name: IconName | null, inner: string, url = ""): string {
  // A link to a known site shows that site's logo in place of the general link or globe icon.
  const brand = name === "link" || name === "globe" ? brandIcon(ctx, "", url) : "";
  return `<span class="contact">${brand || (name ? icon(ctx, name) : "")}<span>${inner}</span></span>`;
}

/** The contact row (email, phone, location, website, custom fields), or "" when there is none. */
export function contactsHtml(ctx: RenderContext): string {
  const { basics } = ctx.data;
  const items: string[] = [];

  const email = basics.email.trim();
  if (email) {
    items.push(contact(ctx, "envelope", anchor(`mailto:${email.replace(/\s+/g, "")}`, email)));
  }

  const phone = basics.phone.trim();
  if (phone) {
    const digits = phone.replace(/[^\d+]/g, "");
    items.push(contact(ctx, "phone", digits ? anchor(`tel:${digits}`, phone) : escapeHtml(phone)));
  }

  const location = basics.location.trim();
  if (location) items.push(contact(ctx, "map-pin", escapeHtml(location)));

  const site = safeUrl(basics.website.url);
  const siteLabel = basics.website.label.trim();
  if (site) items.push(contact(ctx, "globe", anchor(site, siteLabel || prettyUrl(site)), site));
  else if (siteLabel) items.push(contact(ctx, "globe", escapeHtml(siteLabel)));

  for (const field of basics.customFields) {
    const text = field.text.trim();
    if (!text) continue;
    const raw = field.link.trim();
    const href = /^(?:mailto:|tel:)[^\s<>"']+$/i.test(raw) ? raw : safeUrl(raw);
    const key = field.icon.trim().toLowerCase();
    const name = key ? (ICON_ALIASES[key] ?? "link") : null;
    items.push(contact(ctx, name, href ? anchor(href, text) : escapeHtml(text), href));
  }

  return items.length > 0 ? `<div class="contacts">${items.join("")}</div>` : "";
}

/** Name and headline, or "" when both are empty. */
export function identityHtml(ctx: RenderContext): string {
  const name = ctx.data.basics.name.trim();
  const headline = ctx.data.basics.headline.trim();
  if (!name && !headline) return "";
  return `<div class="identity">${name ? `<h1 class="name">${escapeHtml(name)}</h1>` : ""}${
    headline ? `<p class="headline">${escapeHtml(headline)}</p>` : ""
  }</div>`;
}

export function pictureHtml(ctx: RenderContext): string {
  if (!ctx.picture) return "";
  return `<img class="picture" src="${escapeHtml(ctx.picture.url)}" alt="">`;
}

// --- items -----------------------------------------------------------------------------------

function row(left: string, right: string): string {
  if (!left && !right) return "";
  return `<div class="row">${left ? `<div class="start">${left}</div>` : ""}${
    right ? `<div class="end">${right}</div>` : ""
  }</div>`;
}

const text = (value: string): string => escapeHtml(value);
const bold = (value: string): string => (value ? `<strong>${escapeHtml(value)}</strong>` : "");
const line = (value: string, cls = ""): string =>
  value ? `<div${cls ? ` class="${cls}"` : ""}>${escapeHtml(value)}</div>` : "";

function rich(html: string): string {
  const clean = sanitizeHtml(html);
  return isBlankHtml(clean) ? "" : `<div class="rich">${clean}</div>`;
}

function websiteLine(rec: Rec): string {
  const site = rec.website;
  if (!isRec(site)) return "";
  const url = safeUrl(str(site, "url"));
  if (!url) return "";
  return `<div class="link">${anchor(url, str(site, "label") || prettyUrl(url))}</div>`;
}

function levelMarks(ctx: RenderContext, rec: Rec): string {
  const kind = ctx.level;
  const level = Math.round(safeNumber(rec.level, 0, 0, 5));
  if (level === 0 || kind === "hidden") return "";
  const shape =
    kind === "square" || kind === "rectangle" || kind === "progress-bar" ? kind : "circle";
  let marks = "";
  for (let i = 1; i <= 5; i++) marks += `<span class="mark${i <= level ? " on" : ""}"></span>`;
  return `<div class="level level-${shape}" role="img" aria-label="${level} of 5">${marks}</div>`;
}

const keywordsLine = (rec: Rec): string => line(strings(rec, "keywords").join(", "), "small");

type ItemRenderer = (ctx: RenderContext, rec: Rec) => string;

const ITEM_RENDERERS: Record<SectionType | "summary", ItemRenderer> = {
  summary: (_ctx, r) => rich(str(r, "content")),

  profiles: (ctx, r) => {
    const site = isRec(r.website) ? r.website : {};
    const url = safeUrl(str(site, "url"));
    const label = str(r, "username") || str(site, "label") || (url ? prettyUrl(url) : "");
    const link = url && label ? `<div class="link">${anchor(url, label)}</div>` : line(label);
    const network = str(r, "network");
    const mark = brandIcon(ctx, network, url) || (url ? icon(ctx, "link") : "");
    const name = bold(network);
    return `${row(mark && name ? `<span class="brand">${mark}${name}</span>` : name, "")}${link}`;
  },

  experience: (_ctx, r) => {
    const roles = Array.isArray(r.roles) ? r.roles.filter(isRec) : [];
    const position = str(r, "position");
    // Without a title of its own (several roles), the overall period reads as the subtitle.
    const head =
      row(bold(str(r, "company")), text(str(r, "location"))) +
      (position ? row(text(position), text(str(r, "period"))) : line(str(r, "period"))) +
      websiteLine(r);
    const body = rich(str(r, "description"));
    if (roles.length === 0) return head + body;
    const list = roles
      .map((role) => {
        const position = str(role, "position");
        const title = position ? `<span class="role-title">${text(position)}</span>` : "";
        const inner = row(title, text(str(role, "period"))) + rich(str(role, "description"));
        return inner ? `<div class="role">${inner}</div>` : "";
      })
      .join("");
    return `${head}${body}${list ? `<div class="roles">${list}</div>` : ""}`;
  },

  education: (_ctx, r) =>
    row(bold(str(r, "school")), text(str(r, "degree"))) +
    row(text(str(r, "area")), text(str(r, "period"))) +
    row(text(str(r, "grade")), text(str(r, "location"))) +
    websiteLine(r) +
    rich(str(r, "description")),

  projects: (_ctx, r) =>
    row(bold(str(r, "name")), text(str(r, "period"))) +
    websiteLine(r) +
    rich(str(r, "description")),

  skills: (ctx, r) =>
    row(bold(str(r, "name")), "") +
    line(str(r, "proficiency")) +
    levelMarks(ctx, r) +
    keywordsLine(r),

  languages: (ctx, r) =>
    row(bold(str(r, "language")), "") + line(str(r, "fluency")) + levelMarks(ctx, r),

  interests: (_ctx, r) => row(bold(str(r, "name")), "") + keywordsLine(r),

  awards: (_ctx, r) =>
    row(bold(str(r, "title")), text(str(r, "date"))) +
    line(str(r, "awarder")) +
    websiteLine(r) +
    rich(str(r, "description")),

  certifications: (_ctx, r) =>
    row(bold(str(r, "title")), text(str(r, "date"))) +
    line(str(r, "issuer")) +
    websiteLine(r) +
    rich(str(r, "description")),

  publications: (_ctx, r) =>
    row(bold(str(r, "title")), text(str(r, "date"))) +
    line(str(r, "publisher")) +
    websiteLine(r) +
    rich(str(r, "description")),

  volunteer: (_ctx, r) =>
    row(bold(str(r, "organization")), text(str(r, "period"))) +
    line(str(r, "location")) +
    websiteLine(r) +
    rich(str(r, "description")),

  references: (_ctx, r) =>
    row(bold(str(r, "name")), "") +
    line(str(r, "position")) +
    line(str(r, "phone")) +
    websiteLine(r) +
    rich(str(r, "description")),
};

/** Items that are short enough to keep whole on one printed page. */
const COMPACT = new Set<string>([
  "profiles",
  "skills",
  "languages",
  "interests",
  "awards",
  "certifications",
  "publications",
  "references",
]);

const isSectionType = (id: string): id is SectionType =>
  (SECTION_TYPES as readonly string[]).includes(id);

function sectionHtml(
  ctx: RenderContext,
  type: SectionType | "summary",
  title: string,
  columns: unknown,
  items: readonly unknown[],
): string {
  const render = ITEM_RENDERERS[type];
  const cls = `item${COMPACT.has(type) ? " compact" : ""}`;
  const rendered: string[] = [];
  for (const item of items) {
    if (!isRec(item) || item.hidden === true) continue;
    const inner = render(ctx, item);
    if (inner) rendered.push(`<div class="${cls}">${inner}</div>`);
  }
  if (rendered.length === 0) return "";
  const cols = Math.round(safeNumber(columns, 1, 1, 6));
  const heading = title.trim() || defaultSectionTitles[type];
  return `<section class="section section-${type}"><h2 class="section-title">${escapeHtml(heading)}</h2><div class="items cols-${cols}">${rendered.join("")}</div></section>`;
}

/**
 * One section by its layout ID: "summary", a built-in section type, or a custom section's ID.
 * Returns "" for hidden, empty and unknown sections.
 */
export function renderSection(ctx: RenderContext, id: string): string {
  const { data } = ctx;
  if (id === "summary") {
    const { summary } = data;
    if (summary.hidden) return "";
    return sectionHtml(ctx, "summary", summary.title, summary.columns, [
      { content: summary.content },
    ]);
  }
  if (isSectionType(id)) {
    const section = data.sections[id];
    if (!section || section.hidden) return "";
    return sectionHtml(ctx, id, section.title, section.columns, section.items);
  }
  const custom = data.customSections.find((section) => section.id === id);
  if (!custom || custom.hidden) return "";
  if (custom.type !== "summary" && !isSectionType(custom.type)) return "";
  return sectionHtml(ctx, custom.type, custom.title, custom.columns, custom.items);
}

export function renderSections(ctx: RenderContext, ids: readonly string[]): string {
  return ids.map((id) => renderSection(ctx, id)).join("");
}

// --- stylesheet ------------------------------------------------------------------------------

/** Rules for the paper itself; these apply when printing and, in print mode, on screen too. */
function printCss(ctx: RenderContext): string {
  const { paper, marginY } = ctx;
  // The vertical margin moves from the sheet's padding to the @page margin so that content which
  // runs past one sheet keeps its top and bottom margin on every printed page.
  return `
html,body{background:${ctx.colors.background}}
body{padding:0;min-width:0}
.page{margin:0;box-shadow:none;padding-top:0;padding-bottom:0;min-height:calc(${paper.height} - ${pt(marginY * 2)} - 1px)}`;
}

export function baseCss(ctx: RenderContext, mode: RenderMode): string {
  const { colors, paper, marginX, marginY, gapX, gapY, body, heading } = ctx;
  const columnGap = Math.max(gapX, 8);
  const pageRule = (margin: string) =>
    `@page{size:${paper.width} ${paper.height};margin:${margin}}`;

  const common = `
*,*::before,*::after{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact;-webkit-text-size-adjust:100%;text-size-adjust:100%}
html,body{margin:0;padding:0}
.page{position:relative;display:flex;flex-direction:column;width:${paper.width};min-height:${paper.height};padding:${pt(marginY)} ${pt(marginX)};background:${colors.background};color:${colors.text};font-family:${fontStack(body.family)};font-size:${pt(body.size)};font-weight:400;line-height:${body.lineHeight};overflow-wrap:break-word;break-after:page}
.page:last-child{break-after:auto}
.page h1,.page h2,.page h3,.page h4,.page p,.page ul,.page ol,.page blockquote{margin:0}
.page a{color:inherit;text-decoration:${ctx.hideLinkUnderline ? "none" : "underline"};text-decoration-thickness:.06em;text-underline-offset:.16em}
.page strong,.page b{font-weight:600}
.icon{flex:none;width:1em;height:1em;color:${colors.primary}}
.picture{display:block;flex:none;width:${pt(ctx.picture?.width ?? 0)};height:${pt(ctx.picture?.height ?? 0)};border-radius:${pt(ctx.picture?.radius ?? 0)};object-fit:cover}
.identity{display:flex;flex-direction:column;row-gap:${pt(gapY * 0.25)}}
.name{font-family:${fontStack(heading.family)};font-size:${pt(heading.size * 1.5)};font-weight:600;line-height:1.2}
.contacts{display:flex;flex-wrap:wrap;column-gap:${pt(Math.max(gapX, 10))};row-gap:${pt(gapY * 0.125)}}
.contact{display:inline-flex;align-items:center;column-gap:${pt(Math.max(gapX / 3, 3))}}
.contact a{text-decoration:none}
.brand{display:inline-flex;align-items:center;column-gap:${pt(Math.max(gapX / 3, 3))}}
.columns{display:grid;flex:1;grid-template-columns:${ctx.sidebarWidth}% minmax(0,1fr);column-gap:${pt(marginX)}}
.sidebar{grid-column:1;grid-row:1;min-width:0}
.main{grid-column:2;grid-row:1;min-width:0}
.sections{display:flex;flex-direction:column;row-gap:${pt(marginY)}}
.section{display:flex;flex-direction:column;row-gap:${pt(gapY * 0.25)};min-width:0}
.section-title{font-family:${fontStack(heading.family)};font-size:${pt(heading.size)};font-weight:500;line-height:${heading.lineHeight};break-after:avoid;break-inside:avoid}
.items{display:grid;grid-template-columns:minmax(0,1fr);column-gap:${pt(columnGap)};row-gap:${pt(gapY)}}
${[2, 3, 4, 5, 6].map((n) => `.items.cols-${n}{grid-template-columns:repeat(${n},minmax(0,1fr))}`).join("\n")}
.item{display:flex;flex-direction:column;row-gap:${pt(gapY * 0.125)};min-width:0}
.item.compact,.role>.row{break-inside:avoid}
.row{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;column-gap:${pt(columnGap)};break-inside:avoid;break-after:avoid}
.row>.start{min-width:0}
.row>.end{min-width:0;margin-left:auto;text-align:right}
.small{font-size:.875em}
.roles{display:flex;flex-direction:column;row-gap:${pt(gapY * 0.5)};margin-top:${pt(gapY * 0.25)}}
.role{display:flex;flex-direction:column;row-gap:${pt(gapY * 0.125)}}
.role-title{font-weight:500}
.rich{orphans:2;widows:2}
.rich>*+*,.rich li+li{margin-top:${pt(gapY * 0.5)}}
.rich ul,.rich ol{padding-left:1.5em}
.rich li{padding-left:.1em;break-inside:avoid}
.rich li>ul,.rich li>ol{margin-top:${pt(gapY * 0.5)}}
.rich h1,.rich h2,.rich h3,.rich h4{font-size:1em;font-weight:600;line-height:inherit;break-after:avoid}
.rich h1{font-size:1.2em}
.rich h2{font-size:1.1em}
.rich blockquote{padding-left:.8em;border-left:1.5pt solid ${colors.primary}}
.rich code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.9em}
.rich mark{padding:0 .1em;background:rgba(250,204,21,.4);color:inherit}
.level{display:flex;align-items:center;column-gap:${pt(Math.max(gapX / 3, 2))};margin:2pt 0 1pt}
.mark{flex:none;width:.8em;height:.8em;border:.75pt solid ${colors.primary}}
.mark.on{background:${colors.primary}}
.level-circle .mark{border-radius:50%}
.level-rectangle .mark{width:16pt}
.level-progress-bar{column-gap:0}
.level-progress-bar .mark{flex:1 1 0;width:auto}
.level-progress-bar .mark+.mark{border-left:0}`;

  const screen = `
body{min-width:fit-content;padding:24px;background:#e5e7eb}
.page{margin:0 auto 24px;box-shadow:0 1px 2px rgba(15,23,42,.12),0 12px 32px rgba(15,23,42,.14)}
.page:last-child{margin-bottom:0}`;

  const margin = `${pt(marginY)} 0`;
  if (mode === "print") return `${pageRule(margin)}${common}${printCss(ctx)}`;
  return `${pageRule(margin)}${common}${screen}\n@media print{${printCss(ctx)}\n}`;
}
