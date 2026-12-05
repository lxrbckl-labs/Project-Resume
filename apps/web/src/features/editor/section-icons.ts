import type { CustomSectionType } from "@maiora/schema";
import {
  AwardIcon,
  BadgeCheckIcon,
  BookOpenIcon,
  BriefcaseIcon,
  FolderKanbanIcon,
  GraduationCapIcon,
  HandHeartIcon,
  HeartIcon,
  LanguagesIcon,
  type LucideIcon,
  MessageSquareQuoteIcon,
  Share2Icon,
  TextIcon,
  WrenchIcon,
} from "lucide-react";

export const SECTION_ICONS: Record<CustomSectionType, LucideIcon> = {
  summary: TextIcon,
  profiles: Share2Icon,
  experience: BriefcaseIcon,
  education: GraduationCapIcon,
  projects: FolderKanbanIcon,
  skills: WrenchIcon,
  languages: LanguagesIcon,
  interests: HeartIcon,
  awards: AwardIcon,
  certifications: BadgeCheckIcon,
  publications: BookOpenIcon,
  volunteer: HandHeartIcon,
  references: MessageSquareQuoteIcon,
};
