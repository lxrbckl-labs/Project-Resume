// Pikachu: a rebuild of Reactive Resume's template of the same name (MIT, see docs/LICENSE-reactive-resume.txt).
import {
  contactsHtml,
  identityHtml,
  type PageParts,
  pictureHtml,
  pt,
  type RenderContext,
  type TemplateRenderer,
} from "./shared.js";

function headerBox(ctx: RenderContext): string {
  const identity = identityHtml(ctx);
  const contacts = contactsHtml(ctx);
  if (!identity && !contacts) return "";
  return `<header class="header${identity && contacts ? " divided" : ""}">${identity}${contacts}</header>`;
}

export const pikachu: TemplateRenderer = {
  css(ctx) {
    const { colors, marginX, marginY, gapX, gapY } = ctx;
    // The box takes the picture's corner radius, as upstream; a square picture still gets soft corners.
    const radius = ctx.picture && ctx.picture.radius > 0 ? Math.min(ctx.picture.radius, 24) : 4;
    return `
.tpl-pikachu .sidebar{display:flex;flex-direction:column;row-gap:${pt(marginY)}}
.tpl-pikachu .main{display:flex;flex-direction:column;row-gap:${pt(marginY)}}
.tpl-pikachu .header-row{display:flex;align-items:center;column-gap:${pt(Math.max(gapX, 12))}}
.tpl-pikachu .header-row .header{flex:1}
.tpl-pikachu .header{display:flex;flex:none;flex-direction:column;row-gap:${pt(gapY * 0.5)};min-width:0;padding:${pt(marginY)} ${pt(marginX)};border-radius:${pt(radius)};background:${colors.primary};color:${colors.background}}
.tpl-pikachu .header.divided .identity{padding-bottom:${pt(gapY * 0.5)};border-bottom:1pt solid ${colors.background}}
.tpl-pikachu .header .icon{color:${colors.background}}
.tpl-pikachu .section-title{border-bottom:1pt solid ${colors.primary};color:${colors.primary}}`;
  },

  page(ctx: RenderContext, parts: PageParts) {
    const twoColumns = parts.sidebar !== "";
    const picture = parts.first ? pictureHtml(ctx) : "";
    const box = parts.first ? headerBox(ctx) : "";
    // With a sidebar the picture tops it; without one it sits beside the header box.
    const top = twoColumns
      ? box
      : picture || box
        ? `<div class="header-row">${picture}${box}</div>`
        : "";
    const main = `<main class="main">${top}${
      parts.main ? `<div class="sections">${parts.main}</div>` : ""
    }</main>`;
    const body = twoColumns
      ? // Main first in the document, drawn on the right: see azurill.ts.
        `<div class="columns">${main}<aside class="sidebar">${picture}<div class="sections">${parts.sidebar}</div></aside></div>`
      : main;
    return `<div class="page tpl-pikachu">${body}</div>`;
  },
};
