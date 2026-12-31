// Gives Node the two browser image APIs the PDF engine uses.
import { createCanvas, loadImage } from "@napi-rs/canvas";

class Canvas {
  constructor(width: number, height: number) {
    const canvas = createCanvas(width, height);
    return Object.assign(canvas, {
      convertToBlob: async ({ quality = 0.9 }) => new Blob([new Uint8Array(await canvas.encode("jpeg", quality * 100))]),
    }) as unknown as Canvas;
  }
}

Object.assign(globalThis, {
  OffscreenCanvas: Canvas,
  createImageBitmap: async (blob: Blob) =>
    Object.assign(await loadImage(Buffer.from(await blob.arrayBuffer())), { close() {} }),
});
