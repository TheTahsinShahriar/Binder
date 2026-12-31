import { useState } from "react";
import { Sheet } from "../components/Sheet";
import { Icon } from "../components/Icon";
import { Menu, type Point } from "../components/Menu";
import { ActionSheet } from "../components/ActionSheet";
import { PlaylistDialog } from "../components/PlaylistDialog";
import { deletePlaylist, usePlaylists } from "../lib/playlists";
import { exportHistory } from "../lib/export";
import { clearFinished, useFolder, type Job } from "../lib/queue";

const DAY = 86_400_000;
const startOfToday = () => new Date().setHours(0, 0, 0, 0);
const SINCE = { all: () => 0, today: startOfToday, week: () => startOfToday() - 6 * DAY };

const SORTS = {
  newest: (a: Job, b: Job) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0),
  name: (a: Job, b: Job) => a.title.localeCompare(b.title),
  size: (a: Job, b: Job) => b.size - a.size,
};

const SORT_NAMES = { newest: "Recent", name: "Name", size: "Size" };

export function History({ jobs, onNotice }: { jobs: Job[]; onNotice: (message: string) => void }) {
  const folder = useFolder();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("newest");
  const [from, setFrom] = useState("");
  const [since, setSince] = useState<keyof typeof SINCE>("all");
  const [sorting, setSorting] = useState<Point | null>(null);
  const [options, setOptions] = useState<Point | null>(null);
  const [clearing, setClearing] = useState(false);
  const playlists = usePlaylists();
  const [picked, setPicked] = useState("");
  const [naming, setNaming] = useState<"new" | "rename" | null>(null);
  const playlist = playlists.find((item) => item.id === picked);
  const saved = jobs.filter((job) => job.status === "done");
  const after = SINCE[since]();
  const shown = saved
    .filter((job) => !playlist || playlist.docs.includes(job.id))
    .filter((job) => (!from || job.from === from) && (job.finishedAt ?? 0) >= after && job.title.toLowerCase().includes(query.trim().toLowerCase()))
    .sort(SORTS[sort]);

  if (!saved.length) {
    return (
      <section className="start">
        <Icon name="bookmark" size={64} />
        <h1>Your library is empty</h1>
        <p>Every PDF you download is listed here.</p>
      </section>
    );
  }

  return (
    <>
      <div className="chips">
        {(["all", "today", "week"] as const).map((key) => (
          <button key={key} className="chip" aria-pressed={since === key} onClick={() => setSince(key)}>
            {{ all: "All", today: "Today", week: "This week" }[key]}
          </button>
        ))}
        {playlists.map((item) => (
          <button key={item.id} className="chip" aria-pressed={picked === item.id} onClick={() => setPicked(picked === item.id ? "" : item.id)}>
            <Icon name="playlist" size={20} /> {item.name}
          </button>
        ))}
        <button className="chip" onClick={() => setNaming("new")}>
          <Icon name="zoomIn" size={20} /> New playlist
        </button>
        {[...new Set(saved.flatMap((job) => (job.from ? [job.from] : [])))].map((name) => (
          <button key={name} className="chip" aria-pressed={from === name} onClick={() => setFrom(from === name ? "" : name)}>
            {name}
          </button>
        ))}
        <label className="search">
          <Icon name="search" size={20} />
          <input aria-label="Search library" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <button
          className="dropdown"
          aria-haspopup="menu"
          aria-label={`Sort by: ${SORT_NAMES[sort]}`}
          onClick={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            setSorting({ x: box.right - 240, y: box.bottom + 4 });
          }}
        >
          {SORT_NAMES[sort]} <Icon name="expand" size={20} />
        </button>
        {sorting && (
          <Menu
            at={sorting}
            title="Sort by"
            onClose={() => setSorting(null)}
            items={(Object.keys(SORTS) as (keyof typeof SORTS)[]).map((key) => ({
              icon: key === sort ? ("check" as const) : undefined,
              label: SORT_NAMES[key],
              run: () => setSort(key),
            }))}
          />
        )}
      </div>
      <div className="bar">
        <h2>{playlist ? playlist.name : `${saved.length} ${saved.length === 1 ? "document" : "documents"}`}</h2>
        <button
          className="round-button"
          aria-label="Library options"
          aria-haspopup="menu"
          onClick={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            setOptions({ x: box.right - 240, y: box.bottom + 4 });
          }}
        >
          <Icon name="more" size={24} />
        </button>
        {options && (
          <Menu
            at={options}
            title="Library"
            onClose={() => setOptions(null)}
            items={[
              ...(playlist
                ? [
                    { icon: "playlist" as const, label: "Rename playlist", run: () => setNaming("rename") },
                    { icon: "close" as const, label: "Delete playlist", run: () => deletePlaylist(playlist.id) },
                  ]
                : []),
              {
                icon: "download",
                label: "Export as CSV",
                run: () =>
                  void exportHistory(saved, folder).then(
                    (path) => onNotice(`Exported to ${path.split(/[\\/]/).pop()}`),
                    (error) => onNotice(error instanceof Error ? error.message : String(error)),
                  ),
              },
              { icon: "close", label: "Clear library", run: () => setClearing(true) },
            ]}
          />
        )}
      </div>
      <ul className="grid">
        {shown.map((job) => (
          <Sheet key={job.id} job={job} onError={onNotice} />
        ))}
      </ul>
      {playlist && !shown.length && (
        <p className="empty">Nothing here yet. Choose “Add to playlist” in a document's menu.</p>
      )}
      {naming && (
        <PlaylistDialog
          rename={naming === "rename" ? playlist : undefined}
          onCreate={setPicked}
          onClose={() => setNaming(null)}
        />
      )}
      {clearing && (
        <ActionSheet
          title="Clear library?"
          message="Your PDFs stay where they are."
          action="Clear library"
          onClose={(confirmed) => {
            setClearing(false);
            if (confirmed) clearFinished();
          }}
        />
      )}
    </>
  );
}
