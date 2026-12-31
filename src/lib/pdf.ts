// Rebuilds each page as vector PDF: the page's images plus the text layer drawn
// with the document's own fonts, so it stays selectable. Images keep their original
// bytes, except on scanned pages, which are smoothed and enlarged (see enlarge.ts).

import fontkit from "@pdf-lib/fontkit";
import {
  PDFDocument, PDFFont, PDFImage, PDFName, PDFPage, StandardFonts,
  beginText, clip, endPath, endText, popGraphicsState, pushGraphicsState, rectangle,
  rgb, setCharacterSpacing, setFillingColor, setFontAndSize, setTextMatrix, showText,
} from "pdf-lib";
import { enlargeInBackground } from "./enlarger";
import { findFrame } from "./frame";
import type { ScribdDocument } from "./scribd";

const PT = 0.75; // CSS px -> PDF points
const TEXT_SCALE = 0.2; // Scribd lays text out at 5x
const CONCURRENCY = 8;

interface Font {
  pdf: PDFFont;
  has: (codePoint: number) => boolean;
  /** Distance from the top of a line box to the baseline, in em. */
  baseline: number;
}

interface Style {
  font?: string;
  size: number;
  color: string;
  letter: number;
  word: number;
}

interface Pen {
  x: number;
  top: number;
}

async function request(url: string, signal?: AbortSignal): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { signal });
      if (res.ok) return res;
      throw new Error(`Download failed (${res.status})`);
    } catch (error) {
      if (attempt === 2 || signal?.aborted) throw error;
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
}

/** Runs `task` over `items` with limited concurrency, keeping order. */
async function pool<T, R>(items: T[], task: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await task(items[i]);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return results;
}

/** Lets the UI repaint. Unlike a timer, this is not slowed down in a hidden window. */
const breathe = () =>
  new Promise<void>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });

async function loadFonts(pdf: PDFDocument, url: string | null, signal?: AbortSignal): Promise<Map<string, Font>> {
  const fonts = new Map<string, Font>();
  if (!url) return fonts;
  pdf.registerFontkit(fontkit);
  const css = await (await request(url, signal)).text();
  for (const [, data, name] of css.matchAll(/base64,([^)]+)\)[^}]*?font-family:\s*(\w+)/g)) {
    try {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const face = fontkit.create(bytes);
      fonts.set(name, {
        pdf: await pdf.embedFont(bytes),
        has: (cp) => face.hasGlyphForCodePoint(cp),
        baseline: 0.5 + (face.ascent + face.descent) / (2 * face.unitsPerEm),
      });
    } catch {
      // A broken font falls back to Helvetica.
    }
  }
  return fonts;
}

