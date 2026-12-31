// The reader: which document is open, and the page you were on in each one.
import { useSyncExternalStore } from "react";
import type { Job } from "./queue";

export interface Reading {
  doc: Pick<Job, "id" | "title" | "cover" | "tone" | "path" | "url" | "pages" | "author">;
  page: number;
}

const load = <T>(key: string, fallback: T): T => JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;

const pages = load<Record<string, number>>("pages", {});
// The last document read stays in the miniplayer until you dismiss it.
let last = load<Reading | null>("reading", null);
let open = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useLastRead = () => useSyncExternalStore(subscribe, () => last);
export const useReaderOpen = () => useSyncExternalStore(subscribe, () => open);

function keep(next: Reading | null) {
  last = next;
  if (next) localStorage.setItem("reading", JSON.stringify(next));
  else localStorage.removeItem("reading");
  emit();
}

export function read({ id, title, cover, tone, path, url, author, pages: count }: Reading["doc"]) {
  // A history entry, so that going back closes the reader.
  window.history.pushState({ ...window.history.state, reader: true }, "");
  open = true;
  keep({ doc: { id, title, cover, tone, path, url, author, pages: count }, page: pages[id] ?? 1 });
}

export function turnTo(page: number) {
  if (!last || last.page === page) return;
  pages[last.doc.id] = page;
  localStorage.setItem("pages", JSON.stringify(pages));
  keep({ ...last, page });
}

/** Fills in what is only known once a document has been fetched. */
export function describe(id: string, change: Partial<Reading["doc"]>) {
  if (last?.doc.id === id) keep({ ...last, doc: { ...last.doc, ...change } });
}

/** Asks the open reader to scroll to a page. */
export const turnPage = (page: number) => dispatchEvent(new CustomEvent("binder-page", { detail: page }));

export const forgetReading = () => keep(null);

/** Closes the reader when another page takes over its history entry. */
export function closeReader() {
  open = false;
  emit();
}

addEventListener("popstate", (e) => {
  open = Boolean(e.state?.reader);
  emit();
});
