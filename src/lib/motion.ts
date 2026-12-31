import { flushSync } from "react-dom";

/**
 * Makes a change with a view transition. "paging" fades one screen into the next;
 * "morphing" carries the cover between its two places while the rest fades.
 */
export function transition(kind: "paging" | "morphing", change: () => void) {
  if (!document.startViewTransition) return change();
  const root = document.documentElement;
  root.classList.add(kind);
  void document.startViewTransition(() => flushSync(change)).finished.finally(() => root.classList.remove(kind));
}
