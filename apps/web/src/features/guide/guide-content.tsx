/**
 * The Guide's content as data. The page, the "On this page" list and the search all read this.
 *
 * Text may mark two things inline: `[[Name]]` is the name of something on screen (a button, a
 * field, a menu item) exactly as the app shows it, and `` `text` `` is something to type or a
 * technical name.
 */
import {
  BookOpenText,
  Bot,
  CircleHelp,
  Compass,
  Download,
  Eye,
  FileText,
  History,
  Keyboard,
  LayoutList,
  ListChecks,
  type LucideIcon,
  Palette,
  PencilLine,
  Rocket,
  ScrollText,
  Settings,
  Share2,
  Target,
} from "lucide-react";

export type GuideBlock =
  /** A paragraph. */
  | { type: "p"; text: string }
  /** Numbered steps, done in order. */
  | { type: "steps"; items: string[] }
  /** A plain list. */
  | { type: "list"; items: string[] }
  /** A callout: a tip worth knowing, or a note about a limit. */
  | { type: "tip"; text: string }
  | { type: "note"; text: string }
  /** Two columns: the name of a thing, and what it is or does. */
  | { type: "where"; rows: Array<{ label: string; text: string }> }
  /** Something to copy, shown in a fixed-width box. */
  | { type: "code"; text: string };

export interface GuideSubsection {
  id: string;
  title: string;
  blocks: GuideBlock[];
}

export interface GuideSection {
  id: string;
  title: string;
  icon: LucideIcon;
  subsections: GuideSubsection[];
}

const p = (text: string): GuideBlock => ({ type: "p", text });
const steps = (...items: string[]): GuideBlock => ({ type: "steps", items });
const list = (...items: string[]): GuideBlock => ({ type: "list", items });
const tip = (text: string): GuideBlock => ({ type: "tip", text });
const note = (text: string): GuideBlock => ({ type: "note", text });
const where = (...rows: Array<[label: string, text: string]>): GuideBlock => ({
  type: "where",
  rows: rows.map(([label, text]) => ({ label, text })),
});
const code = (text: string): GuideBlock => ({ type: "code", text });

