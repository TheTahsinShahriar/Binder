import type { Job } from "./queue";
import { saveFile } from "./save";

/** A spreadsheet of the history. The link column can be imported again. */
export function exportHistory(jobs: Job[], folder: string | null): Promise<string> {
  const cell = (value: unknown) => {
    const text = String(value ?? "");
    // Stop a title from being run as a formula when the file is opened.
    return `"${(/^[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
  };
  const rows = jobs.map((job) =>
    [job.title, job.url, job.pages, job.size, job.path, job.finishedAt && new Date(job.finishedAt).toISOString()].map(cell).join(","),
  );
  const csv = `\ufeffTitle,Link,Pages,Bytes,File,Saved\n${rows.join("\n")}\n`;
  return saveFile("Binder history", "csv", new TextEncoder().encode(csv), folder);
}
