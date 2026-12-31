import { downloadDir, join } from "@tauri-apps/api/path";
import { save } from "@tauri-apps/plugin-dialog";
import { exists, mkdir, writeFile } from "@tauri-apps/plugin-fs";
import { openPath } from "@tauri-apps/plugin-opener";

export const isAndroid = navigator.userAgent.includes("Android");

// The phone's own Downloads folder. downloadDir() would give a private one.
const ANDROID_DOWNLOADS = "/storage/emulated/0/Download";

declare global {
  interface Window {
    BinderAndroid?: {
      open: (path: string) => void;
      share: (path: string) => void;
      /** Text another app shared with Binder since the last call. */
      takeShared: () => string;
      /** Height of the status bar in CSS pixels. */
      topInset?: () => number;
    };
  }
}

export async function openPdf(path: string): Promise<void> {
  if (window.BinderAndroid) window.BinderAndroid.open(path);
  else await openPath(path);
}

/** A name that every file system accepts. */
export const fileName = (title: string) =>
  // eslint-disable-next-line no-control-regex
  title.replace(/[<>:"/\\|?*\x00-\x1f]/g, "").slice(0, 80).replace(/[. ]+$/, "").trim() || "document";

/** Writes into the chosen folder (Downloads by default), and a subfolder of it if asked. */
export const savePdf = (title: string, bytes: Uint8Array, folder: string | null, subfolder?: string) =>
  saveFile(title, "pdf", bytes, folder, subfolder);

export async function saveFile(
  title: string,
  extension: string,
  bytes: Uint8Array,
  folder: string | null,
  subfolder?: string,
): Promise<string> {
  const name = fileName(title);
  let dir = isAndroid ? ANDROID_DOWNLOADS : (folder ?? (await downloadDir()));
  if (subfolder) {
    const inside = await join(dir, fileName(subfolder));
    // If the folder can't be made, the file still gets saved.
    await mkdir(inside, { recursive: true }).then(
      () => (dir = inside),
      () => {},
    );
  }
  const file = (n: number) => join(dir, n === 1 ? `${name}.${extension}` : `${name} (${n}).${extension}`);

  if (!isAndroid) {
    let n = 1;
    while (await exists(await file(n))) n++;
    const path = await file(n);
    await writeFile(path, bytes);
    return path;
  }
  // Android hides other apps' files, so a taken name only shows up as a failed write.
  for (let n = 1; n <= 5; n++) {
    const path = await file(n);
    try {
      await writeFile(path, bytes, { createNew: true });
      return path;
    } catch {
      // Try the next name.
    }
  }
  // Older phones may refuse direct writes: ask where to put it instead.
  const target = await save({ defaultPath: `${name}.${extension}` });
  if (!target) throw new Error("Not saved: no location was chosen");
  await writeFile(target, bytes);
  return target;
}
