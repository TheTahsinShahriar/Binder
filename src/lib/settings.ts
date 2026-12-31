import { useSyncExternalStore } from "react";

export interface Settings {
  /** Documents downloading at the same time. */
  parallel: number;
  /** Add the Scribd id to file names, to tell same-titled documents apart. */
  idInName: boolean;
  /** Leave documents that are already in the history alone. */
  skipSaved: boolean;
  /** What a pasted profile link does: show its documents to pick from, or take all. */
  profiles: "ask" | "all";
  /** A pasted link starts at once, without waiting for the Download button. */
  autoStart: boolean;
  /** Take a Scribd link from the clipboard when you come back to the app. */
  watchClipboard: boolean;
  /** Save a profile's documents in a folder named after it. */
  profileFolders: boolean;
}

const DEFAULTS: Settings = {
  parallel: 2, idInName: false, skipSaved: true,
  profiles: "ask", autoStart: true, watchClipboard: false, profileFolders: true,
};

let settings: Settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem("settings") ?? "{}") };
const listeners = new Set<() => void>();

export const getSettings = () => settings;

export function setSettings(change: Partial<Settings>) {
  settings = { ...settings, ...change };
  localStorage.setItem("settings", JSON.stringify(settings));
  listeners.forEach((listener) => listener());
}

export const onSettings = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useSettings = () => useSyncExternalStore(onSettings, getSettings);
