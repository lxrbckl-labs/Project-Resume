/** The form of each item type: which fields the item dialog shows, in order. */
import type { CustomSectionType } from "@maiora/schema";

export interface FieldDef {
  key: string;
  label: string;
  kind: "text" | "rich" | "keywords" | "level" | "website";
  /** Half-width text fields pair up on a row. */
  half?: boolean;
  placeholder?: string;
}

const website: FieldDef = { key: "website", label: "Website", kind: "website" };
const description = (label = "Description"): FieldDef => ({
  key: "description",
  label,
  kind: "rich",
});
const text = (key: string, label: string, placeholder?: string, half = true): FieldDef => ({
  key,
  label,
  kind: "text",
  half,
  placeholder,
});

export const ITEM_FIELDS: Record<CustomSectionType, FieldDef[]> = {
  profiles: [
    text("network", "Network", "GitHub"),
    text("username", "Username", "janedoe"),
    website,
  ],
  experience: [
    text("company", "Company", "Acme Inc."),
    text("position", "Position", "Senior Engineer"),
    text("location", "Location", "Berlin, Germany"),
    text("period", "Period", "2022 - Present"),
    website,
    description(),
  ],
  education: [
    text("school", "School", "University of Example"),
    text("degree", "Degree", "Bachelor of Science"),
    text("area", "Area of study", "Computer Science"),
    text("grade", "Grade", "3.8 GPA"),
    text("location", "Location"),
    text("period", "Period", "2018 - 2022"),
    website,
    description(),
  ],
  projects: [text("name", "Name"), text("period", "Period", "2024"), website, description()],
  skills: [
    text("name", "Name", "TypeScript"),
    text("proficiency", "Proficiency", "Advanced"),
    { key: "level", label: "Level", kind: "level" },
    { key: "keywords", label: "Keywords", kind: "keywords" },
  ],
  languages: [
    text("language", "Language", "German"),
    text("fluency", "Fluency", "Native speaker"),
    { key: "level", label: "Level", kind: "level" },
  ],
  interests: [
    text("name", "Name", "Photography", false),
    { key: "keywords", label: "Keywords", kind: "keywords" },
  ],
  awards: [
    text("title", "Title", undefined, false),
    text("awarder", "Awarder"),
    text("date", "Date", "2023"),
    website,
    description(),
  ],
  certifications: [
    text("title", "Title", undefined, false),
    text("issuer", "Issuer"),
    text("date", "Date", "2023"),
    website,
    description(),
  ],
  publications: [
    text("title", "Title", undefined, false),
    text("publisher", "Publisher"),
    text("date", "Date", "2023"),
    website,
    description(),
  ],
  volunteer: [
    text("organization", "Organization", undefined, false),
    text("location", "Location"),
    text("period", "Period", "2020 - 2022"),
    website,
    description(),
  ],
  references: [
    text("name", "Name"),
    text("position", "Position", "CTO at Acme Inc."),
    text("phone", "Phone", undefined, false),
    website,
    description("Quote or note"),
  ],
  summary: [{ key: "content", label: "Content", kind: "rich" }],
};

/** What one item of a section type is called, for "Add …" and dialog titles. */
export const ITEM_NOUN: Record<CustomSectionType, string> = {
  profiles: "profile",
  experience: "experience",
  education: "education",
  projects: "project",
  skills: "skill",
  languages: "language",
  interests: "interest",
  awards: "award",
  certifications: "certification",
  publications: "publication",
  volunteer: "volunteer role",
  references: "reference",
  summary: "text block",
};
