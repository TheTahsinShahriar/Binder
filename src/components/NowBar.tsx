import { useRef, type CSSProperties } from "react";
import { forgetReading, read, turnPage, useLastRead, useReaderOpen } from "../lib/reading";
import { remove, setPaused, usePaused, type Job } from "../lib/queue";
import { Icon } from "./Icon";
import { detail, trimmed, useJobMenu } from "./Sheet";

/** The download in progress, where a music app keeps its player. */
export function NowBar({ jobs, floating, onOpen, onError, onProfile }: {
  jobs: Job[];
  /** Also float the cover in the corner, for screens that don't show it. */
  floating: boolean;
  onOpen: () => void;
  onError: (message: string) => void;
  onProfile: (url: string) => void;
}) {
  const paused = usePaused();
  const reading = useReaderOpen();
  const touched = useRef(0);
  const busy = jobs.filter((job) => job.status === "working" || job.status === "waiting");
  // The queue runs oldest first, so the next one up is at the end.
  const job = busy.find((item) => item.status === "working") ?? busy[busy.length - 1];
  const { show, menu } = useJobMenu(job, onError, { current: true });
  // While you read, the bar is about the document in front of you.
  if (reading || !job) return <ReadingBar open={reading} onProfile={onProfile} />;

  return (
    <>
    {floating && job.cover && (
      <button className="float" aria-label={`Show the player for ${job.title}`} title={job.title} onClick={onOpen} onContextMenu={show}>
        <img src={job.cover} alt="" style={trimmed(job)} />
      </button>
    )}
    <aside
      className="now"
      onContextMenu={show}
      // A tap anywhere but the controls opens it up, and so does a swipe upwards.
      onClick={(e) => {
        if (!(e.target as Element).closest("button:not(.art), .scrim, .menu")) onOpen();
      }}
      onTouchStart={(e) => (touched.current = e.touches[0].clientY)}
      onTouchEnd={(e) => {
        if (touched.current - e.changedTouches[0].clientY > 40) onOpen();
      }}
      aria-label="Current download"
      // The phone layout tints its mini player from the cover.
      style={{ "--hue": job.tone?.hue ?? 255, "--sat": `${job.tone?.saturation ?? 30}%` } as CSSProperties}
    >
        <span className="track">
          <i style={{ transform: `scaleX(${job.progress})` }} />
        </span>
        <div className="controls">
          <button aria-label={paused ? "Resume" : "Pause"} onClick={() => setPaused(!paused)}>
            <Icon name={paused ? "play" : "pause"} size={24} />
          </button>
          <button aria-label="Skip this document" title="Skip this document" onClick={() => remove(job.id)}>
            <Icon name="skip" size={24} />
          </button>
          <span>{busy.length} left</span>
        </div>
        <div className="current">
          <button className="art" aria-label={`Show or hide the player for ${job.title}`}>
            {job.cover ? <img src={job.cover} alt="" style={trimmed(job)} /> : <Icon name="file" size={24} />}
          </button>
          <span className="names">
            <strong>{job.title}</strong>
            <span>
              <By author={job.author} onProfile={onProfile} />
              {paused ? "Paused" : detail(job)}
            </span>
          </span>
        </div>
        <button className="options" aria-label="Options" aria-haspopup="menu" onClick={show}>
        <Icon name="more" size={24} />
      </button>
      {menu}
    </aside>
    </>
  );
}

/** The uploader's name, which opens their profile. */
function By({ author, onProfile }: { author?: Job["author"]; onProfile: (url: string) => void }) {
  if (!author) return null;
  return (
    <>
      <button className="by" onClick={() => onProfile(author.url)}>{author.name}</button>
      {" • "}
    </>
  );
}

/** With nothing downloading, the bar holds your place in the last document you read. */
function ReadingBar({ open, onProfile }: { open: boolean; onProfile: (url: string) => void }) {
  const reading = useLastRead();
  if (!reading) return null;
  const { doc, page } = reading;

  return (
    <aside
      className="now reading"
      aria-label={open ? "Reading" : "Continue reading"}
      onClick={(e) => {
        if ((e.target as Element).closest("button:not(.art)")) return;
        if (open) window.history.back();
        else read(doc);
      }}
    >
      <span className="track">
        <i style={{ transform: `scaleX(${page / (doc.pages || 1)})` }} />
      </span>
      <div className="controls">
        {open ? (
          <>
            <button aria-label="Previous page" title="Previous page" onClick={() => turnPage(page - 1)}>
              <Icon name="previous" size={24} />
            </button>
            <button aria-label="Next page" title="Next page" onClick={() => turnPage(page + 1)}>
              <Icon name="skip" size={24} />
            </button>
          </>
        ) : (
          <button aria-label="Dismiss" title="Dismiss" onClick={forgetReading}>
            <Icon name="close" size={24} />
          </button>
        )}
      </div>
      <div className="current">
        <button className="art" aria-label={open ? "Close the reader" : `Continue reading ${doc.title}`}>
          {doc.cover ? <img src={doc.cover} alt="" style={trimmed(doc)} /> : <Icon name="file" size={24} />}
        </button>
        <span className="names">
          <strong>{doc.title}</strong>
          <span>
            <By author={doc.author} onProfile={onProfile} />
            Page {page}{doc.pages > 0 && ` of ${doc.pages}`}
          </span>
        </span>
      </div>
    </aside>
  );
}
