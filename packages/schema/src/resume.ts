/**
 * The resume document. The shape follows Reactive Resume's `packages/schema/src/resume/data.ts`
 * (MIT, copyright Amruth Pillai; see docs/LICENSE-reactive-resume.txt), trimmed to what Resume
 * renders: no stylesheet rules, no structured dates (periods are plain text), three templates.
 */
import { z } from "zod";

export const TEMPLATES = ["onyx", "azurill", "pikachu"] as const;
export const templateSchema = z.enum(TEMPLATES);
export type Template = z.infer<typeof templateSchema>;

/** How each template lays out the page; the editor uses it for the layout panel. */
export const templateInfo: Record<Template, { name: string; columns: 1 | 2; description: string }> =
  {
    onyx: { name: "Onyx", columns: 1, description: "Single column, header across the top." },
    azurill: {
      name: "Azurill",
      columns: 2,
      description: "Centred header, left sidebar, timeline in the main column.",
    },
    pikachu: {
      name: "Pikachu",
      columns: 2,
      description: "Left sidebar with the picture, coloured header box over the main column.",
    },
  };

export const websiteSchema = z.object({
  url: z.string().describe("Link with a protocol (https://...), or empty."),
  label: z.string().describe("Text shown for the link; empty shows the URL."),
});

const itemWebsiteSchema = websiteSchema.catch({ url: "", label: "" });

export const pictureSchema = z.object({
  hidden: z.boolean().describe("Hide the picture."),
  url: z.string().describe("Picture URL (an app upload path such as /uploads/...), or empty."),
  size: z.number().min(32).max(512).describe("Picture size in points."),
  aspectRatio: z.number().min(0.5).max(2.5).describe("Width divided by height."),
  borderRadius: z.number().min(0).max(100).describe("Corner radius in points."),
});

const customFieldSchema = z.object({
  id: z.string(),
  icon: z.string().describe("Icon name, or empty for none."),
  text: z.string(),
  link: z.string().catch(""),
});

export const basicsSchema = z.object({
  name: z.string().describe("Full name."),
  headline: z.string().describe("Headline under the name, such as a job title."),
  email: z.string(),
  phone: z.string(),
  location: z.string(),
  website: websiteSchema,
  customFields: z.array(customFieldSchema).describe("Extra contact lines."),
});

const baseSectionSchema = z.object({
  title: z.string().describe("Section heading; empty uses the default name."),
  columns: z.number().int().min(1).max(6).catch(1).describe("Columns the items are set in."),
  hidden: z.boolean().describe("Hide the whole section."),
});

const summarySchema = baseSectionSchema.extend({
  content: z.string().describe("Summary text as HTML."),
});

const baseItemSchema = z.object({
  id: z.string().describe("Unique item ID."),
  hidden: z.boolean().describe("Hide this item."),
});

const html = (what: string) => z.string().describe(`${what} as HTML (p, ul, li, strong, em, a).`);

export const roleItemSchema = z.object({
  id: z.string(),
  position: z.string(),
  period: z.string(),
  description: html("What was done in this role"),
});

export const experienceItemSchema = baseItemSchema.extend({
  company: z.string(),
  position: z.string().describe("Job title; with several roles, a summary title or empty."),
  location: z.string(),
  period: z.string().describe('Period as text, such as "2022 - Present".'),
  website: itemWebsiteSchema,
  description: html("What was done"),
  roles: z.array(roleItemSchema).catch([]).describe("Separate roles held at this company."),
});

export const educationItemSchema = baseItemSchema.extend({
  school: z.string(),
  degree: z.string(),
  area: z.string().describe("Area of study."),
  grade: z.string(),
  location: z.string(),
  period: z.string(),
  website: itemWebsiteSchema,
  description: html("Details"),
});

export const projectItemSchema = baseItemSchema.extend({
  name: z.string(),
  period: z.string(),
  website: itemWebsiteSchema,
  description: html("What the project was"),
});

export const skillItemSchema = baseItemSchema.extend({
  name: z.string(),
  proficiency: z.string().describe('Free text such as "Advanced"; may be empty.'),
  level: z.number().min(0).max(5).catch(0).describe("0 to 5; 0 hides the level marks."),
  keywords: z.array(z.string()).catch([]),
});

export const languageItemSchema = baseItemSchema.extend({
  language: z.string(),
  fluency: z.string(),
  level: z.number().min(0).max(5).catch(0),
});

export const interestItemSchema = baseItemSchema.extend({
  name: z.string(),
  keywords: z.array(z.string()).catch([]),
});

export const profileItemSchema = baseItemSchema.extend({
  network: z.string().describe('Such as "GitHub" or "LinkedIn".'),
  username: z.string(),
  website: itemWebsiteSchema,
});

export const awardItemSchema = baseItemSchema.extend({
  title: z.string(),
  awarder: z.string(),
  date: z.string(),
  website: itemWebsiteSchema,
  description: html("Details"),
});

export const certificationItemSchema = baseItemSchema.extend({
  title: z.string(),
  issuer: z.string(),
  date: z.string(),
  website: itemWebsiteSchema,
  description: html("Details"),
});