export const GUIDE: GuideSection[] = [
  {
    id: "overview",
    title: "What Maiora is",
    icon: Compass,
    subsections: [
      {
        id: "overview-what",
        title: "What it does",
        blocks: [
          p(
            "Maiora is a resume builder that you host yourself. It is made for one person. You keep a knowledge base of facts about your career. Resumes are built from those facts, tailored to job postings, shared with private links and downloaded as PDFs.",
          ),
          p(
            "You can do all of this by hand. You can also connect an AI agent and let it do the building and tailoring while you review the result.",
          ),
        ],
      },
      {
        id: "overview-pieces",
        title: "How the pieces fit",
        blocks: [
          where(
            [
              "Knowledge base",
              "The facts: jobs, projects, achievements, documents. It is the only source for what a resume says.",
            ],
            [
              "Build instructions",
              "Your standing rules for how resumes are written, such as length and spelling.",
            ],
            [
              "Resumes",
              "A base resume, and copies tailored to the jobs you apply for. Each one opens in the editor.",
            ],
            [
              "Agents",
              "Claude Code, Codex or any other MCP client. An agent connects with a token and works on your resumes and knowledge base.",
            ],
            [
              "Share links and PDF",
              "How a resume leaves the app: a private link you name after the person who gets it, or a PDF file.",
            ],
            [
              "Activity and history",
              "A log of every change and who made it, and every saved version of each resume.",
            ],
          ),
        ],
      },
      {
        id: "overview-no-ai",
        title: "There is no AI inside",
        blocks: [
          p(
            "The app contains no AI. An agent runs on your own subscription and operates Maiora through its MCP address, with a token you create in [[Settings]]. See “Connecting an agent” below.",
          ),
          p(
            "Agents are told to use only what is in your knowledge base and never to invent facts. Every change an agent makes is recorded with its name, and you can undo it.",
          ),
        ],
      },
      {
        id: "overview-one-user",
        title: "One user, your server",
        blocks: [
          p(
            "Maiora has one account. Your resumes, knowledge base and uploaded pictures are stored on the server that runs it.",
          ),
        ],
      },
    ],
  },
  {
    id: "quick-start",
    title: "Quick start",
    icon: Rocket,
    subsections: [
      {
        id: "quick-start-agent",
        title: "With an agent",
        blocks: [
          steps(
            "Open [[Knowledge base]] and add what you have. Write entries, or upload old resumes, notes and project write-ups.",
            "Open [[Build instructions]] and add the rules you care about, for example “Keep it to one page”.",
            "Open [[Settings]]. Under [[Agent tokens]], select [[New token]]. Copy the command it shows and run it on the computer where your agent runs.",
            "Ask the agent to build a base resume from your knowledge base.",
            "Open the resume from [[Resumes]]. Read it in the editor and correct what you want.",
            "For a job you want, duplicate the base resume, add the job posting, and ask the agent to tailor it.",
            "Share it with a named link, or select [[Download PDF]].",
          ),
        ],
      },
      {
        id: "quick-start-by-hand",
        title: "By hand",
        blocks: [
          steps(
            "On [[Resumes]], select [[New Resume]].",
            "Give it a title and choose [[Empty]] for a blank page or [[Sample]] for example content.",
            "Select [[Create resume]]. The editor opens.",
            "Fill in the sections on the left. The preview in the middle updates as you type.",
            "Choose a template and adjust the design on the right.",
          ),
        ],
      },
      {
        id: "quick-start-tour",
        title: "See the main screens first",
        blocks: [
          tip(
            "The tour at the top of this page points at the main parts of the app one at a time. It takes about a minute.",
          ),
        ],
      },
    ],
  },
  {
    id: "resumes",
    title: "The Resumes page",
    icon: FileText,
    subsections: [
      {
        id: "resumes-page",
        title: "What the page shows",
        blocks: [
          p(
            "[[Resumes]] is the first screen after you sign in. From top to bottom it shows the activity heatmap, a bar with search, a filter and [[New Resume]], and one card for each resume.",
          ),
        ],
      },
      {
        id: "resumes-create",
        title: "Create a resume",
        blocks: [
          steps(
            "Select [[New Resume]].",
            "Type a [[Title]]. The title is only for you. It is not printed on the resume.",
            "Under [[Start from]], choose [[Empty]] (a blank page), [[Sample]] (example content) or [[Duplicate]] (a copy of a resume you choose).",
            "Add [[Tags]] if you want to group resumes.",
            "Select [[Create resume]]. The new resume opens in the editor.",
          ),
        ],
      },
      {
        id: "resumes-cards",
        title: "Resume cards",
        blocks: [
          p(
            "Each card shows the title, one line under it, a small picture of the resume, and up to three tags. The line under the title is the job the resume is tailored to. If it has no job posting, the line is the name and headline on the resume.",
          ),
          p("Select a card anywhere to open the resume in the editor."),
        ],
      },
      {
        id: "resumes-pin",
        title: "Pin a resume to the top",
        blocks: [
          p(
            "Point at a card. Two buttons appear at its top right: the “…” actions menu and, in the corner, the pin. Select the pin ([[Pin to top]]). Pinned resumes come first in the list, and their pin stays visible in the accent colour. Select the pin again to unpin.",
          ),
          p(
            "Within the pinned resumes, and within the rest, the one you edited most recently comes first.",
          ),
          note(
            "On a touch screen there is no pointer to hover with, so both buttons are always shown.",
          ),
        ],
      },
      {
        id: "resumes-actions",
        title: "Card actions",
        blocks: [
          p("Point at a card and select the “…” button to open its actions."),
          where(
            ["Open", "Opens the resume in the editor."],
            ["Rename", "Changes the title."],
            ["Edit tags", "Adds or removes tags."],
            ["Duplicate", "Makes a copy with “(copy)” after the title and the same tags."],
            ["Move to trash", "Puts the resume in the trash. You can restore it."],
          ),
        ],
      },
      {
        id: "resumes-search",
        title: "Search and filter",
        blocks: [
          p(
            "Type in [[Search resumes]] to narrow the list. The filter next to it has four views, and one more for each tag in use.",
          ),
          where(
            ["All resumes", "Everything that is not in the trash."],
            ["Base resumes", "Resumes with no job posting."],
            ["Tailored to a job", "Resumes that have a job posting."],
            ["Trash", "Resumes you moved to the trash."],
            ["Tags", "Resumes with the tag you pick."],
          ),
          p(
            "When nothing matches, select [[Clear the search and filter]] to see the whole list again.",
          ),
        ],
      },
      {
        id: "resumes-trash",
        title: "Trash, restore and delete",
        blocks: [
          p(
            "[[Move to trash]] takes a resume out of the list. A notification confirms it and offers [[Undo]].",
          ),
          p(
            "To see the trash, choose [[Trash]] in the filter. A resume in the trash has two actions: [[Restore]] puts it back, and [[Delete forever]] removes it.",
          ),
          p(
            "A resume in the trash cannot be edited. If you open it, the editor shows it as read only with a [[Restore]] button. Its share links stop working while it is in the trash.",
          ),
          p(
            "The trash clears itself. A resume that has been in the trash for 30 days is deleted for good. You can shorten this in [[Settings]] under [[Trash]], with [[Clear the trash after]].",
          ),
          note(
            "[[Delete forever]] removes the resume, its history and its share links. This cannot be undone.",
          ),
        ],
      },
      {
        id: "resumes-heatmap",
        title: "The activity heatmap",
        blocks: [
          p(
            "The card above the list shows how often your shared resumes were viewed. It shows one week at a time, with one rectangle for each day. A stronger colour means more views that day.",
          ),
          list(
            "The number at the top left is the total for the week.",
            "The two arrows move to the previous or the next week.",
            "Select a day to list its views under [[My Activity]]. Each row names the share link that was used and the resume it belongs to. Point at a row for a button that opens that resume.",
          ),
          p(
            "The heatmap appears once you have made a share link. You can hide it in [[Settings]] under [[Dashboard]].",
          ),
        ],
      },
    ],
  },
  {
    id: "editor",
    title: "The editor",
    icon: PencilLine,
    subsections: [
      {
        id: "editor-layout",
        title: "Three panes",
        blocks: [
          p(
            "The editor fills the window. The left pane holds what the resume says. The middle shows a live preview. The right pane holds the design and the tools around the resume: job posting, instructions, sharing and history.",
          ),
          p(
            "On a narrow screen the three panes become tabs at the bottom: [[Content]], [[Preview]] and [[Design]].",
          ),
        ],
      },
      {
        id: "editor-top-bar",
        title: "The top bar",
        blocks: [
          where(
            ["Back arrow", "Returns to [[Resumes]]."],
            ["Saved-state icon", "Shows whether your changes are saved. Point at it to read it."],
            ["Title", "Select it to rename the resume or change its tags."],
            ["Undo arrow", "Undoes the last saved change."],
            ["History", "Jumps to the list of versions in the right pane."],
            ["Share", "Jumps to the share links in the right pane."],
            ["Download PDF", "Opens the resume as a PDF in a new tab."],
          ),
          p("On a narrow screen [[History]] and [[Share]] are under the [[More actions]] button."),
        ],
      },
      {
        id: "editor-saving",
        title: "Saving",
        blocks: [
          p(
            "There is no save button. The editor saves by itself a moment after you stop typing, and again when you leave the page.",
          ),
          where(
            ["Saved", "Everything is stored."],
            ["Saving…", "A change is on its way to the server."],
            [
              "Saving failed",
              "The server could not be reached or refused the change. Select [[Retry]].",
            ],
            ["Offline", "Your device has no connection. Select [[Retry]] when it is back."],
            ["Not saved", "The resume was changed elsewhere. See “Changes made elsewhere” below."],
            ["Read only", "The resume is in the trash."],
          ),
        ],
      },
      {
        id: "editor-undo",
        title: "Undo",
        blocks: [
          p(
            "The undo arrow in the top bar takes the resume back to the version before the current one. It works on saved changes, yours or an agent’s. If there is no earlier version, a notification says there is nothing to undo.",
          ),
          tip("To go back further than one step, use [[History]]."),
        ],
      },
      {
        id: "editor-rename",
        title: "Rename and tag",
        blocks: [
          p(
            "Select the title in the top bar. Change the [[Title]], add or remove [[Tags]], and select [[Save]]. On a wide screen the first three tags are shown next to the title.",
          ),
        ],
      },
      {
        id: "editor-conflict",
        title: "Changes made elsewhere",
        blocks: [
          p(
            "An agent can change a resume while you have it open. The editor checks for a newer version each time its window gets focus, and loads it if you have no unsaved changes.",
          ),
          p(
            "If the resume changed while you were typing, a banner says “This resume was changed elsewhere”. Your changes are no longer being saved. Select [[Load the latest version]] to continue. This discards your unsaved changes.",
          ),
        ],
      },
    ],
  },
  {
    id: "content",
    title: "Content: the left pane",
    icon: LayoutList,
    subsections: [
      {
        id: "content-rail",
        title: "The icon rail",
        blocks: [
          p(
            "The strip of icons beside the pane has one icon for each section. Select an icon to jump to that section. The icon of the section you are looking at is marked. The right pane has the same kind of rail.",
          ),
        ],
      },
      {
        id: "content-basics",
        title: "Basics",
        blocks: [
          p(
            "[[Basics]] holds [[Full name]], [[Headline]], [[Email]], [[Phone]], [[Location]] and [[Website]]. [[Link text]] is what the website shows as instead of its address.",
          ),
          p(
            "Under [[Custom fields]] you can add more contact lines. Each has an icon, a text and an optional link.",
          ),
        ],
      },
      {
        id: "content-picture",
        title: "Picture",
        blocks: [
          p(
            "Upload a PNG, JPEG or WebP file of up to 5 MB. [[Show the picture]] turns it on or off without removing it. You can set its [[Size]], its [[Aspect ratio]] (portrait, square, landscape or a ratio of your own) and its [[Corner radius]].",
          ),
        ],
      },
      {
        id: "content-summary",
        title: "Summary and formatted text",
        blocks: [
          p(
            "[[Summary]] is one block of formatted text. The same text box is used for descriptions inside items. Its toolbar has [[Bold]], [[Italic]], [[Underline]], [[Bullet list]], [[Numbered list]], [[Link]] and [[Clear formatting]].",
          ),
        ],
      },
      {
        id: "content-sections",
        title: "Sections and items",
        blocks: [
          p(
            "After the summary come the built-in sections: Profiles, Experience, Education, Projects, Skills, Languages, Interests, Awards, Certifications, Publications, Volunteering and References. Each section is a list of items.",
          ),
          where(
            ["Add an item", "Select the dashed [[Add]] button at the end of the section."],
            ["Edit an item", "Select the item. A dialog opens. Changes apply when you save it."],
            ["Reorder", "Drag the grip at the left of an item up or down."],
            [
              "Hide or show",
              "Select the eye. A hidden item stays in the editor but is not printed.",
            ],
            ["More", "The “…” button has [[Edit]], [[Duplicate]] and [[Delete]]."],
          ),
          p(
            "Deleting an item shows a notification with [[Undo]]. An experience item can hold several [[Roles]], for more than one position at the same company.",
          ),
        ],
      },
      {
        id: "content-section-options",
        title: "Section options",
        blocks: [
          p(
            "Select a section’s title to rename it. The “…” button next to the title has more options.",
          ),
          where(
            ["Rename", "Puts the cursor in the title."],
            ["Columns", "Lays the items out in one to six columns."],
            [
              "Hide section",
              "Keeps the section in the editor but leaves it off the resume. [[Show section]] brings it back.",
            ],
            [
              "Remove section",
              "Only on a custom section, which a resume may still have from an earlier version. Version history keeps the earlier state.",
            ],
          ),
        ],
      },
    ],
  },
  {
    id: "preview",
    title: "The preview",
    icon: Eye,
    subsections: [
      {
        id: "preview-live",
        title: "What it shows",
        blocks: [
          p(
            "The middle pane shows the resume at its true paper size. It updates as you type and as you change the design. What you see is what the PDF and the share link show.",
          ),
        ],
      },
      {
        id: "preview-zoom",
        title: "Zoom and page count",
        blocks: [
          p(
            "The small bar at the bottom of the preview has [[Zoom out]], the current zoom, [[Zoom in]] and [[Fit width]]. Select the percentage to pick a zoom level from a list. The bar also shows how many pages the resume has.",
          ),
          tip("Watch the page count while you edit. It tells you when a resume runs over."),
        ],
      },
    ],
  },
  {
    id: "design",
    title: "Templates, paper and design",
    icon: Palette,
    subsections: [
      {
        id: "design-template",
        title: "Template",
        blocks: [
          p("There are three templates. Select one in [[Template]] to switch. Your content stays."),
          where(
            ["Onyx", "One column, with the header across the top."],
            [
              "Azurill",
              "Two columns: a centred header, a left sidebar, and a timeline in the main column.",
            ],
            [
              "Pikachu",
              "Two columns: a left sidebar with the picture, and a coloured header box over the main column.",
            ],
          ),
        ],
      },
      {
        id: "design-layout",
        title: "Layout",
        blocks: [
          p(
            "[[Layout]] decides which section goes where. Each page has a [[Main]] column and a [[Sidebar]] column. Drag a section from one column or page to another.",
          ),
          list(
            "[[Full width]] gives a page one column instead of two.",
            "[[Add page]] adds an empty page. The bin on a page removes it and moves its sections to another page.",
            "[[Sidebar width]] sets how much of the page the sidebar takes, from 10 to 50 percent.",
          ),
          note(
            "With a one-column template the Sidebar sections follow the Main ones, and the sidebar width has no effect.",
          ),
        ],
      },
      {
        id: "design-typography",
        title: "Typography",
        blocks: [
          p(
            "[[Typography]] has two groups, [[Body]] and [[Headings]]. Each has a [[Font family]], a [[Size]] and a [[Line height]].",
          ),
        ],
      },
      {
        id: "design-colours",
        title: "Colours",
        blocks: [
          p(
            "[[Colours]] sets the [[Accent colour]], the [[Text colour]] and the [[Page colour]]. Pick one of the presets or choose your own.",
          ),
        ],
      },
      {
        id: "design-page",
        title: "Page and paper size",
        blocks: [
          where(
            ["Format", "The paper size: [[A4]] or [[Letter]] (US Letter)."],
            ["Side margin", "The space at the left and right edges."],
            ["Top and bottom margin", "The space at the top and bottom edges."],
            ["Gap between columns", "The space between the main column and the sidebar."],
            ["Gap between sections", "The space between one section and the next."],
            [
              "Skill and language levels",
              "How a level is drawn: hidden, circles, squares, rectangles or a progress bar.",
            ],
            ["Hide contact icons", "Leaves out the small icons next to contact lines."],
            ["Hide link underlines", "Shows links without an underline."],
          ),
        ],
      },
    ],
  },
  {
    id: "tailoring",
    title: "Tailoring to a job posting",
    icon: Target,
    subsections: [
      {
        id: "tailoring-workflow",
        title: "Base and tailored resumes",
        blocks: [
          p(
            "Keep one base resume with everything worth saying. For each job, duplicate it and tailor the copy. A resume with a job posting counts as tailored: its card shows the job, and the [[Tailored to a job]] filter lists it.",
          ),
        ],
      },
      {
        id: "tailoring-add",
        title: "Add the posting",
        blocks: [
          steps(
            "Open the resume and go to [[Job posting]] in the right pane.",
            "Paste the address of the posting into [[Link to the posting]].",
            "Select [[Fetch posting]]. The server reads the page and saves its text.",
          ),
          p(
            "The saved posting shows its title, company, link and text, and whether it was fetched or pasted.",
          ),
        ],
      },
      {
        id: "tailoring-paste",
        title: "If the page cannot be read",
        blocks: [
          p(
            "Some job sites cannot be read by the server. The panel then says why and asks for the text. You can also select [[Paste the text instead]] yourself.",
          ),
          steps(
            "Copy the job description from the site.",
            "Paste it into [[Text of the posting]].",
            "Fill in [[Job title (optional)]] and [[Company (optional)]] if you like.",
            "Select [[Save posting]].",
          ),
        ],
      },
      {
        id: "tailoring-agent",
        title: "Ask an agent to tailor it",
        blocks: [
          p(
            "Under the posting, the panel shows a prompt for your agent with the resume’s ID filled in. Select the copy button and paste it into the agent. It looks like this:",
          ),
          code(
            "Tailor resume res_… (“Title”) to its job posting, following my build instructions.",
          ),
          p(
            "The agent reads the posting, your knowledge base and your build instructions, and then edits the resume. When you return to the editor, the new version loads.",
          ),
        ],
      },
      {
        id: "tailoring-meaning",
        title: "What tailoring means",
        blocks: [
          p(
            "Agents are told that tailoring means choosing, ordering and wording true facts for the posting. It never means adding skills or experience you do not have. If the knowledge base has no entry for something, the agent should not write it.",
          ),
        ],
      },
      {
        id: "tailoring-change",
        title: "Replace or remove a posting",
        blocks: [
          p(
            "[[Replace]] lets you fetch or paste a different posting. [[Remove]] takes the posting off. The resume itself stays as it is, and it counts as a base resume again.",
          ),
        ],
      },
    ],
  },
  {
    id: "sharing",
    title: "Sharing and views",
    icon: Share2,
    subsections: [
      {
        id: "sharing-create",
        title: "Create a link",
        blocks: [
          steps(
            "Open the resume and go to [[Sharing]] in the right pane, or select [[Share]] in the top bar.",
            "Under [[New link]], type who the link is for, for example “Recruiter at Acme”.",
            "Select [[Create]]. The link is made and copied, ready to paste.",
          ),
          tip(
            "Make one link for each person or company. Their views are then counted separately, so you can tell who looked.",
          ),
        ],
      },
      {
        id: "sharing-visitor",
        title: "What the visitor sees",
        blocks: [
          p(
            "Anyone with the link can read the resume and download its PDF. They do not sign in. The page always shows the resume as it is saved now, so later edits are visible through the same link.",
          ),
          p("Shared pages ask search engines not to index them."),
        ],
      },
      {
        id: "sharing-manage",
        title: "Manage links",
        blocks: [
          p("Each link is one row with its name and four buttons."),
          where(
            ["Eye and number", "Views in the last 30 days. Select it to open the list of views."],
            ["Copy the link", "Copies the address."],
            ["Open the link in a new tab", "Shows what the visitor sees."],
            ["Revoke the link", "Turns the link off."],
          ),
        ],
      },
      {
        id: "sharing-views",
        title: "Who viewed it",
        blocks: [
          p(
            "The list of views shows when each view happened, the device, and where the visitor came from. It holds the newest 200 views.",
          ),
          list(
            "Programs that fetch a link to draw a preview card, such as messaging apps, are not counted.",
            "A second visit by the same visitor within 30 minutes is not counted again.",
            "Your own visits while you are signed in are not counted.",
          ),
          p("The heatmap on [[Resumes]] shows the same views by day, for all links together."),
        ],
      },
      {
        id: "sharing-revoke",
        title: "Revoke a link",
        blocks: [
          p(
            "[[Revoke the link]] stops the link at once for everyone who has it. This cannot be undone. You can make a new link afterwards. A revoked link stays in the list, greyed out, with its views.",
          ),
        ],
      },
      {
        id: "sharing-notes",
        title: "Notes",
        blocks: [
          p(
            "[[Notes]] under the links is a place to write who got the resume and what to follow up on. Only you and your agents see the notes. They never appear on the resume or on a shared page.",
          ),
        ],
      },
    ],
  },
  {
    id: "pdf",
    title: "Downloading a PDF",
    icon: Download,
    subsections: [
      {
        id: "pdf-download",
        title: "Download",
        blocks: [
          p(
            "Select [[Download PDF]] in the editor’s top bar. The PDF opens in a new tab. If you have unsaved changes, they are saved first so the file is up to date.",
          ),
        ],
      },
      {
        id: "pdf-paper",
        title: "Paper size and pages",
        blocks: [
          p(
            "The PDF uses the paper size set under [[Page]], [[Format]]: A4 or US Letter. It has the same pages as the preview.",
          ),
        ],
      },
      {
        id: "pdf-parsers",
        title: "Text that parsers can read",
        blocks: [
          p(
            "The PDF contains real, selectable text, not a picture of the page. Applicant tracking systems and other programs that parse resumes can read it.",
          ),
        ],
      },
      {
        id: "pdf-other",
        title: "Other ways to get the PDF",
        blocks: [
          list(
            "A shared page has its own [[Download PDF]] button for the visitor.",
            "An agent can ask for a download link. That link works for 15 minutes and needs no sign-in.",
          ),
        ],
      },
    ],
  },
  {
    id: "history",
    title: "History and restoring versions",
    icon: History,
    subsections: [
      {
        id: "history-kept",
        title: "What is kept",
        blocks: [
          p(
            "Every save adds a version. Your own quick edits within a few minutes are folded into one entry, so the list stays short. Each edit by an agent is one version.",
          ),
          p(
            "[[History]] in the right pane lists the versions, newest first. Each row shows the version number, a short summary, who made it and when. An agent’s versions carry the agent’s name. The current version is marked.",
          ),
        ],
      },
      {
        id: "history-look",
        title: "Look at a version",
        blocks: [
          p(
            "Select a row. A dialog shows that version as it looked. Nothing changes until you choose to restore it.",
          ),
        ],
      },
      {
        id: "history-restore",
        title: "Restore a version",
        blocks: [
          p(
            "In the dialog, select [[Restore this version]]. The resume gets a new version with that content. The versions in between stay in the list, so you can go forward again.",
          ),
        ],
      },
      {
        id: "history-undo",
        title: "Undo or restore",
        blocks: [
          p(
            "The undo arrow in the top bar goes back one version. [[History]] goes back to any version, and lets you look before you decide.",
          ),
        ],
      },
    ],
  },
  {
    id: "knowledge",
    title: "The knowledge base",
    icon: BookOpenText,
    subsections: [
      {
        id: "knowledge-what",
        title: "What it is for",
        blocks: [
          p(
            "The knowledge base holds everything about your work that a resume can draw on: jobs, projects, achievements, skills, documents. Agents build resumes from these entries and from nothing else. What is missing here cannot appear on a resume an agent writes.",
          ),
        ],
      },
      {
        id: "knowledge-entries",
        title: "Entries",
        blocks: [
          p("Select [[New entry]] to write one. An entry has these fields."),
          where(
            [
              "Title",
              "What the entry is about, for example “Staff engineer at Acme, 2021 to 2024”.",
            ],
            [
              "Kind",
              "Experience, Education, Project, Skill, Achievement, Certification, Profile, Document or Note.",
            ],
            ["Folder", "Where it lives. [[No folder]] is allowed."],
            ["Tags", "Words to find it by."],
            ["Content", "The facts, as plain text or Markdown."],
          ),
          p(
            "Select an entry in the list to edit it. Its “…” button has [[Edit]], [[Move to]] and [[Delete]]. Deleting an entry cannot be undone.",
          ),
        ],
      },
      {
        id: "knowledge-folders",
        title: "Folders",
        blocks: [
          p(
            "Folders are listed in the right sidebar on a wide screen, and above the entries on a narrow one. [[All entries]] shows everything. [[No folder]] shows entries that are not in a folder.",
          ),
          p(
            "Select [[New folder]] in the bar to make one. Point at a folder for its actions: [[New entry here]], [[New subfolder]], [[Rename]], [[Move to]] and [[Delete]].",
          ),
          note(
            "Deleting a folder also deletes the entries and subfolders inside it. This cannot be undone.",
          ),
        ],
      },
      {
        id: "knowledge-upload",
        title: "Upload files and folders",
        blocks: [
          p(
            "Select [[Upload]] and choose [[Files]] or [[A folder]]. You can also drop files or whole folders anywhere on the screen. They go into the folder you have open.",
          ),
          list(
            "Each file becomes one entry. Folders keep their structure.",
            "These kinds of file are read: text, Markdown, JSON, CSV, HTML, PDF and DOCX.",
            "A file can be up to 10 MB. One upload can hold up to 2,000 files.",
            "Hidden files, such as `.DS_Store`, are left out.",
            "A scanned PDF has no text to read, so it is skipped.",
          ),
          p(
            "When the upload ends, a report shows how many folders and entries were made, and lists every file that was left out with the reason.",
          ),
        ],
      },
      {
        id: "knowledge-search",
        title: "Search",
        blocks: [
          p(
            "The search box looks in titles, content and tags, across all folders. Each result shows the folder it is in.",
          ),
        ],
      },
      {
        id: "knowledge-good-entry",
        title: "What makes a good entry",
        blocks: [
          list(
            "One subject per entry: one job, one project, one award.",
            "Say what you did, with numbers where you have them.",
            "Include dates, names of employers and the tools you used.",
            "Write facts, not polished resume lines. The wording comes later, per resume.",
            "Keep entries up to date. When you tell an agent something new, it is asked to save it here as well.",
          ),
        ],
      },
    ],
  },
  {
    id: "instructions",
    title: "Build instructions",
    icon: ListChecks,
    subsections: [
      {
        id: "instructions-what",
        title: "What they are",
        blocks: [
          p(
            "Build instructions are standing rules. Agents read them before they build or change a resume, and are told to follow them. Write them as you would brief a person.",
          ),
          list(
            "“Never go over one page. Cut the oldest roles first.”",
            "“Use British spelling.”",
            "“Never mention salary.”",
          ),
        ],
      },
      {
        id: "instructions-add",
        title: "Add an instruction",
        blocks: [
          steps(
            "Open [[Build instructions]] and select [[New instruction]].",
            "Type a short [[Title]] and the [[Instruction]] itself.",
            "Under [[Applies to]], choose [[All resumes]] or one resume.",
            "Select [[Add instruction]].",
          ),
        ],
      },
      {
        id: "instructions-off",
        title: "Switch an instruction off",
        blocks: [
          p(
            "Each instruction has a switch. Agents skip an instruction that is switched off. Use this to pause a rule without deleting it.",
          ),
          p(
            "The “…” button on an instruction has [[Edit]] and [[Delete]]. Deleting cannot be undone.",
          ),
        ],
      },
      {
        id: "instructions-one-resume",
        title: "Instructions for one resume",
        blocks: [
          p(
            "An instruction can apply to a single resume, for example a tone that suits one employer. Set this under [[Applies to]].",
          ),
          p(
            "You can also add one from the editor. [[Instructions]] in the right pane lists the rules [[For this resume]] and those [[For all resumes]], and has a button for a new instruction for this resume.",
          ),
        ],
      },
    ],
  },
  {
    id: "agents",
    title: "Connecting an agent",
    icon: Bot,
    subsections: [
      {
        id: "agents-need",
        title: "What you need",
        blocks: [
          p(
            "An agent is a program such as Claude Code or Codex that can use MCP servers. It runs on your own subscription. It reaches Maiora at the MCP address, which is the address of your server followed by `/mcp`, and signs in with a token.",
          ),
        ],
      },
      {
        id: "agents-token",
        title: "Create a token",
        blocks: [
          steps(
            "Open [[Settings]]. Under [[Agent tokens]], select [[New token]].",
            "Type a [[Name]], for example “Claude Code on my laptop”. The name is shown in the activity log next to what the agent does.",
            "Choose the [[Access]]: [[Read and write]] or [[Read only]].",
            "Select [[Create token]].",
            "Copy the secret, or the whole command under [[Set up Claude Code]]. The secret is shown only this once.",
            "Select [[I have copied it]].",
          ),
          tip(
            "Give each agent its own token. You can then see what each one did, and cut one off without touching the others.",
          ),
        ],
      },
      {
        id: "agents-scopes",
        title: "Read and write, or read only",
        blocks: [
          where(
            [
              "Read and write",
              "The agent can build and change resumes and add to the knowledge base.",
            ],
            [
              "Read only",
              "The agent can read everything and change nothing. A change is refused with the error `read_only_token`.",
            ],
          ),
        ],
      },
      {
        id: "agents-claude-code",
        title: "Connect Claude Code",
        blocks: [
          p(
            "The token dialog shows this command with your server’s address and the new secret filled in. Select [[Copy command]] and run it in a terminal.",
          ),
          code(
            'claude mcp add --transport http maiora https://your-server/mcp --header "Authorization: Bearer <token>"',
          ),
        ],
      },
      {
        id: "agents-other",
        title: "Connect Codex and other agents",
        blocks: [
          p("For Codex, add this to `~/.codex/config.toml` and put the secret in `MAIORA_TOKEN`."),
          code(
            '[mcp_servers.maiora]\nurl = "https://your-server/mcp"\nbearer_token_env_var = "MAIORA_TOKEN"',
          ),
          p(
            "Any other MCP client connects the same way: the MCP address over HTTP, with the header `Authorization: Bearer <token>`. The full guide for agents is on your server at `/agents.txt`.",
          ),
        ],
      },
      {
        id: "agents-can",
        title: "What agents can do",
        blocks: [
          p("An agent sees these tools."),
          where(
            ["start_here", "Explains what is here, the rules, and your build instructions."],
            ["resumes", "List, read, create, rename, tag, pin, trash and restore resumes."],
            ["edit_resume", "Change the content, layout, template and design of a resume."],
            ["resume_history", "List versions, restore one, or undo."],
            ["knowledge", "Read, search, add, change and delete entries and folders."],
            ["instructions", "Read your build instructions, and change them when you ask."],
            ["job_posting", "Read, set or clear the posting of a resume."],
            [
              "share_links",
              "List, create and revoke share links, and read their views: for one link, or day by day across all links as on [[Resumes]].",
            ],
            ["export_pdf", "Get a download link for the PDF."],
            ["activity", "Read the activity log."],
          ),
        ],
      },
      {
        id: "agents-cannot",
        title: "What agents cannot do",
        blocks: [
          list(
            "Delete a resume for good. An agent can move a resume to the trash. From there only you can delete it with [[Delete forever]], or it is cleared after the number of days set in [[Settings]].",
            "Create or revoke tokens.",
            "Change your settings, such as how long the trash is kept.",
            "Add a custom section. Resumes use the built-in sections.",
            "Sign in as you, or see or change the password.",
            "Upload pictures or files. An agent adds knowledge base entries as text.",
            "Change the theme, zoom or other settings of your browser.",
          ),
          note(
            "A token can make a burst of 120 calls, and then two calls per second. An agent that goes faster is asked to slow down.",
          ),
        ],
      },
      {
        id: "agents-rules",
        title: "The rules agents are given",
        blocks: [
          list(
            "The knowledge base is the only source of facts. Never invent facts.",
            "Follow the build instructions that are switched on.",
            "When you tell the agent a new fact, save it to the knowledge base as well.",
          ),
          p("Every change an agent makes is one version in [[History]], and you can undo it."),
        ],
      },
      {
        id: "agents-revoke",
        title: "Revoke a token",
        blocks: [
          p(
            "In [[Agent tokens]], select [[Revoke]] next to a token. The agent using it loses access at once. A revoked token cannot be switched back on. If you lose a secret, revoke the token and make a new one.",
          ),
          p("The list shows when each token was created and when it was last used."),
        ],
      },
    ],
  },
  {
    id: "activity",
    title: "The activity log",
    icon: ScrollText,
    subsections: [
      {
        id: "activity-what",
        title: "What it records",
        blocks: [
          p(
            "[[Activity]] in [[Settings]] lists every change and who made it: changes to resumes, the knowledge base, instructions and tokens. Changes by an agent carry the agent’s name. Nothing in the log can be edited.",
          ),
        ],
      },
      {
        id: "activity-use",
        title: "Find something in it",
        blocks: [
          where(
            ["Search activity", "Narrows the entries that are loaded to those that match."],
            ["All, Agents, You", "Shows everything, only what agents did, or only what you did."],
            ["Refresh", "Loads the newest entries."],
            ["Load more", "Loads older entries at the end of the list."],
          ),
        ],
      },
    ],
  },
  {
    id: "settings",
    title: "Settings",
    icon: Settings,
    subsections: [
      {
        id: "settings-sections",
        title: "What is in Settings",
        blocks: [
          where(
            ["Agent tokens", "Create and revoke the tokens agents sign in with."],
            ["Activity", "The log of every change."],
            ["Dashboard", "Show or hide the views heatmap on [[Resumes]]."],
            ["Notifications", "Where notifications appear and how long they stay."],
            ["Trash", "How long a resume stays in the trash before it is deleted for good."],
            ["Account", "Your username, the version, the server address, and [[Sign out]]."],
          ),
          p(
            "On a wide screen the right sidebar lists these sections. Select one to jump to it. The button at the top right of the header opens and closes that sidebar.",
          ),
        ],
      },
      {
        id: "settings-notifications",
        title: "Notifications",
        blocks: [
          p(
            "Notifications are the short messages that confirm an action or report a problem. Choose their [[Position]] on the screen and their [[Duration]], from 2 to 10 seconds. [[Send a test]] shows one. On a phone they always appear at the bottom.",
          ),
        ],
      },
      {
        id: "settings-trash",
        title: "Trash",
        blocks: [
          p(
            "[[Clear the trash after]] sets how many days a resume stays in the trash: 5, 10, 15, 20, 25 or 30. The days are counted from the day each resume was trashed. After that the resume is deleted for good, with its history and share links.",
          ),
          note(
            "A shorter limit can delete resumes that are already in the trash straight away. This setting is saved on the server, not in the browser.",
          ),
        ],
      },
      {
        id: "settings-browser",
        title: "What is saved in this browser",
        blocks: [
          p(
            "The theme, the dashboard choice, the notification settings and whether you have seen the tour are saved in the browser you are using. Another browser or device starts with the defaults.",
          ),
        ],
      },
      {
        id: "settings-theme",
        title: "Light and dark theme",
        blocks: [
          p(
            "The sun or moon button in the header switches between the light and the dark theme. The first time, Maiora follows what your device uses.",
          ),
        ],
      },
      {
        id: "settings-account",
        title: "Account, password and signing out",
        blocks: [
          p(
            "Maiora has one user. The username and password are set where the server is run, with the settings `MAIORA_USERNAME` and `MAIORA_PASSWORD`. To change them, change those settings and restart the server.",
          ),
          p(
            "[[Sign out]] is in [[Account]] and in the menu at the bottom of the left sidebar. It ends the session in this browser. Agent tokens keep working.",
          ),
        ],
      },
    ],
  },
  {
    id: "keyboard",
    title: "Keyboard and accessibility",
    icon: Keyboard,
    subsections: [
      {
        id: "keyboard-shortcuts",
        title: "Keyboard",
        blocks: [
          where(
            ["Ctrl+B or ⌘B", "Opens or collapses the left sidebar."],
            ["/", "On this page, moves to the search box."],
            ["Right arrow, Enter", "In the tour, the next step."],
            ["Left arrow", "In the tour, the step before."],
            ["Esc", "Leaves the tour, or closes a dialog or menu."],
          ),
        ],
      },
      {
        id: "keyboard-reorder",
        title: "Reorder without a mouse",
        blocks: [
          p(
            "Items in the editor can be moved with the keyboard. Move to the grip of an item with Tab, press Space to pick it up, use the arrow keys to move it, and press Space to drop it. Esc cancels.",
          ),
        ],
      },
      {
        id: "keyboard-access",
        title: "Other notes",
        blocks: [
          list(
            "The pin and the actions menu on a resume card also appear when the card has keyboard focus.",
            "The left sidebar can be collapsed to icons with the button at the top left. On a phone it opens as a panel.",
            "If your device is set to reduce motion, the tour and this guide do not animate.",
          ),
        ],
      },
    ],
  },
  {
    id: "questions",
    title: "Troubleshooting and questions",
    icon: CircleHelp,
    subsections: [
      {
        id: "questions-tour",
        title: "How do I see the tour again?",
        blocks: [p("Select [[Take the tour]] at the top of this page.")],
      },
      {
        id: "questions-heatmap",
        title: "The heatmap is missing",
        blocks: [
          p(
            "It appears after you make your first share link. If you have links and it is still missing, open [[Settings]] and switch on [[Views heatmap]] under [[Dashboard]].",
          ),
        ],
      },
      {
        id: "questions-wrong-change",
        title: "An agent changed something I did not want",
        blocks: [
          p(
            "Open the resume and select the undo arrow, or open [[History]] and restore an earlier version. If it keeps happening, add a build instruction that says what you want.",
          ),
        ],
      },
      {
        id: "questions-deleted",
        title: "I deleted something by mistake",
        blocks: [
          list(
            "A resume in the trash: choose [[Trash]] in the filter and select [[Restore]]. Do this before the trash clears, which is after 30 days unless you changed it.",
            "An item in a resume: select [[Undo]] in the notification, or restore an earlier version from [[History]].",
            "A knowledge base entry, a folder or a build instruction: these are gone. Add them again.",
          ),
        ],
      },
      {
        id: "questions-secret",
        title: "I lost a token’s secret",
        blocks: [
          p(
            "The secret is shown once and cannot be shown again. Revoke the token, make a new one, and give the new secret to the agent.",
          ),
        ],
      },
      {
        id: "questions-read-only",
        title: "The agent says read_only_token",
        blocks: [
          p(
            "The agent’s token has [[Read only]] access, so it cannot change anything. Make a token with [[Read and write]] access and connect the agent with that one.",
          ),
        ],
      },
      {
        id: "questions-posting",
        title: "A job posting link cannot be read",
        blocks: [
          p(
            "Some sites block programs or need a sign-in. Select [[Paste the text instead]] and paste the job description.",
          ),
        ],
      },
      {
        id: "questions-scan",
        title: "An uploaded PDF was skipped",
        blocks: [
          p(
            "The upload report gives the reason. A scanned PDF is a picture and has no text to read. Ask an agent to read it and add an entry, or type the content into a new entry.",
          ),
        ],
      },
      {
        id: "questions-pdf",
        title: "The PDF does not open",
        blocks: [
          p(
            "Check the saved-state icon first. If it shows a problem, the PDF waits for your changes to be saved. Check also that your browser allows the new tab to open.",
          ),
          p(
            "Making a PDF needs Chromium or Chrome on the server. If none is found, set `CHROMIUM_PATH` on the server to where it is.",
          ),
        ],
      },
      {
        id: "questions-password",
        title: "How do I change my password?",
        blocks: [
          p(
            "The password is not changed in the app. Change `MAIORA_PASSWORD` where the server is run and restart the server.",
          ),
        ],
      },
    ],
  },
];
