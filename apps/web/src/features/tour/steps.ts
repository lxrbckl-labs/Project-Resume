/** The tour's steps, in order. Each one points at a real element on one of the screens. */

export type TourPlacement = "top" | "bottom" | "left" | "right";

export interface TourStep {
  id: string;
  /** The screen the step is on; the tour goes there first. */
  route: string;
  /**
   * CSS selectors for the element to point at; the first one that is on screen is used. Without
   * a target the card sits in the middle of the window.
   */
  target?: string[];
  /**
   * What to do when no target shows up: pass over the step (true), or show the card in the middle
   * of the window (false, the default).
   */
  optional?: boolean;
  title: string;
  body: string;
  /** The side of the target the card prefers; it moves when there is no room. */
  placement: TourPlacement;
}

/** The button that opens the navigation: the stand-in on a phone, where the sidebar is closed. */
const NAV_TOGGLE = '[data-tour="nav-toggle"]';

export const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    route: "/",
    title: "Welcome to Resume",
    body: "This short tour shows the main screens. Use Next and Back, or the arrow keys. Press Esc to leave at any time.",
    placement: "bottom",
  },
  {
    id: "navigation",
    route: "/",
    target: ['[data-tour="nav"]', NAV_TOGGLE],
    title: "Navigation",
    body: "Every screen is here. Resumes, Knowledge base and Build instructions are where you build. Guide and Settings are under Manage.",
    placement: "right",
  },
  {
    id: "heatmap",
    route: "/",
    target: ['section[aria-label="Resume views by day"]'],
    optional: true,
    title: "Who viewed your resumes",
    body: "Each square is a day. A stronger colour means more views of your shared resumes. Use the arrows to change week, and select a day to list its views.",
    placement: "bottom",
  },
  {
    id: "resumes-bar",
    route: "/",
    target: ['[data-tour="resumes-bar"]'],
    title: "Search, filter and New Resume",
    body: "Search your resumes, or filter to base resumes, tailored resumes, a tag or the trash. New Resume starts one from an empty page, sample content or a copy.",
    placement: "bottom",
  },
  {
    id: "resume-card",
    route: "/",
    target: ['[data-tour="resume-card"]'],
    optional: true,
    title: "A resume",
    body: "Select a card to open the resume in the editor. Point at it to show the actions menu and the pin, which keeps the resume at the top of the list.",
    placement: "right",
  },
  {
    id: "knowledge",
    route: "/knowledge",
    target: ['[data-tour="knowledge-bar"]'],
    title: "Knowledge base",
    body: "The facts about your career live here. Write an entry or upload files and folders. Agents build resumes from these entries and nothing else.",
    placement: "bottom",
  },
  {
    id: "instructions",
    route: "/instructions",
    target: ['[data-tour="instructions-new"]'],
    title: "Build instructions",
    body: "Standing rules that agents follow every time, such as keeping a resume to one page. A rule can apply to all resumes or to one.",
    placement: "bottom",
  },
  {
    id: "settings",
    route: "/settings",
    target: ['[data-tour="nav-settings"]', NAV_TOGGLE],
    title: "Settings",
    body: "Agent tokens are how Claude Code, Codex or another agent connects. Create a token here and give it to the agent. The activity log shows what each agent did.",
    placement: "right",
  },
  {
    id: "theme",
    route: "/settings",
    target: ['[data-tour="theme"]'],
    title: "Light or dark",
    body: "This button switches between the light and the dark theme. The choice is saved in this browser.",
    placement: "bottom",
  },
  {
    id: "guide",
    route: "/",
    target: ['[data-tour="nav-guide"]', NAV_TOGGLE],
    title: "The Guide",
    body: "The Guide explains every screen in detail. You can take this tour again from there.",
    placement: "right",
  },
];