export const publicationItemSchema = baseItemSchema.extend({
  title: z.string(),
  publisher: z.string(),
  date: z.string(),
  website: itemWebsiteSchema,
  description: html("Details"),
});

export const volunteerItemSchema = baseItemSchema.extend({
  organization: z.string(),
  location: z.string(),
  period: z.string(),
  website: itemWebsiteSchema,
  description: html("What was done"),
});

export const referenceItemSchema = baseItemSchema.extend({
  name: z.string(),
  position: z.string(),
  website: itemWebsiteSchema,
  phone: z.string(),
  description: html("A quote or note"),
});

export const summaryItemSchema = baseItemSchema.extend({
  content: html("Free text"),
});

/** The item schema for each built-in section, and for a custom section of that type. */
export const itemSchemas = {
  profiles: profileItemSchema,
  experience: experienceItemSchema,
  education: educationItemSchema,
  projects: projectItemSchema,
  skills: skillItemSchema,
  languages: languageItemSchema,
  interests: interestItemSchema,
  awards: awardItemSchema,
  certifications: certificationItemSchema,
  publications: publicationItemSchema,
  volunteer: volunteerItemSchema,
  references: referenceItemSchema,
} as const;

export const SECTION_TYPES = [
  "profiles",
  "experience",
  "education",
  "projects",
  "skills",
  "languages",
  "interests",
  "awards",
  "certifications",
  "publications",
  "volunteer",
  "references",
] as const;
export const sectionTypeSchema = z.enum(SECTION_TYPES);
export type SectionType = z.infer<typeof sectionTypeSchema>;

export const CUSTOM_SECTION_TYPES = [...SECTION_TYPES, "summary"] as const;
export const customSectionTypeSchema = z.enum(CUSTOM_SECTION_TYPES);
export type CustomSectionType = z.infer<typeof customSectionTypeSchema>;

export const defaultSectionTitles: Record<SectionType | "summary", string> = {
  summary: "Summary",
  profiles: "Profiles",
  experience: "Experience",
  education: "Education",
  projects: "Projects",
  skills: "Skills",
  languages: "Languages",
  interests: "Interests",
  awards: "Awards",
  certifications: "Certifications",
  publications: "Publications",
  volunteer: "Volunteering",
  references: "References",
};

const itemSection = <T extends z.ZodType>(item: T) =>
  baseSectionSchema.extend({ items: z.array(item) });

const sectionsSchema = z.object({
  profiles: itemSection(profileItemSchema),
  experience: itemSection(experienceItemSchema),
  education: itemSection(educationItemSchema),
  projects: itemSection(projectItemSchema),
  skills: itemSection(skillItemSchema),
  languages: itemSection(languageItemSchema),
  interests: itemSection(interestItemSchema),
  awards: itemSection(awardItemSchema),
  certifications: itemSection(certificationItemSchema),
  publications: itemSection(publicationItemSchema),
  volunteer: itemSection(volunteerItemSchema),
  references: itemSection(referenceItemSchema),
});

/**
 * A section the author adds. Its items follow the item schema of its `type`; they are kept loose
 * here (an object with an id) and checked against `itemSchemas[type]` by `parseResumeData`.
 */
export const customSectionSchema = baseSectionSchema.extend({
  id: z.string().describe("Unique section ID; used in the layout lists."),
  type: customSectionTypeSchema.describe("Which item shape the section holds."),
  items: z.array(z.looseObject({ id: z.string(), hidden: z.boolean() })),
});

const typographyItemSchema = z.object({
  fontFamily: z.string().describe("A font from FONT_FAMILIES."),
  fontSize: z.number().min(6).max(24).catch(10).describe("Size in points."),
  lineHeight: z.number().min(0.5).max(4).catch(1.5),
});

const pageLayoutSchema = z.object({
  fullWidth: z.boolean().describe("True puts everything in one column on this page."),
  main: z
    .array(z.string())
    .describe('Section IDs in the main column: "summary", a section type, or a custom section ID.'),
  sidebar: z.array(z.string()).describe("Section IDs in the sidebar column."),
});

export const layoutSchema = z.object({
  sidebarWidth: z
    .number()
    .min(10)
    .max(50)
    .catch(35)
    .describe("Sidebar width, percent of the page."),
  pages: z.array(pageLayoutSchema).min(1),
});

export const pageSchema = z.object({
  format: z.enum(["a4", "letter"]).catch("letter"),
  marginX: z.number().min(0).max(100).catch(14).describe("Side margin in points."),
  marginY: z.number().min(0).max(100).catch(12).describe("Top and bottom margin in points."),
  gapX: z.number().min(0).max(100).catch(4).describe("Gap between columns in points."),
  gapY: z.number().min(0).max(100).catch(6).describe("Gap between sections in points."),
  hideIcons: z.boolean().catch(false).describe("Hide the contact icons."),
  hideLinkUnderline: z.boolean().catch(false),
});

export const colorsSchema = z.object({
  primary: z.string().describe("Accent colour as rgba(r, g, b, a)."),
  text: z.string().describe("Text colour as rgba(r, g, b, a)."),
  background: z.string().describe("Page colour as rgba(r, g, b, a)."),
});

