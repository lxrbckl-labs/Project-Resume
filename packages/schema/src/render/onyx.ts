// Onyx: a rebuild of Reactive Resume's template of the same name (MIT, see docs/LICENSE-reactive-resume.txt).
import {
  contactsHtml,
  identityHtml,
  type PageParts,
  pictureHtml,
  pt,
  type RenderContext,
  type TemplateRenderer,
} from "./shared.js";

function header(ctx: RenderContext): string {
  const title = identityHtml(ctx) + contactsHtml(ctx);
  const picture = pictureHtml(ctx);
  if (!title && !picture) return "";
  return `<header class="header">${picture}${title ? `<div class="header-title">${title}</div>` : ""}</header>`;
}

export const onyx: TemplateRenderer = {
  css(ctx) {
    const { colors, marginY, gapX, gapY } = ctx;
    return `
.tpl-onyx{row-gap:${pt(marginY)}}
.tpl-onyx .header{display:flex;align-items:center;column-gap:${pt(Math.max(gapX, 12))};padding-bottom:${pt(marginY)};border-bottom:1pt solid ${colors.primary}}
.tpl-onyx .header-title{display:flex;flex:1;flex-direction:column;row-gap:${pt(gapY * 0.5)};min-width:0}`;
  },

  page(ctx: RenderContext, parts: PageParts) {
    // One column: the main sections, then the sidebar sections stacked under them.
    const sections = parts.main + parts.sidebar;
    return `<div class="page tpl-onyx">${parts.first ? header(ctx) : ""}${
      sections ? `<main class="sections">${sections}</main>` : ""
    }</div>`;
  },
};
