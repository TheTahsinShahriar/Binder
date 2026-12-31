import { fetch } from "@tauri-apps/plugin-http";

export interface Tone {
  hue: number;
  /** Zero to 100. A plain black-and-white page gives a grey glow. */
  saturation: number;
  /** A CSS inset() that trims a white frame off the thumbnail. */
  trim?: string;
}

/** The share of each edge that is plain white, when all four edges have some. */
function frame(data: Uint8ClampedArray, width: number, height: number): string | undefined {
  let left = width, top = height, right = -1, bottom = -1, inked = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (Math.min(data[i], data[i + 1], data[i + 2]) > 240) continue;
      // Scribd stamps a "PDF" badge into the corner of its thumbnails, border or not.
      if (x < width * 0.32 && y < height * 0.14) continue;
      inked++;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  const edges = [top / height, (width - 1 - right) / width, (height - 1 - bottom) / height, left / width];
  const share = ((right - left) * (bottom - top)) / (width * height);
  // A picture fills its frame; a page of text is mostly white inside it too, and keeps its margins.
  const filled = inked / ((right - left + 1) * (bottom - top + 1));
  if (Math.min(...edges) < 0.03 || share < 0.4 || filled < 0.5) return undefined;
  return `inset(${edges.map((edge) => `${(edge * 100).toFixed(1)}%`).join(" ")})`;
}

/** The main colour of a cover, for the glow behind the app. */
export async function coverTone(url: string): Promise<Tone | undefined> {
  try {
    const bitmap = await createImageBitmap(await (await fetch(url)).blob());
    const width = 96, height = 128;
    const context = new OffscreenCanvas(width, height).getContext("2d")!;
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const { data } = context.getImageData(0, 0, width, height);
    // Average the hues as directions, so that reds either side of zero don't cancel out.
    let x = 0, y = 0, weight = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      if (chroma < 40) continue;
      const angle = Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b);
      x += Math.cos(angle) * chroma;
      y += Math.sin(angle) * chroma;
      weight += chroma;
    }
    const share = weight / (width * height * 255);
    return {
      hue: Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360),
      saturation: Math.round(Math.min(75, share * 600)),
      trim: frame(data, width, height),
    };
  } catch {
    return undefined;
  }
}
