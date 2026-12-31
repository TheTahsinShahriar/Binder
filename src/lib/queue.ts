// The download queue lives outside React so it keeps running whatever the UI does.

import { useSyncExternalStore } from "react";
import { documentId } from "./links";
import { buildPdf } from "./pdf";
import { savePdf } from "./save";
import { getSettings, onSettings } from "./settings";
import { getDocument } from "./scribd";
import { coverTone, type Tone } from "./tone";

export interface Job {
  id: string;
  url: string;
  title: string;
  cover: string | null;
  author?: { name: string; url: string };
  /** The profile it came from, also the name of its subfolder. */
  from?: string;
  /** Main colour of the cover. */
  tone?: Tone;
  status: "waiting" | "working" | "done" | "error";
  progress: number;
  pages: number;
  missing: number;
  size: number;
  path?: string;
  finishedAt?: number;
  error?: string;
}

const STORAGE = "library";

// The library and the unfinished queue are remembered between launches.
let jobs: Job[] = (JSON.parse(localStorage.getItem(STORAGE) ?? "[]") as Job[]).map((job) =>
  job.status === "working" ? { ...job, status: "waiting", progress: 0 } : job,
);
let folder = localStorage.getItem("folder");
let paused = localStorage.getItem("paused") === "1";
const running = new Map<string, AbortController>();
const listeners = new Set<() => void>();

function commit(next: Job[]) {
  jobs = next;
  listeners.forEach((listener) => listener());
}

function persist() {
  localStorage.setItem(STORAGE, JSON.stringify(jobs.filter((job) => job.status !== "error").slice(0, 3000)));
}

const patch = (id: string, change: Partial<Job>) =>
  commit(jobs.map((job) => (job.id === id ? { ...job, ...change } : job)));

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useJobs = () => useSyncExternalStore(subscribe, () => jobs);
export const usePaused = () => useSyncExternalStore(subscribe, () => paused);
export const useFolder = () => useSyncExternalStore(subscribe, () => folder);

export function setFolder(path: string | null) {
  folder = path;
  if (path) localStorage.setItem("folder", path);
  else localStorage.removeItem("folder");
  commit(jobs);
}

/** With skipSaved, documents already in the library are left alone. Returns the ids added. */
export function enqueue(
  links: { url: string; title?: string; cover?: string; by?: string; from?: string }[],
  skipSaved = false,
): string[] {
  const added: Job[] = [];
  for (const { url, title, cover, by, from } of links) {
    const id = documentId(url);
    if (!id || added.some((job) => job.id === id)) continue;
    const existing = jobs.find((job) => job.id === id);
    if (existing?.status === "waiting" || existing?.status === "working") continue;
    if (skipSaved && existing?.status === "done") continue;
    added.push({
      id, url, title: title || `Document ${id}`, cover: cover ?? null, from: from ?? by,
      status: "waiting", progress: 0, pages: 0, missing: 0, size: 0,
    });
  }
  commit([...added, ...jobs.filter((job) => !added.some((a) => a.id === job.id))]);
  persist();
  pump();
  return added.map((job) => job.id);
}

/** Takes these off the queue if they have not started yet. */
export function unqueue(ids: ReadonlySet<string>) {
  commit(jobs.filter((job) => job.status !== "waiting" || !ids.has(job.id)));
  persist();
}

/** Cancels if running, and takes the row off the list. The PDF on disk is kept. */
export function remove(id: string) {
  running.get(id)?.abort();
  commit(jobs.filter((job) => job.id !== id));
  persist();
}

export function retry(id: string) {
  patch(id, { status: "waiting", progress: 0, error: undefined });
  pump();
}

/** Downloads under way finish; nothing new starts until resumed. */
export function setPaused(value: boolean) {
  paused = value;
  localStorage.setItem("paused", value ? "1" : "");
  commit(jobs);
  pump();
}

/** Makes a waiting document the next to start. */
export function prioritize(id: string) {
  const job = jobs.find((j) => j.id === id);
  // The queue runs from the end of the list.
  if (job) commit([...jobs.filter((j) => j !== job), job]);
  persist();
}

export function retryFailed() {
  commit(jobs.map((job) => (job.status === "error" ? { ...job, status: "waiting", progress: 0, error: undefined } : job)));
  pump();
}

export function clearFinished() {
  commit(jobs.filter((job) => job.status !== "done"));
  persist();
}

function pump() {
  while (!paused && running.size < getSettings().parallel) {
    const next = [...jobs].reverse().find((job) => job.status === "waiting" && !running.has(job.id));
    if (!next) return;
    void run(next);
  }
}

async function run({ id, url, from }: Job) {
  const controller = new AbortController();
  const { signal } = controller;
  running.set(id, controller);
  patch(id, { status: "working" });
  try {
    const doc = await getDocument(url);
    signal.throwIfAborted();
    patch(id, {
      title: doc.title,
      cover: doc.cover,
      author: doc.author,
      pages: doc.pages.length,
      missing: doc.totalPages - doc.pages.length,
    });
    if (doc.cover) void coverTone(doc.cover).then((tone) => {
      patch(id, { tone });
      persist();
    });
    let shown = 0;
    const bytes = await buildPdf(
      doc,
      (progress) => {
        if (progress - shown < 0.01 && progress < 1) return;
        shown = progress;
        patch(id, { progress });
      },
      signal,
    );
    signal.throwIfAborted();
    const name = getSettings().idInName ? `${doc.title.slice(0, 60)} (${id})` : doc.title;
    const path = await savePdf(name, bytes, folder, getSettings().profileFolders ? from : undefined);
    patch(id, { status: "done", progress: 1, path, size: bytes.length, finishedAt: Date.now() });
    persist();
  } catch (error) {
    if (!signal.aborted) {
      patch(id, { status: "error", error: error instanceof Error ? error.message : String(error) });
    }
  } finally {
    // A removed job may already have been added again under the same id.
    if (running.get(id) === controller) running.delete(id);
    pump();
  }
}

onSettings(pump);
// Carry on with anything left over from last time.
pump();
