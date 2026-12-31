import { remove, retryFailed, setPaused, unqueue, usePaused, type Job } from "../lib/queue";
import { Icon } from "./Icon";
import { detail, Sheet, trimmed, useJobMenu } from "./Sheet";

const opened = Date.now();

/** The queue as it is shown: the current document, what follows, what failed and what finished. */
export function splitQueue(jobs: Job[]) {
  const working = jobs.filter((job) => job.status === "working");
  const queued = jobs.filter((job) => job.status === "waiting");
  // The one on show at the top: what is downloading, or what will be next.
  const current: Job | undefined = working[0] ?? queued[queued.length - 1];
  return {
    current,
    queued,
    // The rest of the queue is listed in the order it will run.
    next: [...working, ...queued.slice().reverse()].filter((job) => job !== current),
    failed: jobs.filter((job) => job.status === "error"),
    // What has finished since the app was opened stays in view for a while.
    finished: jobs.filter((job) => job.status === "done" && (job.finishedAt ?? 0) > opened).slice(0, 8),
  };
}

/** The current document, large, with its controls. */
export function NowPlaying({ job, jobs, onError }: { job: Job; jobs: Job[]; onError: (message: string) => void }) {
  const paused = usePaused();
  const { queued } = splitQueue(jobs);
  const { show, menu } = useJobMenu(job, onError, {
    current: true,
    extra:
      queued.length > 1
        ? [{ icon: "close", label: "Cancel everything queued", run: () => unqueue(new Set(queued.map((item) => item.id))) }]
        : [],
  });

  return (
    <aside className="playing" onContextMenu={show}>
      <div className="art">
        {job.cover ? <img src={job.cover} alt="" style={trimmed(job)} /> : <Icon name="file" size={24} />}
      </div>
      <h1>{job.title}</h1>
      <p>{paused ? "Paused" : detail(job)}</p>
      {job.progress > 0 && <progress value={job.progress} aria-label={`Progress of ${job.title}`} />}
      <div className="round">
        <button aria-label={paused ? "Resume" : "Pause"} title={paused ? "Resume" : "Pause"} onClick={() => setPaused(!paused)}>
          <Icon name={paused ? "play" : "pause"} size={24} />
        </button>
        <button aria-label="Skip this document" title="Skip this document" onClick={() => remove(job.id)}>
          <Icon name="skip" size={24} />
        </button>
        <button aria-label="Options" aria-haspopup="menu" onClick={show}>
          <Icon name="more" size={24} />
        </button>
      </div>
      {menu}
    </aside>
  );
}

export function QueueLists({ jobs, onError }: { jobs: Job[]; onError: (message: string) => void }) {
  const { next, failed, finished } = splitQueue(jobs);
  const section = (title: string, items: Job[], retry = false) =>
    items.length > 0 && (
      <>
        <div className={title === "Up next" ? "bar next" : "bar"}>
          <h2>{title}</h2>
          {retry && <button className="outline" onClick={retryFailed}>Retry all</button>}
        </div>
        <ul className="list">
          {items.map((job) => (
            <Sheet key={job.id} job={job} onError={onError} />
          ))}
        </ul>
      </>
    );
  return (
    <>
      {section("Up next", next)}
      {section("Failed", failed, true)}
      {section("Just saved", finished)}
    </>
  );
}
