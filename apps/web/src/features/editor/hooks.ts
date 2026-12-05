import type { Resume } from "@resume/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { ApiFailure } from "@/lib/api";
import { useEditorStore } from "./context";

export const resumeKey = (id: string) => ["resume", id] as const;
export const versionsKey = (id: string) => ["resume", id, "versions"] as const;
export const sharesKey = (id: string) => ["resume", id, "shares"] as const;
export const instructionsKey = (id: string) => ["instructions", "resume", id] as const;

/** Take a resume the server returned into the editor and the query cache. */
export function useApplyResume() {
  const store = useEditorStore();
  const client = useQueryClient();
  /** After a call that is not a save: keeps local edits, picks up everything else. */
  const sync = useCallback(
    (resume: Resume) => {
      client.setQueryData(resumeKey(resume.id), resume);
      store.sync(resume);
      void client.invalidateQueries({ queryKey: ["resumes"] });
    },
    [client, store],
  );
  /** After a restore or an undo: the returned resume replaces the working copy. */
  const adopt = useCallback(
    (resume: Resume) => {
      client.setQueryData(resumeKey(resume.id), resume);
      store.adopt(resume);
      void client.invalidateQueries({ queryKey: versionsKey(resume.id) });
      void client.invalidateQueries({ queryKey: ["resumes"] });
    },
    [client, store],
  );
  return { sync, adopt };
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiFailure) {
    return error.error.hint ? `${error.message} ${error.error.hint}` : error.message;
  }
  return error instanceof Error ? error.message : "Something went wrong.";
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
  );
}
