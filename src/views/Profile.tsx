import { useState } from "react";
import { Cover } from "../components/Cover";
import { Icon } from "../components/Icon";
import { documentId } from "../lib/links";
import { stopLoading, useProfile } from "../lib/profile";
import { enqueue, type Job } from "../lib/queue";
import { read } from "../lib/reading";

/** A profile laid out like an album: take everything, or tick the ones you want. */
export function Profile({ jobs, onBack, onDownload }: { jobs: Job[]; onBack: () => void; onDownload: () => void }) {
  const profile = useProfile();
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");
  const [hideSaved, setHideSaved] = useState(false);
  if (!profile) return null;

  const saved = new Set(jobs.filter((job) => job.status === "done").map((job) => job.id));
  const idOf = (url: string) => documentId(url)!;
  const fresh = profile.docs.filter((doc) => !saved.has(idOf(doc.url)));
  const shown = profile.docs.filter(
    (doc) => (!hideSaved || !saved.has(idOf(doc.url))) && doc.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const chosen = profile.docs.filter((doc) => picked.has(doc.url));
  const allShown = shown.length > 0 && shown.every((doc) => picked.has(doc.url));
  const covers = profile.docs.flatMap((doc) => (doc.cover ? [doc.cover] : [])).slice(0, 4);

  const take = (docs: typeof profile.docs) => {
    stopLoading();
    enqueue(docs.map((doc) => ({ ...doc, from: profile.name })));
    onDownload();
  };
  const toggle = (url: string) => {
    const next = new Set(picked);
    if (!next.delete(url)) next.add(url);
    setPicked(next);
  };
  // With nothing ticked, the main button takes everything not saved yet.
  const action = chosen.length ? chosen : fresh;

  return (
    <div className="playlist profile">
      <aside>
        <div className={covers.length === 4 ? "art mosaic" : "art"}>
          {covers.length === 4 ? (
            covers.map((cover) => <Cover key={cover} src={cover} />)
          ) : covers[0] ? (
            <Cover src={covers[0]} />
          ) : (
            <Icon name="file" size={24} />
          )}
        </div>
        <h1>{profile.name}</h1>
        <p>
          {profile.docs.length} {profile.docs.length === 1 ? "document" : "documents"}
          {profile.docs.length > fresh.length && ` • ${profile.docs.length - fresh.length} saved`}
          {profile.loading && " • loading…"}
        </p>
        {profile.error && <p className="problem">{profile.error}</p>}
        <div className="choices">
          <button className="primary" disabled={!action.length} onClick={() => take(action)}>
            <Icon name="download" size={20} />
            {chosen.length ? `Download ${chosen.length}` : profile.loading ? `Download ${fresh.length} so far` : "Download all"}
          </button>
          {profile.loading && <button className="outline" onClick={stopLoading}>Stop loading</button>}
        </div>
      </aside>
      <div>
        <div className="chips">
          <button className="round-button" aria-label="Back" onClick={onBack}>
            <Icon name="back" size={24} />
          </button>
          <button
            className="chip"
            aria-pressed={allShown}
            onClick={() => setPicked(allShown ? new Set() : new Set(shown.map((doc) => doc.url)))}
          >
            Select all
          </button>
          <button className="chip" aria-pressed={hideSaved} onClick={() => setHideSaved(!hideSaved)}>
            Not saved
          </button>
          <label className="search">
            <Icon name="search" size={20} />
            <input aria-label="Search this profile" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
        <ul className="list picks">
          {shown.map((doc) => (
            <li key={doc.url} className={picked.has(doc.url) ? "doc picked" : "doc"}>
              <button
                className="page"
                aria-label={`Read ${doc.title}`}
                title="Read"
                onClick={() => {
                  const id = idOf(doc.url);
                  const kept = jobs.find((job) => job.id === id && job.status === "done");
                  read(kept ?? { id, url: doc.url, title: doc.title, cover: doc.cover ?? null, pages: 0 });
                }}
              >
                {doc.cover ? <Cover src={doc.cover} /> : <Icon name="file" size={24} />}
              </button>
              <button className="pick" role="checkbox" aria-checked={picked.has(doc.url)} onClick={() => toggle(doc.url)}>
                <span className="info">
                  <h3>{doc.title}</h3>
                  {saved.has(idOf(doc.url)) && <p>Saved</p>}
                </span>
                <span className="tick">{picked.has(doc.url) && <Icon name="check" size={20} />}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