async function loadImage(pdf: PDFDocument, url: string, scanned: boolean, signal?: AbortSignal): Promise<PDFImage> {
  const bytes = new Uint8Array(await (await request(url, signal)).arrayBuffer());
  if (scanned) {
    try {
      return await pdf.embedJpg(await enlargeInBackground(bytes));
    } catch {
      // Keep the original if this device cannot process it.
    }
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return pdf.embedJpg(bytes);
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return pdf.embedPng(bytes);
  const bitmap = await createImageBitmap(new Blob([bytes]));
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  const png = await canvas.convertToBlob({ type: "image/png" });
  return pdf.embedPng(await png.arrayBuffer());
}

const assetUrl = (url: string) =>
  url.replace(/^https?:\/\/html\d*\.(scribd|scribdassets)\.com/, "https://html.scribdassets.com");

async function loadPage(source: string | Element, signal?: AbortSignal): Promise<Element> {
  if (typeof source !== "string") {
    const wrapper = document.createElement("div");
    wrapper.append(source.cloneNode(true));
    return wrapper;
  }
  const url = source;
  const jsonp = await (await request(url, signal)).text();
  const html: string = JSON.parse(jsonp.slice(jsonp.indexOf("["), jsonp.lastIndexOf("]") + 1))[0];
  return new DOMParser().parseFromString(html, "text/html").body;
}

const px = (value: string | undefined) => (value ? parseFloat(value) : undefined);

function parseColor(value: string) {
  const hex = value.match(/^#([0-9a-f]{6}|[0-9a-f]{3})$/i)?.[1];
  if (hex) {
    const full = hex.length === 3 ? hex.replace(/./g, "$&$&") : hex;
    const n = parseInt(full, 16);
    return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }
  const [r, g, b] = value.match(/\d+/g)?.map(Number) ?? [0, 0, 0];
  return rgb((r || 0) / 255, (g || 0) / 255, (b || 0) / 255);
}

/**
 * The part of the cover page inside its white border, if it has one. The page is put
 * together small and looked at, because the border is often painted into the picture.
 */
async function coverArea(tiles: HTMLElement[], width: number, height: number, signal?: AbortSignal) {
  if (!tiles.length) return;
  const w = 480;
  const scale = w / width;
  const h = Math.round(height * scale);
  const context = new OffscreenCanvas(w, h).getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, w, h);
  for (const el of tiles) {
    const blob = await (await request(assetUrl(el.getAttribute("orig")!), signal)).blob();
    const bitmap = await createImageBitmap(blob);
    const x = px(el.style.left) ?? 0;
    const y = px(el.style.top) ?? 0;
    const tw = px(el.style.width) ?? bitmap.width;
    const th = px(el.style.height) ?? bitmap.height;
    const rect = el.style.clip.match(/-?[\d.]+/g)?.map(Number);
    const [top, right, bottom, left] = rect?.length === 4 ? rect : [0, tw, th, 0];
    context.save();
    context.beginPath();
    context.rect((x + left) * scale, (y + top) * scale, (right - left) * scale, (bottom - top) * scale);
    context.clip();
    context.drawImage(bitmap, x * scale, y * scale, tw * scale, th * scale);
    context.restore();
    bitmap.close();
  }
  return findFrame(context.getImageData(0, 0, w, h).data, w, h);
}

class PageWriter {
  private keys = new Map<PDFFont, PDFName>();

  constructor(
    private page: PDFPage,
    private height: number,
    private fonts: Map<string, Font>,
    private fallback: Font,
  ) {}

  image(image: PDFImage, el: HTMLElement) {
    const { left, top, width, height, clip: css } = el.style;
    const x = px(left) ?? 0;
    const y = px(top) ?? 0;
    const w = px(width) ?? image.width;
    const h = px(height) ?? image.height;
    const rect = css.match(/-?[\d.]+/g)?.map(Number);
    const [ct, cr, cb, cl] = rect?.length === 4 ? rect : [0, w, h, 0];

    this.page.pushOperators(
      pushGraphicsState(),
      rectangle((x + cl) * PT, (this.height - y - cb) * PT, (cr - cl) * PT, (cb - ct) * PT),
      clip(),
      endPath(),
    );
    this.page.drawImage(image, { x: x * PT, y: (this.height - y - h) * PT, width: w * PT, height: h * PT });
    this.page.pushOperators(popGraphicsState());
  }

  /** Walks the text layer, advancing a pen the way the browser's inline layout would. */
  text(el: Element, inherited: Style, pen: Pen) {
    const style = { ...inherited };
    const css = (el as HTMLElement).style;
    const cls = el.className;
    style.font = cls.match(/\bff\d+\b/)?.[0] ?? style.font;
    style.size = px(css.fontSize) ?? style.size;
    style.color = css.color || style.color;
    style.letter = px(css.letterSpacing) ?? style.letter;
    style.word = px(css.wordSpacing) ?? style.word;

    if (cls === "a" || cls === "g") {
      pen = { x: px(css.left) ?? 0, top: px(css.top) ?? 0 };
    }
    pen.x += px(css.marginLeft) ?? -Number(cls.match(/^l(\d+)$/)?.[1] ?? 0);

    // Spacer spans: fixed width, no text.
    const spacer = cls.match(/^w(\d*)$/);
    if (spacer) {
      pen.x += px(css.width) ?? Number(spacer[1] || 0);
      return;
    }

    for (const child of el.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE) this.text(child as Element, style, pen);
      else if (child.nodeType === Node.TEXT_NODE) this.run(child.textContent!.replace(/[\r\n]/g, ""), style, pen);
    }
  }

  private run(text: string, style: Style, pen: Pen) {
    if (!text || !style.size) return;
    const font = (style.font && this.fonts.get(style.font)) || this.fallback;

    for (const word of text.split(/([ \u00a0])/)) {
      if (!word) continue;
      if (word === " " || word === "\u00a0") {
        const space = font.has(32) ? font.pdf.widthOfTextAtSize(" ", style.size) : style.size / 4;
        pen.x += space + style.letter + style.word;
        continue;
      }
      const chars = [...word];
      const face = chars.every((c) => font.has(c.codePointAt(0)!)) ? font : this.fallback;
      const safe = face === this.fallback ? chars.filter((c) => face.has(c.codePointAt(0)!)).join("") : word;
      if (safe) this.draw(safe, face, style, pen);
      pen.x += face.pdf.widthOfTextAtSize(safe, style.size) + style.letter * chars.length;
    }
  }

  private draw(text: string, font: Font, style: Style, pen: Pen) {
    let key = this.keys.get(font.pdf);
    if (!key) {
      key = this.page.node.newFontDictionary(font.pdf.name, font.pdf.ref);
      this.keys.set(font.pdf, key);
    }
    const scale = TEXT_SCALE * PT;
    const baseline = pen.top + style.size * font.baseline;
    this.page.pushOperators(
      beginText(),
      setFillingColor(parseColor(style.color)),
      setFontAndSize(key, style.size * scale),
      setCharacterSpacing(style.letter * scale),
      setTextMatrix(1, 0, 0, 1, pen.x * scale, this.height * PT - baseline * scale),
      showText(font.pdf.encodeText(text)),
      endText(),
    );
  }
}

