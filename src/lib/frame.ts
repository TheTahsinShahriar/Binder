// Finds a white border round a cover by looking at its pixels, so it makes no difference
// whether the margin belongs to the page or is painted into the picture.

export interface Frame {
  /** Each margin as a share of the width or height. */
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export function findFrame(data: Uint8ClampedArray, width: number, height: number, skip?: (x: number, y: number) => boolean): Frame | undefined {
  const white = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return Math.min(data[i], data[i + 1], data[i + 2]) > 215;
  };
  /** A line of the margin is white all but a few stray pixels. */
  const blank = (length: number, at: (i: number) => [number, number]) => {
    let ink = 0;
    for (let i = 0; i < length; i++) {
      const [x, y] = at(i);
      if (!skip?.(x, y) && !white(x, y)) ink++;
    }
    return ink <= length * 0.015;
  };

  let top = 0, bottom = 0, left = 0, right = 0;
  while (top < height / 2 && blank(width, (x) => [x, top])) top++;
  while (bottom < height / 2 && blank(width, (x) => [x, height - 1 - bottom])) bottom++;
  while (left < width / 2 && blank(height, (y) => [left, y])) left++;
  while (right < width / 2 && blank(height, (y) => [width - 1 - right, y])) right++;

  const w = width - left - right;
  const h = height - top - bottom;
  const sides = [top / height, right / width, bottom / height, left / width];
  // Slivers are trimmed on whichever side they are. A wider margin only counts as a
  // frame when it goes all the way round, or it may well be part of the design.
  const sliver = Math.max(...sides) < 0.03;
  if (Math.max(...sides) === 0 || (!sliver && Math.min(...sides) === 0) || (w * h) / (width * height) < 0.4) return;
  let ink = 0;
  for (let y = top; y < height - bottom; y++) for (let x = left; x < width - right; x++) if (!white(x, y)) ink++;
  // A picture fills its frame. A page of text is mostly white inside too, and keeps its margins.
  if (ink < w * h * 0.5) return;
  // A deep band beside hairlines, such as a white title strip, is the design and stays.
  if (Math.min(...sides) < 0.015 && Math.max(...sides) > 0.1) {
    if (top > height * 0.015) top = 0;
    if (right > width * 0.015) right = 0;
    if (bottom > height * 0.015) bottom = 0;
    if (left > width * 0.015) left = 0;
  }
  // One pixel further in, so that no pale line is left along an edge.
  const past = (pixels: number, size: number) => (pixels ? (pixels + 1) / size : 0);
  return { top: past(top, height), right: past(right, width), bottom: past(bottom, height), left: past(left, width) };
}
