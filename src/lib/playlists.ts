// Playlists: your own named groups of documents from the library.
import { useSyncExternalStore } from "react";

export interface Playlist {
  id: string;
  name: string;
  docs: string[];
}

let playlists: Playlist[] = JSON.parse(localStorage.getItem("playlists") ?? "[]");
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const usePlaylists = () => useSyncExternalStore(subscribe, () => playlists);

function commit(next: Playlist[]) {
  playlists = next;
  localStorage.setItem("playlists", JSON.stringify(next));
  listeners.forEach((listener) => listener());
}

const change = (id: string, edit: (playlist: Playlist) => Playlist) =>
  commit(playlists.map((playlist) => (playlist.id === id ? edit(playlist) : playlist)));

export function createPlaylist(name: string, doc?: string): string {
  const id = Date.now().toString(36);
  commit([...playlists, { id, name, docs: doc ? [doc] : [] }]);
  return id;
}

export const renamePlaylist = (id: string, name: string) => change(id, (playlist) => ({ ...playlist, name }));
export const deletePlaylist = (id: string) => commit(playlists.filter((playlist) => playlist.id !== id));

/** Adds the document, or takes it out if it is already there. */
export const togglePlaylist = (id: string, doc: string) =>
  change(id, (playlist) => ({
    ...playlist,
    docs: playlist.docs.includes(doc) ? playlist.docs.filter((other) => other !== doc) : [...playlist.docs, doc],
  }));
