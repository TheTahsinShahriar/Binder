import { access, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { JSDOM } from "jsdom";
import "./canvas";
import { findLinks, isProfile } from "../src/lib/links";
import { buildPdf } from "../src/lib/pdf";
import { getDocument, readProfile } from "../src/lib/scribd";

const HELP = `binder: save public Scribd documents as PDFs

  binder <link>... [-o folder]

Links can be documents or profiles.
  -o, --out   folder to save into (default: current folder)
  -h, --help  show this message`;

// The PDF engine is shared with the app and expects a browser's DOM.
const { window } = new JSDOM("");
Object.assign(globalThis, { DOMParser: window.DOMParser, document: window.document, Node: window.Node });

const exists = (path: string) => access(path).then(() => true, () => false);

async function save(title: string, bytes: Uint8Array, folder: string) {
  // eslint-disable-next-line no-control-regex
  const name = title.replace(/[<>:"/\\|?*\x00-\x1f]/g, "").slice(0, 120).replace(/[. ]+$/, "").trim() || "document";
  let path = join(folder, `${name}.pdf`);
  for (let n = 2; await exists(path); n++) path = join(folder, `${name} (${n}).pdf`);
  await writeFile(path, bytes);
  return path;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: { type: "string", short: "o", default: "." }, help: { type: "boolean", short: "h" } },
  });
  const links = findLinks(positionals.join(" "));
  if (values.help || !links.length) {
    console.log(HELP);
    process.exitCode = values.help ? 0 : 1;
    return;
  }

  const folder = resolve(values.out);
  await mkdir(folder, { recursive: true });

  const fail = (link: string, error: unknown) => {
    console.error(`${link}: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  };

  const queue: string[] = [];
  for (const link of links) {
    try {
      if (isProfile(link)) for await (const batch of readProfile(link)) queue.push(...batch.map((doc) => doc.url));
      else queue.push(link);
    } catch (error) {
      fail(link, error);
    }
  }

  for (const link of queue) {
    try {
      const doc = await getDocument(link);
      process.stderr.write(`${doc.title} (${doc.pages.length} pages)... `);
      const path = await save(doc.title, await buildPdf(doc, () => {}), folder);
      process.stderr.write("done\n");
      console.log(path);
    } catch (error) {
      process.stderr.write("\n");
      fail(link, error);
    }
  }
}

await main();