export async function buildPdf(
  doc: ScribdDocument,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
  /** The reader builds single pages: only page one is a cover, and speed beats enlarging. */
  { cover: isCover = true, enlarge = true } = {},
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(doc.title);

  const images = new Map<string, Promise<PDFImage>>();
  let loaded = 0;

  const [fonts, pages] = await Promise.all([
    loadFonts(pdf, doc.fontsUrl, signal),
    pool(doc.pages, async (source) => {
      const body = await loadPage(source, signal);
      const scanned = enlarge && !body.querySelector(".text_layer")?.textContent?.trim();
      const tiles = await Promise.all(
        [...body.querySelectorAll<HTMLElement>("img[orig]")].map(async (el) => {
          const src = assetUrl(el.getAttribute("orig")!);
          if (!images.has(src)) images.set(src, loadImage(pdf, src, scanned, signal));
          return { el, image: await images.get(src)! };
        }),
      );
      onProgress((++loaded / doc.pages.length) * 0.8);
      return { body, tiles };
    }),
  ]);

  const helvetica = await pdf.embedFont(StandardFonts.Helvetica);
  const charset = new Set(helvetica.getCharacterSet());
  const fallback: Font = { pdf: helvetica, has: (cp) => charset.has(cp), baseline: 0.82 };

  for (const [i, { body, tiles }] of pages.entries()) {
    signal?.throwIfAborted();
    const root = body.querySelector<HTMLElement>(".newpage");
    const width = px(root?.style.width) ?? 902;
    const height = px(root?.style.height) ?? 1167;
    const page = pdf.addPage([width * PT, height * PT]);
    const writer = new PageWriter(page, height, fonts, fallback);

    for (const { el, image } of tiles) writer.image(image, el);
    const layer = body.querySelector(".text_layer");
    if (layer) writer.text(layer, { size: 0, color: "#000", letter: 0, word: 0 }, { x: 0, top: 0 });

    // The cover is trimmed to its picture. Only the page box changes, so nothing is resampled.
    if (isCover && i === 0 && !layer?.textContent?.trim()) {
      // Not being able to look is no reason to lose the document.
      const frame = await coverArea(tiles.map((tile) => tile.el), width, height, signal).catch(() => undefined);
      if (frame) {
        page.setMediaBox(
          frame.left * width * PT,
          frame.bottom * height * PT,
          (1 - frame.left - frame.right) * width * PT,
          (1 - frame.top - frame.bottom) * height * PT,
        );
      }
    }

    onProgress(0.8 + ((i + 1) / pages.length) * 0.2);
    if (i % 10 === 9) await breathe();
  }

  return pdf.save();
}
