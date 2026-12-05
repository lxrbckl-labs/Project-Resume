/**
 * Where notifications (toasts) show and for how long. Kept in localStorage, per browser. The
 * position applies on wider screens only: on a phone they span the bottom of the screen.
 */
import { useCallback, useSyncExternalStore } from "react";

export const TOAST_POSITIONS = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const;
export type ToastPosition = (typeof TOAST_POSITIONS)[number];

export const TOAST_SECONDS = [2, 4, 6, 8, 10] as const;

export interface NotificationPrefs {
  position: ToastPosition;
  seconds: number;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  position: "bottom-right",
  seconds: 4,
};

const KEY = "maiora-notifications";
const listeners = new Set<() => void>();

function read(): NotificationPrefs {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<NotificationPrefs>;
    if (stored && typeof stored === "object") {
      const position = TOAST_POSITIONS.find((name) => name === stored.position);
      const seconds = TOAST_SECONDS.find((value) => value === stored.seconds);
      return {
        position: position ?? DEFAULT_NOTIFICATION_PREFS.position,
        seconds: seconds ?? DEFAULT_NOTIFICATION_PREFS.seconds,
      };
    }
  } catch {
    // Blocked storage or a damaged value: use the defaults.
  }
  return DEFAULT_NOTIFICATION_PREFS;
}

let current = read();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useNotificationPrefs() {
  const prefs = useSyncExternalStore(subscribe, () => current);
  const setPrefs = useCallback((change: Partial<NotificationPrefs>) => {
    current = { ...current, ...change };
    try {
      localStorage.setItem(KEY, JSON.stringify(current));
    } catch {
      // Not saved; still applied for this visit.
    }
    for (const listener of listeners) listener();
  }, []);
  return { prefs, setPrefs };
}
