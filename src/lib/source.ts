// Where the reader gets its pages: a saved PDF, or Scribd itself, a page at a time.
import { readFile } from "@tauri-apps/plugin-fs";
// The legacy build also runs on the older web views some phones have.
import { getDocument as openBytes, GlobalWorkerOptions, TextLayer, type PDFDocumentProxy, type PDFPageProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { buildPdf } from "./pdf";
import { getDocument, type ScribdDocument } from "./scribd";

GlobalWorkerOptions.workerSrc = worker;

/** Lays the page's words, unseen, over its picture, so they can be selected and copied. */
export async function addText(page: PDFPageProxy, container: HTMLElement) {
  const text = new TextLayer({ textContentSource: page.streamTextContent(), container, viewport: page.getViewport({ scale: 1 }) });
  await text.render();
}

export interface Source {
  count: number;
  page: (number: number) => Promise<PDFPageProxy>;
  close: () => void;
}

export async function savedSource(path: string): Promise<Source> {
  const task = openBytes({ data: new Uint8Array(await readFile(path)) });
  const pdf = await task.promise;
  return { count: pdf.numPages, page: (number) => pdf.getPage(number), close: () => void task.destroy() };
}

// Pages already fetched are kept, so scrolling back costs nothing.
const KEPT = 40;

/** Each page is built the way a download builds it, when you get to it. */
export async function onlineSource(url: string): Promise<Source & { doc: ScribdDocument }> {
  const doc = await getDocument(url);
  const stop = new AbortController();
  const built = new Map<number, Promise<PDFDocumentProxy>>();
  const build = async (number: number) => {
    const one = { ...doc, pages: [doc.pages[number - 1]] };
    const bytes = await buildPdf(one, () => {}, stop.signal, { cover: number === 1, enlarge: false });
    return openBytes({ data: bytes }).promise;
  };
  return {
    doc,
    count: doc.pages.length,
    page: async (number) => {
      let pdf = built.get(number);
      if (!pdf) {
        pdf = build(number);
        built.set(number, pdf);
        // A page that failed is tried again the next time it comes into view.
        pdf.catch(() => built.delete(number));
        if (built.size > KEPT) {
          const [oldest, gone] = built.entries().next().value!;
          built.delete(oldest);
          void gone.then((old) => old.loadingTask.destroy(), () => {});
        }
      }
      return (await pdf).getPage(1);
    },
    close: () => {
      stop.abort();
      for (const pdf of built.values()) void pdf.then((old) => old.loadingTask.destroy(), () => {});
    },
  };
}