export const LEVEL_TYPES = ["hidden", "circle", "square", "rectangle", "progress-bar"] as const;

export const metadataSchema = z.object({
  template: templateSchema.catch("onyx"),
  layout: layoutSchema,
  page: pageSchema,
  colors: colorsSchema,
  level: z.enum(LEVEL_TYPES).catch("circle").describe("How skill and language levels are drawn."),
  typography: z.object({ body: typographyItemSchema, heading: typographyItemSchema }),
  notes: z.string().catch("").describe("Private notes; never printed."),
});

export const resumeDataSchema = z.object({
  picture: pictureSchema,
  basics: basicsSchema,
  summary: summarySchema,
  sections: sectionsSchema,
  customSections: z.array(customSectionSchema),
  metadata: metadataSchema,
});

export type ResumeData = z.infer<typeof resumeDataSchema>;
export type Basics = z.infer<typeof basicsSchema>;
export type Picture = z.infer<typeof pictureSchema>;
export type Metadata = z.infer<typeof metadataSchema>;
export type LayoutPage = z.infer<typeof pageLayoutSchema>;
export type CustomSection = z.infer<typeof customSectionSchema>;
export type Sections = z.infer<typeof sectionsSchema>;
export type SectionItem<T extends SectionType = SectionType> = Sections[T]["items"][number];
export type ExperienceItem = z.infer<typeof experienceItemSchema>;
export type RoleItem = z.infer<typeof roleItemSchema>;
export type EducationItem = z.infer<typeof educationItemSchema>;
export type ProjectItem = z.infer<typeof projectItemSchema>;
export type SkillItem = z.infer<typeof skillItemSchema>;
export type LanguageItem = z.infer<typeof languageItemSchema>;
export type InterestItem = z.infer<typeof interestItemSchema>;
export type ProfileItem = z.infer<typeof profileItemSchema>;
export type AwardItem = z.infer<typeof awardItemSchema>;
export type CertificationItem = z.infer<typeof certificationItemSchema>;
export type PublicationItem = z.infer<typeof publicationItemSchema>;
export type VolunteerItem = z.infer<typeof volunteerItemSchema>;
export type ReferenceItem = z.infer<typeof referenceItemSchema>;
export type SummaryItem = z.infer<typeof summaryItemSchema>;

/** The item schema for a custom section's type. */
export function customItemSchema(type: CustomSectionType): z.ZodType {
  return type === "summary" ? summaryItemSchema : itemSchemas[type];
}

/** Parse a whole resume document, checking custom section items against their type. Throws ZodError. */
export function parseResumeData(input: unknown): ResumeData {
  const data = resumeDataSchema.parse(input);
  for (const section of data.customSections) {
    section.items = z.array(customItemSchema(section.type)).parse(section.items) as never;
  }
  return data;
}

/** Fonts the templates can load. The server serves their files at /fonts (see FONT_SLUGS). */
export const FONT_FAMILIES = [
  "IBM Plex Sans",
  "IBM Plex Serif",
  "Inter",
  "Lato",
  "Libre Baskerville",
  "Lora",
  "Merriweather",
  "Open Sans",
  "Roboto",
  "Roboto Slab",
  "Source Sans 3",
  "Source Serif 4",
] as const;

const section = () => ({ title: "", columns: 1, hidden: false, items: [] as never[] });

/** A new, empty resume. */
export function defaultResumeData(): ResumeData {
  return {
    picture: { hidden: true, url: "", size: 80, aspectRatio: 1, borderRadius: 4 },
    basics: {
      name: "",
      headline: "",
      email: "",
      phone: "",
      location: "",
      website: { url: "", label: "" },
      customFields: [],
    },
    summary: { title: "", columns: 1, hidden: false, content: "" },
    sections: {
      profiles: section(),
      experience: section(),
      education: section(),
      projects: section(),
      skills: section(),
      languages: section(),
      interests: section(),
      awards: section(),
      certifications: section(),
      publications: section(),
      volunteer: section(),
      references: section(),
    },
    customSections: [],
    metadata: {
      template: "onyx",
      layout: {
        sidebarWidth: 35,
        pages: [
          {
            fullWidth: false,
            main: ["summary", "experience", "projects", "volunteer", "references"],
            sidebar: [
              "profiles",
              "skills",
              "education",
              "certifications",
              "languages",
              "awards",
              "publications",
              "interests",
            ],
          },
        ],
      },
      page: {
        format: "letter",
        marginX: 26,
        marginY: 16,
        gapX: 8,
        gapY: 5,
        hideIcons: false,
        hideLinkUnderline: false,
      },
      colors: {
        primary: "rgba(220, 38, 38, 1)",
        text: "rgba(0, 0, 0, 1)",
        background: "rgba(255, 255, 255, 1)",
      },
      level: "circle",
      typography: {
        body: { fontFamily: "IBM Plex Serif", fontSize: 10, lineHeight: 1.5 },
        heading: { fontFamily: "IBM Plex Serif", fontSize: 14, lineHeight: 1.5 },
      },
      notes: "",
    },
  };
}
