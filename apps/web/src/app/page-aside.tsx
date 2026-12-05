/**
 * A right sidebar that a page can fill. The app shell owns the panel and its open/close button;
 * a page puts content in it with <PageAside>. The panel and the button exist only while some page
 * is using them, and only on wide screens: a page shows the same content inline below that.
 */
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createPortal } from "react-dom";

const KEY = "maiora-aside-open";

interface PageAsideState {
  /** The panel's element, once it is in the document. */
  target: HTMLElement | null;
  setTarget: (element: HTMLElement | null) => void;
  /** True while a page has content for the panel. */
  inUse: boolean;
  claim: () => () => void;
  open: boolean;
  toggle: () => void;
}

const PageAsideContext = createContext<PageAsideState | null>(null);

export function PageAsideProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [users, setUsers] = useState(0);
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(KEY) !== "closed";
    } catch {
      return true;
    }
  });

  const claim = useCallback(() => {
    setUsers((count) => count + 1);
    return () => setUsers((count) => count - 1);
  }, []);
  const toggle = useCallback(() => {
    setOpen((was) => {
      try {
        localStorage.setItem(KEY, was ? "closed" : "open");
      } catch {
        // Not remembered; still applied for this visit.
      }
      return !was;
    });
  }, []);

  const value = useMemo(
    () => ({ target, setTarget, inUse: users > 0, claim, open, toggle }),
    [target, users, claim, open, toggle],
  );
  return <PageAsideContext.Provider value={value}>{children}</PageAsideContext.Provider>;
}

export function usePageAside(): PageAsideState {
  const state = useContext(PageAsideContext);
  if (!state) throw new Error("usePageAside needs a PageAsideProvider.");
  return state;
}

/** Put content in the app's right sidebar for as long as this is mounted. */
export function PageAside({ children }: { children: ReactNode }) {
  const { target, claim } = usePageAside();
  useEffect(() => claim(), [claim]);
  return target ? createPortal(children, target) : null;
}
