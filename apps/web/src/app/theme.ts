/**
 * Light or dark theme. The choice lives in localStorage and is applied as the `dark` class on
 * <html>. Importing this module applies the stored choice at once (before the first paint of
 * whatever screen loads), so it is imported from providers.tsx.
 */
import { useCallback, useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

const KEY = "resume-theme";
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // Storage can be blocked: fall through to the default.
  }
  // Nothing chosen yet (or the retired "system" choice): start from what the device uses.
  const prefersDark =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  return prefersDark ? "dark" : "light";
}

function apply(theme: Theme) {
  const dark = theme === "dark";
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}

let current: Theme = read();
apply(current);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => current);
  const setTheme = useCallback((next: Theme) => {
    current = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Not saved; still applied for this visit.
    }
    apply(next);
    for (const listener of listeners) listener();
  }, []);
  return { theme, setTheme };
}
