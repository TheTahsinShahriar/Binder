import { memo, useCallback, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { read } from "../lib/reading";
import { enqueue, prioritize, remove, retry, type Job } from "../lib/queue";
import { isAndroid, openPdf } from "../lib/save";
import { Icon } from "./Icon";
import { Menu, type MenuItem, type Point } from "./Menu";
import { PlaylistDialog } from "./PlaylistDialog";

const sizeOf = (bytes: number) =>
  bytes < 1048576 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;

/** Shows a framed thumbnail without its white border. */
export const trimmed = (job: Pick<Job, "tone">) => ({ objectViewBox: job.tone?.trim }) as CSSProperties;

export function detail(job: Job) {
  if (job.status === "error") return job.error;
  if (job.status === "waiting") return "Queued";
  if (job.status === "working") {
    if (!job.pages) return "Reading the document";
    if (job.progress < 0.8) return `Page ${Math.round((job.progress / 0.8) * job.pages)} of ${job.pages}`;
    return "Building the PDF";
  }
  const missing = job.missing > 0 ? `, ${job.missing} not public` : "";
  return `${job.pages} ${job.pages === 1 ? "page" : "pages"}${missing}`;
}

/** The menu for a document: from its button, or a right-click. */
export function useJobMenu(
  job: Job | undefined,
  onError: (message: string) => void,
  /** The document being downloaded has nothing to jump ahead of. */
  { current = false, extra = [] as MenuItem[] } = {},
) {
  const [at, setAt] = useState<Point | null>(null);
  const close = useCallback(() => setAt(null), []);
  const [filing, setFiling] = useState(false);
  const gone = () => onError("That file has been moved or deleted.");

  const show = (e: MouseEvent) => {
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    // Right-clicks open where the pointer is; a button opens under itself.
    setAt(e.type === "contextmenu" ? { x: e.clientX, y: e.clientY } : { x: box.right - 240, y: box.bottom + 4 });
  };

  if (!job) return { show, menu: null };
  const items: MenuItem[] = [];
  const add = (icon: MenuItem["icon"], label: string, run: () => void) => items.push({ icon, label, run });
  const busy = job.status === "working" || job.status === "waiting";
  if (job.status !== "done") add("read", "Read online", () => read(job));
  if (job.status === "done") {
    add("read", "Read", () => read(job));
    add("openInNew", "Open in another app", () => void openPdf(job.path!).catch(gone));
  }
  if (job.status === "done") add("playlist", "Add to playlist", () => setFiling(true));
  if (job.path && window.BinderAndroid) add("share", "Share PDF", () => window.BinderAndroid!.share(job.path!));
  if (job.path && !isAndroid) add("folderOpen", "Show in folder", () => void revealItemInDir(job.path!).catch(gone));
  if (job.status === "waiting" && !current) add("top", "Download next", () => prioritize(job.id));
  if (job.status === "error") add("refresh", "Try again", () => retry(job.id));
  if (job.status === "done") add("download", "Download again", () => void enqueue([{ url: job.url, title: job.title, from: job.from }]));
  add("link", "Copy Scribd link", () => void navigator.clipboard.writeText(job.url));
  add("close", busy ? "Cancel download" : "Remove (keeps the file)", () => remove(job.id));

  return {
    show,
    menu: (
      <>
        {at && <Menu at={at} title={job.title} onClose={close} items={[...items, ...extra]} />}
        {filing && <PlaylistDialog doc={job.id} onClose={() => setFiling(false)} />}
      </>
    ),
  };
}

export const Sheet = memo(function Sheet({ job, onError }: { job: Job; onError: (message: string) => void }) {
  const { show, menu } = useJobMenu(job, onError);
  const open = () => job.path && read(job);

  const swipe = useRef<{ x: number; y: number; dx: number } | null>(null);
  const slide = (e: PointerEvent<HTMLLIElement>) => {
    const start = swipe.current;
    if (!start) return;
    const dx = Math.min(0, e.clientX - start.x);
    // Mostly sideways, or the list is being scrolled.
    if (Math.abs(e.clientY - start.y) > Math.abs(dx)) return;
    start.dx = dx;
    e.currentTarget.style.transition = "none";
    e.currentTarget.style.transform = `translateX(${dx}px)`;
  };
  const settle = (e: PointerEvent<HTMLLIElement>) => {
    const far = (swipe.current?.dx ?? 0) < -110;
    swipe.current = null;
    e.currentTarget.style.transition = "";
    e.currentTarget.style.transform = "";
    if (far && e.type === "pointerup") remove(job.id);
  };

  return (
    <>
      <li
        className={`doc ${job.status}`}
        onContextMenu={show}
        onPointerDown={(e) => {
          if (e.pointerType === "touch") swipe.current = { x: e.clientX, y: e.clientY, dx: 0 };
        }}
        onPointerMove={slide}
        onPointerUp={settle}
        onPointerCancel={settle}
      >
        <div className="page">
          <button className="cover" onClick={open} disabled={job.status !== "done"} aria-label={`Open ${job.title}`}>
            {job.cover ? <img src={job.cover} alt="" loading="lazy" style={trimmed(job)} /> : <Icon name="file" size={24} />}
          </button>
        </div>

        <button className="info" onClick={open} disabled={job.status !== "done"} tabIndex={-1}>
          <h3 title={job.title}>{job.title}</h3>
          <p title={job.error}>{detail(job)}</p>
          {job.status === "working" && <progress value={job.progress} aria-label={`Progress of ${job.title}`} />}
        </button>

        {job.status === "done" && <span className="size">{sizeOf(job.size)}</span>}

        <div className="actions">
          {job.status === "error" && (
            <button onClick={() => retry(job.id)} aria-label="Try again" title="Try again">
              <Icon name="refresh" size={24} />
            </button>
          )}
          <button className="more" onClick={show} aria-label={`Options for ${job.title}`} aria-haspopup="menu">
            <Icon name="more" size={24} />
          </button>
        </div>
      </li>
      {menu}
    </>
  );
});
