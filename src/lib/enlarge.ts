const ENLARGE = 2.5; // scans come at about 93 DPI, so this gives about 230

/**
 * A scanned page is its text, and many PDF readers show a small image as raw
 * blocks when zoomed. Resampling it here gives smooth letters in every reader,
 * and clearing the near-white haze removes the JPEG speckle around them.
 */
export async function enlarge(bytes: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  const bitmap = await createImageBitmap(new Blob([bytes]));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * ENLARGE), Math.round(bitmap.height * ENLARGE));
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = new Uint32Array(image.data.buffer);
  for (let i = 0; i < pixels.length; i++) {
    const p = pixels[i];
    if ((p & 255) > 236 && ((p >>> 8) & 255) > 236 && ((p >>> 16) & 255) > 236) pixels[i] = 0xffffffff;
  }
  context.putImageData(image, 0, 0);
  return (await canvas.convertToBlob({ type: "image/jpeg", quality: 0.82 })).arrayBuffer();
}
