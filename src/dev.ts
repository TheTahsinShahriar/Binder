// Lets `npm run web:dev` show the interface in an ordinary browser, with sample
// documents. Downloading needs the real app. None of this is in a release build.
/// <reference types="vite/client" />
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";

// Something for the reader to show.
async function samplePdf() {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  for (let n = 1; n <= 12; n++) {
    const page = pdf.addPage([595, 842]);
    page.drawText(`Page ${n}`, { x: 60, y: 760, size: 36 });
    for (let line = 0; line < 30; line++) page.drawText("A line of sample text to read.", { x: 60, y: 700 - line * 20, size: 12 });
  }
  return (await pdf.save()).buffer;
}

if (import.meta.env.DEV && !("__TAURI_INTERNALS__" in window)) {
  mockWindows("main");
  mockIPC((command) => {
    if (command === "plugin:app|version") return "preview";
    if (command.startsWith("plugin:clipboard")) return "";
    if (command === "plugin:fs|read_file") return samplePdf();
    if (command.startsWith("plugin:http")) throw new Error("Downloading only works in the app.");
    return null;
  });

  window.previewProfile = Array.from({ length: 24 }, (_, i) => ({
    url: `https://www.scribd.com/document/${5000 + i}/sample`,
    title: `Lecture notes, part ${i + 1}`,
    cover: "data:image/svg+xml," + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="hsl(${i * 47} 55% 32%)"/>` +
        `<text x="150" y="210" font-family="sans-serif" font-size="90" font-weight="700" fill="#fff" text-anchor="middle">${i + 1}</text></svg>`,
    ),
  }));

  if (!localStorage.getItem("library")) {
    const names = [
      "Higher Math Geometry", "Business Studies", "Bangla Prose", "Chemistry", "Islamic Studies",
      "Geometry", "Algebra", "Computer Studies", "Accounting Basics", "Statistics Lecture 7",
    ];
    const hues = [235, 250, 150, 20, 228, 52, 240, 28, 340, 190];
    const cover = (hue: number, name: string) =>
      "data:image/svg+xml," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="hsl(${hue} 65% 30%)"/>` +
          `<rect y="44" width="300" height="74" fill="hsl(${hue} 45% 68%)"/>` +
          `<text x="150" y="90" font-family="sans-serif" font-size="24" font-weight="700" text-anchor="middle">${name}</text>` +
          `<circle cx="150" cy="240" r="76" fill="hsl(${hue + 40} 70% 60%)"/></svg>`,
      );
    const jobs = names.map((name, i) => ({
      id: String(1000 + i),
      url: `https://www.scribd.com/document/${1000 + i}`,
      title: `${name} (Class IX-X)`,
      cover: cover(hues[i], name),
      author: { name: "Sample uploader", url: "https://www.scribd.com/user/1/Sample" },
      tone: { hue: hues[i], saturation: 70 },
      status: i < 3 ? "waiting" : "done",
      progress: i < 3 ? 0 : 1,
      pages: 120 + i * 13,
      missing: 0,
      size: 9_000_000 + i * 2_600_000,
      path: i < 3 ? undefined : `preview/${i}.pdf`,
      finishedAt: i < 3 ? undefined : Date.now() - i * 3_600_000,
    }));
    localStorage.setItem("library", JSON.stringify(jobs));
    localStorage.setItem("paused", "1");
  }
}
