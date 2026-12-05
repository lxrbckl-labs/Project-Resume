/**
 * The first-time tour's state: whether it is running and which step it is on, plus the flag in
 * localStorage that says this browser has already seen it. The overlay (Tour.tsx) reads this;
 * anything may start the tour with `startTour()`.
 */
import { useSyncExternalStore } from "react";

const KEY = "maiora-tour-seen";

export interface TourState {
  active: boolean;
  /** Index into the steps. */
  index: number;
  /** Which way the last move went, so a step whose target is missing is passed over that way. */
  direction: 1 | -1;
}

const listeners = new Set<() => void>();
let state: TourState = { active: false, index: 0, direction: 1 };

function set(next: TourState) {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** True once the tour was finished or skipped in this browser. */
export function tourSeen(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    // Storage can be blocked: do not start a tour that could never be marked as seen.
    return true;
  }
}

function markSeen() {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // Not remembered; the tour may start again on the next visit.
  }
}

export function tourActive(): boolean {
  return state.active;
}

export function startTour() {
  set({ active: true, index: 0, direction: 1 });
}

/** Close the tour, finished or skipped: either way it does not start by itself again. */
export function endTour() {
  markSeen();
  if (state.active) set({ ...state, active: false });
}

/** Move one step on or back. Past the last step the tour ends; before the first it stays. */
export function moveTour(direction: 1 | -1, count: number) {
  if (!state.active) return;
  const index = state.index + direction;
  if (index >= count) endTour();
  else if (index >= 0) set({ active: true, index, direction });
}

export function useTour(): TourState {
  return useSyncExternalStore(subscribe, () => state);
}
