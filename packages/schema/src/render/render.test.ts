import { describe, expect, it } from "vitest";
import { defaultResumeData, parseResumeData, TEMPLATES } from "../resume.js";
import { sampleResumeData } from "../sample.js";
import { BRAND_ICONS } from "./brand-icons.js";
import { renderResumeBody, renderResumeHtml, sanitizeHtml } from "./index.js";

const profile = (id: string) => ({
  id,
  hidden: false,
  network: "",
  username: "",
  website: { url: "", label: "" },
});

describe("renderResumeHtml", () => {
  it("renders a full document with the name in every template", () => {
    for (const template of TEMPLATES) {
      const data = sampleResumeData();
      data.metadata.template = template;
      const html = renderResumeHtml(data);
      expect(html.startsWith("<!doctype html>")).toBe(true);
      expect(html).toContain("</html>");
      expect(html).toContain(`tpl-${template}`);
      expect(html).toContain("Jordan Ellery");
      expect(html).toContain("Harborline Logistics");
      expect(html).toContain("/fonts/inter/inter-latin-400-normal.woff2");
      expect(html).not.toContain("fonts.googleapis.com");
      expect(html).not.toMatch(/<script/i);
    }
  });

  it("keeps the sample valid against the schema", () => {
    expect(() => parseResumeData(sampleResumeData())).not.toThrow();
  });

  it("renders an empty resume and one page element per layout page", () => {
    const data = defaultResumeData();
    data.metadata.layout.pages.push({ fullWidth: true, main: ["skills"], sidebar: [] });
    for (const template of TEMPLATES) {
      data.metadata.template = template;
      const { html } = renderResumeBody(data);
      expect(html.match(/class="page /g)).toHaveLength(2);
      expect(html).not.toContain("<section");
    }
  });

  it("uses the paper size and the screen or print chrome", () => {
    const data = sampleResumeData();
    const screen = renderResumeHtml(data, { mode: "screen", title: "A <b> title" });
    expect(screen).toContain("@page{size:8.5in 11in");
    expect(screen).toContain("box-shadow");
    expect(screen).toContain("<title>A &lt;b&gt; title</title>");
    data.metadata.page.format = "a4";
    const print = renderResumeHtml(data, { mode: "print" });
    expect(print).toContain("@page{size:210mm 297mm");
    expect(print).toContain("print-color-adjust:exact");
    expect(print).not.toContain("#e5e7eb");
  });

  it("leaves out hidden sections, hidden items, unknown IDs and empty sections", () => {
    const data = sampleResumeData();
    data.sections.projects.hidden = true;
    const hiddenItem = data.sections.experience.items[1];
    if (!hiddenItem) throw new Error("sample has no second experience item");
    hiddenItem.hidden = true;
    data.summary.content = "<p> </p>";
    data.sections.languages.items = [];
    data.metadata.layout.pages[0]?.main.push("no-such-section");
    const html = renderResumeHtml(data);
    expect(html).not.toContain("Tidewater");
    expect(html).not.toContain("section-projects");
    expect(html).not.toContain("Brightwell Health");
    expect(html).toContain("Fieldnote Studio");
    expect(html).not.toContain("section-summary");
    expect(html).not.toContain("section-languages");
  });

  it("renders custom sections, section titles, columns and level marks", () => {
    const data = sampleResumeData();
    data.sections.skills.title = "Toolbox";
    data.sections.skills.columns = 3;
    const skill = data.sections.skills.items[0];
    if (!skill) throw new Error("sample has no skill");
    skill.level = 3;
    data.customSections.push({
      id: "custom-talks",
      type: "awards",
      title: "Talks",
      columns: 1,
      hidden: false,
      items: [{ id: "t1", hidden: false, title: "Queues without tears", awarder: "KC Dev Fest" }],
    });
    data.metadata.layout.pages[0]?.main.push("custom-talks");
    const html = renderResumeHtml(data);
    expect(html).toContain(">Toolbox<");
    expect(html).toContain("items cols-3");
    expect(html.match(/class="mark on"/g)).toHaveLength(3);
    expect(html).toContain(">Talks<");
    expect(html).toContain("Queues without tears");
  });

  it("puts sidebar sections in the page only when the page is not full width", () => {
    const data = sampleResumeData();
    const page = data.metadata.layout.pages[0];
    if (!page) throw new Error("sample has no page");
    expect(renderResumeHtml(data)).toContain('<aside class="sidebar');
    page.fullWidth = true;
    const html = renderResumeHtml(data);
    expect(html).not.toContain("<aside");
    expect(html).not.toContain("section-skills");
  });
});

describe("untrusted content", () => {
  it("never lets script or event handlers from a description through", () => {
    const data = sampleResumeData();
    const item = data.sections.experience.items[0];
    if (!item) throw new Error("sample has no experience");
    item.description =
      '<p onclick="steal()">Fine <strong>text</strong></p><script>alert("x")</script><img src=x onerror=alert(1)><iframe src="https://evil.example"></iframe><style>body{display:none}</style><svg onload=alert(2)><circle/></svg><p>after';
    data.summary.content =
      "<SCRIPT SRC=//evil.example/x.js></SCRIPT><p>Summary stays</p><img src=x onerror=alert(3)";
    for (const template of TEMPLATES) {
      data.metadata.template = template;
      const html = renderResumeHtml(data);
      expect(html).not.toMatch(/<script/i);
      expect(html).not.toMatch(/onerror\s*=/i);
      expect(html).not.toMatch(/onclick|onload/i);
      expect(html).not.toMatch(/<iframe|<img src=x|<svg onload/i);
      expect(html).not.toContain("alert(");
      expect(html).not.toContain("display:none");
      expect(html).toContain("<p>Fine <strong>text</strong></p>");
      expect(html).toContain("<p>after</p>");
      expect(html).toContain("Summary stays");
    }
  });

  it("drops javascript: links and keeps safe ones", () => {
    const html = sanitizeHtml(
      '<a href="javascript:alert(1)">one</a> <a href="JaVa&#x09;script:alert(1)">two</a> <a href="&#106;avascript:alert(1)">three</a> <a href="data:text/html,x">four</a> <a href="https://example.com/?a=1&amp;b=2" onclick="x()">five</a> <a href=mailto:a@example.com>six</a>',
    );
    expect(html).not.toMatch(/javascript/i);
    expect(html).not.toContain("data:text");
    expect(html).not.toContain("onclick");
    expect(html).toContain("<a>one</a>");
    expect(html).toContain(
      '<a href="https://example.com/?a=1&amp;b=2" rel="noopener noreferrer" target="_blank">five</a>',
    );
    expect(html).toContain('<a href="mailto:a@example.com"');

    const data = sampleResumeData();
    data.summary.content = '<p><a href="javascript:alert(1)">click</a></p>';
    data.basics.website = { url: "javascript:alert(1)", label: "site" };
    data.picture = {
      hidden: false,
      url: "javascript:alert(1)",
      size: 80,
      aspectRatio: 1,
      borderRadius: 0,
    };
    const doc = renderResumeHtml(data);
    expect(doc).not.toMatch(/javascript:/i);
    expect(doc).not.toContain("<img");
    expect(doc).toContain("click");
  });

  it("keeps the sanitised output balanced and inert", () => {
    expect(sanitizeHtml("<ul><li>a<li>b</ul></div></section><p>c")).toBe(
      "<ul><li>a<li>b</li></li></ul><p>c</p>",
    );
    expect(sanitizeHtml("1 < 2 & 3 > 2 &amp; &copy;")).toBe("1 &lt; 2 &amp; 3 &gt; 2 &amp; &copy;");
    expect(sanitizeHtml("<!-- c --><b>x</b><unknown a='1'>kept</unknown><br/>")).toBe(
      "<b>x</b>kept<br>",
    );
    expect(sanitizeHtml("text <img src=x onerror=alert(1)")).toBe("text ");
  });

  it("escapes plain-text fields", () => {
    const data = sampleResumeData();
    data.basics.name = '<img src=x onerror="alert(1)">Jo';
    data.basics.email = 'a@example.com"><script>alert(1)</script>';
    data.sections.skills.items[0]?.keywords.push("</div><script>x</script>");
    data.sections.skills.title = "<b>Skills</b>";
    const html = renderResumeHtml(data);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;Jo");
    expect(html).toContain("&lt;b&gt;Skills&lt;/b&gt;");
  });

  it("does not emit a malicious colour, font or number", () => {
    const data = sampleResumeData();
    data.metadata.colors.primary = "red;}</style><script>alert(1)</script>";
    data.metadata.colors.text = "rgba(0,0,0,1);background:url(https://evil.example/x)";
    data.metadata.colors.background = "expression(alert(1))";
    data.metadata.typography.body.fontFamily = 'Inter";}</style><script>alert(1)</script>';
    data.metadata.typography.heading.fontFamily = "Comic Sans MS";
    (data.metadata.page as { marginX: unknown }).marginX = "1pt}</style><script>alert(1)</script>";
    (data.metadata.layout as { sidebarWidth: unknown }).sidebarWidth = "30%;x:y";
    for (const template of TEMPLATES) {
      data.metadata.template = template;
      const html = renderResumeHtml(data);
      expect(html).not.toMatch(/<script/i);
      expect(html).not.toContain("evil.example");
      expect(html).not.toContain("expression(");
      expect(html).not.toContain("red;}");
      expect(html).not.toContain("Comic Sans");
      expect(html).not.toContain("x:y");
      expect(html.match(/<\/style>/g)).toHaveLength(1);
      expect(html).toContain("rgba(220, 38, 38, 1)");
    }
  });

  it("accepts only safe picture URLs", () => {
    const data = sampleResumeData();
    data.picture = {
      hidden: false,
      url: "/uploads/me.png",
      size: 80,
      aspectRatio: 1,
      borderRadius: 8,
    };
    expect(renderResumeHtml(data)).toContain('<img class="picture" src="/uploads/me.png"');
    data.picture.url = "data:image/png;base64,iVBORw0KGgo=";
    expect(renderResumeHtml(data)).toContain('src="data:image/png;base64,iVBORw0KGgo="');
    data.picture.url = "//evil.example/x.png";
    expect(renderResumeHtml(data)).not.toContain("<img");
    data.picture.url = 'https://example.com/a.png" onerror="alert(1)';
    expect(renderResumeHtml(data)).not.toMatch(/onerror="/);
    data.picture.url = "https://example.com/a.png";
    data.picture.hidden = true;
    expect(renderResumeHtml(data)).not.toContain("<img");
  });

  it("draws a site's logo beside a profile and beside a link to that site", () => {
    const logo = (id: string) => `d="${BRAND_ICONS[id]?.d.slice(0, 24)}`;
    const data = sampleResumeData();
    data.sections.profiles.items = [
      { ...profile("p1"), network: "GitHub", username: "jellery" },
      { ...profile("p2"), network: "Stack Overflow", username: "jellery" },
      // An unfamiliar name still gets the logo of the site it points at.
      {
        ...profile("p3"),
        network: "Code",
        website: { url: "https://www.gitlab.com/jellery", label: "" },
      },
      {
        ...profile("p4"),
        network: "My forum",
        website: { url: "https://forum.example", label: "" },
      },
    ];
    data.basics.website = { url: "https://jellery.github.io", label: "" };
    data.basics.customFields = [
      {
        id: "c1",
        icon: "link",
        text: "LinkedIn",
        link: "https://www.linkedin.com/in/jordan-ellery",
      },
      { id: "c2", icon: "phone", text: "Signal", link: "https://signal.me/#p/1" },
    ];
    const html = renderResumeHtml(data);
    for (const id of ["github", "stackoverflow", "gitlab", "linkedin"])
      expect(html, id).toContain(logo(id));
    // The header website is on github.io: twice with the GitHub profile.
    expect(html.split(logo("github")).length - 1).toBe(2);
    // An icon the user chose on purpose stays.
    expect(html).not.toContain(logo("signal"));

    data.metadata.page.hideIcons = true;
    expect(renderResumeHtml(data)).not.toContain("<svg");
  });
});
