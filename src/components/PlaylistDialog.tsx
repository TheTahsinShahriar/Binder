import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createPlaylist, renamePlaylist, togglePlaylist, usePlaylists, type Playlist } from "../lib/playlists";

/**
 * With a document, ticks it in and out of your playlists. Without one, names a new
 * playlist, or renames the one given.
 */
export function PlaylistDialog({ doc, rename, onClose, onCreate }: {
  doc?: string;
  rename?: Playlist;
  onClose: () => void;
  onCreate?: (id: string) => void;
}) {
  const playlists = usePlaylists();
  const [name, setName] = useState(rename?.name ?? "");
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    if (doc) ref.current?.focus();
  }, [doc]);

  const submit = () => {
    const text = name.trim();
    if (!text) return;
    if (rename) renamePlaylist(rename.id, text);
    else onCreate?.(createPlaylist(text, doc));
    setName("");
    if (!doc) onClose();
  };

  return createPortal(
    <dialog
      ref={ref}
      tabIndex={-1}
      className="sheet"
      onCancel={onClose}
      // React passes events up to the card the menu came from, which mustn't see them.
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === ref.current) onClose();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
    >
      <div>
        <h3>{doc ? "Add to playlist" : rename ? "Rename playlist" : "New playlist"}</h3>
        {doc &&
          playlists.map((playlist) => (
            <label key={playlist.id} className="choice">
              <span>{playlist.name}</span>
              <input
                type="checkbox"
                className="switch"
                checked={playlist.docs.includes(doc)}
                onChange={() => togglePlaylist(playlist.id, doc)}
              />
            </label>
          ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            aria-label="Playlist name"
            placeholder={doc ? "New playlist" : "Name"}
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="primary" disabled={!name.trim()}>{rename ? "Save" : "Create"}</button>
        </form>
        <button onClick={onClose}>{doc ? "Done" : "Cancel"}</button>
      </div>
    </dialog>,
    document.body,
  );
}
