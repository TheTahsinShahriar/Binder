import type { CSSProperties } from "react";
import type { Job } from "../lib/queue";

/** A colour wash from the cover being downloaded. With nothing downloading, the app is plain black or white. */
export function Glow({ jobs }: { jobs: Job[] }) {
  // The same pick as the player bar: what is running, else what runs next.
  const busy = jobs.filter((job) => job.status === "working" || job.status === "waiting");
  const job = busy.find((item) => item.status === "working") ?? busy[busy.length - 1];
  const { hue, saturation } = job?.tone ?? { hue: 255, saturation: 45 };
  return (
    <div
      className={job ? "glow on" : "glow"}
      aria-hidden="true"
      style={{ "--hue": hue, "--sat": `${saturation}%` } as CSSProperties}
    />
  );
}
