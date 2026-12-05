/**
 * The resume renderer: one pure function from a resume document to HTML and CSS. It has no
 * dependencies and touches neither the DOM nor Node, so the editor preview (iframe srcdoc), the
 * public share page and the PDF export (headless Chromium) all draw the same thing.
 */
import type { ResumeData, Template } from "../resume.js";
import { azurill } from "./azurill.js";
import { onyx } from "./onyx.js";
import { pikachu } from "./pikachu.js";
import { escapeHtml, fontFaceCss } from "./sanitize.js";
import {
  baseCss,
  createContext,
  type RenderMode,
  renderSections,
  type TemplateRenderer,
} from "./shared.js";

export { escapeHtml, FONT_SLUGS, sanitizeHtml } from "./sanitize.js";

export interface RenderOptions {
  /** "screen": pages as sheets on a grey backdrop. "print": pages only, for Chromium PDF export. */
  mode?: "screen" | "print";
  /** Title of the HTML document. */
  title?: string;
}

export interface RenderedResume {
  /** The stylesheet for the pages (and, in screen mode, the backdrop). */
  css: string;
  /** One `.page` element per layout page. */
  html: string;
  /** @font-face rules for the fonts the pages use, served by the app at /fonts. */
  fontsCss: string;
}

const TEMPLATES: Record<Template, TemplateRenderer> = { onyx, azurill, pikachu };

/** The pages and their stylesheet, for embedding in a document of your own. */
export function renderResumeBody(data: ResumeData, options: RenderOptions = {}): RenderedResume {
  const mode: RenderMode = options.mode === "print" ? "print" : "screen";
  const ctx = createContext(data);
  const template = TEMPLATES[data.metadata.template] ?? onyx;

  const pages = data.metadata.layout.pages.map((page, index) =>
    template.page(ctx, {
      first: index === 0,
      main: renderSections(ctx, page.main),
      sidebar: page.fullWidth ? "" : renderSections(ctx, page.sidebar),
    }),
  );

  return {
    css: baseCss(ctx, mode) + template.css(ctx),
    html: pages.join(""),
    fontsCss: fontFaceCss([ctx.body.family, ctx.heading.family]),
  };
}

/** A complete HTML document for a resume. It contains no script. */
export function renderResumeHtml(data: ResumeData, options: RenderOptions = {}): string {
  const { css, html, fontsCss } = renderResumeBody(data, options);
  const title = options.title ?? (data.basics.name.trim() || "Resume");
  // Defence in depth for the share page: even if markup slipped through, nothing could run.
  const csp =
    "default-src 'none'; img-src data: http: https:; style-src 'unsafe-inline'; font-src 'self' http: https:";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<title>${escapeHtml(title)}</title>
<style>${fontsCss}
${css}
</style>
</head>
<body>
${html}
</body>
</html>
`;
}
