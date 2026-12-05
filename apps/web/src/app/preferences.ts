/** Small display choices, kept in localStorage, per browser. */
import { useCallback, useSyncExternalStore } from "react";

export interface Preferences {
  /** Show the timeline of resume views at the top of the Resumes page. */
  showViewsTimeline: boolean;
}

const DEFAULTS: Preferences = { showViewsTimeline: true };
const KEY = "maiora-preferences";
const listeners = new Set<() => void>();

function read(): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Preferences> | null;
    if (stored && typeof stored === "object") {
      return {
        showViewsTimeline:
          typeof stored.showViewsTimeline === "boolean"
            ? stored.showViewsTimeline
            : DEFAULTS.showViewsTimeline,
      };
    }
  } catch {
    // Blocked storage or a damaged value: use the defaults.
  }
  return DEFAULTS;
}

let current = read();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePreferences() {
  const preferences = useSyncExternalStore(subscribe, () => current);
  const setPreferences = useCallback((change: Partial<Preferences>) => {
    current = { ...current, ...change };
    try {
      localStorage.setItem(KEY, JSON.stringify(current));
    } catch {
      // Not saved; still applied for this visit.
    }
    for (const listener of listeners) listener();
  }, []);
  return { preferences, setPreferences };
}
