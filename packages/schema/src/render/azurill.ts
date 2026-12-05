// Azurill: a rebuild of Reactive Resume's template of the same name (MIT, see docs/LICENSE-reactive-resume.txt).
import {
  contactsHtml,
  identityHtml,
  type PageParts,
  pictureHtml,
  pt,
  type RenderContext,
  type TemplateRenderer,
} from "./shared.js";

/** Timeline geometry in points: the rail sits in a 16pt gutter left of the main column's items. */
const RAIL_X = 7.5;
const DOT = 9;

function header(ctx: RenderContext): string {
  const inner = pictureHtml(ctx) + identityHtml(ctx) + contactsHtml(ctx);
  return inner ? `<header class="header">${inner}</header>` : "";
}

export const azurill: TemplateRenderer = {
  css(ctx) {
    const { colors, marginY, gapX, gapY, body } = ctx;
    const indent = 16 - RAIL_X - 1 + Math.max(gapX / 2, 4);
    // Centre the dot on the first line of the item, a touch low as in the original.
    const dotTop = (body.size * body.lineHeight - DOT) / 2 + 0.5;
    // The dot is a background on the item, not a positioned box: positioned boxes are painted
    // after everything else, which puts their text out of reading order in the PDF.
    const shift = indent + 0.5 + DOT / 2;
    return `
.tpl-azurill{row-gap:${pt(marginY)}}
.tpl-azurill .header{display:flex;flex-direction:column;align-items:center;row-gap:${pt(gapY * 0.5)};text-align:center}
.tpl-azurill .header .picture{border-radius:50%}
.tpl-azurill .header .identity{align-items:center}
.tpl-azurill .header .contacts{justify-content:center}
.tpl-azurill .section-title{color:${colors.primary}}
.tpl-azurill .sidebar .row>.end{margin-left:0;text-align:left}
.tpl-azurill .main .items{margin-left:${pt(RAIL_X)};padding-left:${pt(indent)};border-left:1pt solid ${colors.primary}}
.tpl-azurill .main .item{margin-left:${pt(-shift)};padding-left:${pt(shift)};background:radial-gradient(circle closest-side,${colors.background} calc(100% - 1.2pt),${colors.primary} calc(100% - 1pt),${colors.primary} calc(100% - .15pt),transparent 100%) 0 ${pt(dotTop)}/${pt(DOT)} ${pt(DOT)} no-repeat}`;
  },

  page(ctx: RenderContext, parts: PageParts) {
    // The main column comes first in the document and is placed in the second grid column, so a parser reads summary and experience before the sidebar.
    const main = `<main class="main sections">${parts.main}</main>`;
    const body = parts.sidebar
      ? `<div class="columns">${main}<aside class="sidebar sections">${parts.sidebar}</aside></div>`
      : main;
    return `<div class="page tpl-azurill">${parts.first ? header(ctx) : ""}${body}</div>`;
  },
};
