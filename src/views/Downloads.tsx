import icon from "../../app-icon.svg";
import { Profiles } from "../components/Profiles";
import { NowPlaying, QueueLists, splitQueue } from "../components/Queue";
import type { Job } from "../lib/queue";

export function Downloads({ jobs, onError, onProfile }: {
  jobs: Job[];
  onError: (message: string) => void;
  onProfile: (url: string) => void;
}) {
  const { current, failed, finished } = splitQueue(jobs);

  if (!current && !failed.length && !finished.length) {
    return (
      <>
      <section className="start">
        <img src={icon} alt="" width={96} height={96} />
        <h1>Read and save Scribd</h1>
        <p>Paste a document or a whole profile above. Read it here, or save clean PDFs you can search.</p>
      </section>
      <Profiles onOpen={onProfile} />
      </>
    );
  }

  return (
    <div className={current ? "playlist" : undefined}>
      {current && <NowPlaying job={current} jobs={jobs} onError={onError} />}
      <div>
        <QueueLists jobs={jobs} onError={onError} />
        <Profiles onOpen={onProfile} />
      </div>
    </div>
  );
}
