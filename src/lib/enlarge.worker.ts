import { enlarge } from "./enlarge";

self.onmessage = async ({ data }: MessageEvent<{ id: number; bytes: Uint8Array<ArrayBuffer> }>) => {
  try {
    const result = await enlarge(data.bytes);
    self.postMessage({ id: data.id, result }, { transfer: [result] });
  } catch {
    self.postMessage({ id: data.id });
  }
};
