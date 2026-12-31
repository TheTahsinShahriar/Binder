// Spreads the image work over several cores and keeps it off the UI thread.
// Node (the command-line tool) has no Worker, so it does the work in place.

import { enlarge } from "./enlarge";

type Reply = (result?: ArrayBuffer) => void;

const workers: Worker[] = [];
const waiting = new Map<number, Reply>();
let count = 0;

function start(): Worker {
  const worker = new Worker(new URL("./enlarge.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }: MessageEvent<{ id: number; result?: ArrayBuffer }>) => {
    waiting.get(data.id)?.(data.result);
    waiting.delete(data.id);
  };
  // A worker that cannot run must not leave downloads waiting for ever.
  worker.onerror = () => {
    waiting.forEach((reply) => reply());
    waiting.clear();
  };
  return worker;
}

export function enlargeInBackground(bytes: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  if (typeof Worker === "undefined") return enlarge(bytes);
  const size = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 2));
  const id = count++;
  const worker = (workers[id % size] ??= start());
  return new Promise((resolve, reject) => {
    waiting.set(id, (result) => (result ? resolve(result) : reject(new Error("Could not process an image"))));
    worker.postMessage({ id, bytes });
  });
}
