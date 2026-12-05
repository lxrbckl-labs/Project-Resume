import { createContext, useContext, useSyncExternalStore } from "react";
import type { EditorState, EditorStore } from "./store";

/** Which pane a narrow screen shows, and how the top bar jumps to a panel on the right. */
export interface EditorNav {
  /** Scroll a section of the content or design pane into view (switching panes when narrow). */
  goTo: (pane: "content" | "design", sectionId: string) => void;
}

export const EditorContext = createContext<EditorStore | null>(null);
export const EditorNavContext = createContext<EditorNav>({ goTo: () => {} });

export function useEditorStore(): EditorStore {
  const store = useContext(EditorContext);
  if (!store) throw new Error("useEditorStore needs an EditorContext.");
  return store;
}

/** Read a slice of the editor state; the component re-renders when that slice changes. */
export function useEditor<T>(selector: (state: EditorState) => T): T {
  const store = useEditorStore();
  return useSyncExternalStore(store.subscribe, () => selector(store.getState()));
}

export const useEditorNav = (): EditorNav => useContext(EditorNavContext);

/** The DOM id of a pane section, used by the icon rails and the top bar. */
export const sectionDomId = (pane: "content" | "design", id: string): string =>
  `editor-${pane}-${id}`;
