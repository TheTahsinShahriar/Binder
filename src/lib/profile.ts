// The profile being browsed, and the ones opened before so they can be checked again.

import { useSyncExternalStore } from "react";
import { readProfile, type ProfileDocument } from "./scribd";

export interface Profile {
  url: string;
  name: string;
  docs: ProfileDocument[];
  loading: boolean;
  error?: string;
}

export interface SeenProfile {
  url: string;
  name: string;
  count: number;
  cover?: string;
}

declare global {
  interface Window {
    /** Set by the browser preview, which can't reach Scribd. */
    previewProfile?: ProfileDocument[];
  }
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

let current: Profile | null = null;
let seen: SeenProfile[] = JSON.parse(localStorage.getItem("profiles") ?? "[]");
let stop = new AbortController();

export const useProfile = () => useSyncExternalStore(subscribe, () => current);
export const useSeenProfiles = () => useSyncExternalStore(subscribe, () => seen);

function remember(profile: SeenProfile) {
  seen = [profile, ...seen.filter((item) => item.url !== profile.url)].slice(0, 12);
  localStorage.setItem("profiles", JSON.stringify(seen));
}

export function forgetProfile(url: string) {
  seen = seen.filter((item) => item.url !== url);
  localStorage.setItem("profiles", JSON.stringify(seen));
  emit();
}

export function stopLoading() {
  stop.abort();
  if (current?.loading) {
    current = { ...current, loading: false };
    emit();
  }
}

/** Reads a profile's documents into the profile page, a batch at a time. */
export async function openProfile(url: string) {
  stop.abort();
  stop = new AbortController();
  const { signal } = stop;
  const slug = url.split("/")[5]?.split(/[?#]/)[0];
  current = { url, name: slug ? decodeURIComponent(slug).replace(/-/g, " ") : "Profile", docs: [], loading: true };
  emit();
  if (import.meta.env.DEV && window.previewProfile) {
    current = { ...current, name: "Sample uploader", docs: window.previewProfile, loading: false };
    remember({ url, name: current.name, count: current.docs.length, cover: current.docs[0].cover });
    emit();
    return;
  }
  try {
    for await (const batch of readProfile(url, signal)) {
      if (signal.aborted) return;
      current = { ...current, name: batch[0].by ?? current.name, docs: [...current.docs, ...batch] };
      remember({ url, name: current.name, count: current.docs.length, cover: current.docs[0].cover });
      emit();
    }
    current = { ...current, loading: false };
  } catch (error) {
    if (signal.aborted) return;
    current = { ...current, loading: false, error: error instanceof Error ? error.message : String(error) };
  }
  emit();
}
