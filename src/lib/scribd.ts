// scribd.com sends no CORS headers, so its HTML is fetched through Tauri's
// native HTTP client. Fonts, images and page data come straight from the CDN.

import { fetch } from "@tauri-apps/plugin-http";

export interface ScribdDocument {
  title: string;
  totalPages: number;
  cover: string | null;
  /** Who uploaded it, and their profile page. */
  author?: { name: string; url: string };
  /** In order. A URL to fetch, or markup Scribd inlined into the document page. */
  pages: (string | Element)[];
  fontsUrl: string | null;
}

export interface ProfileDocument {
  url: string;
  title: string;
  cover?: string;
  /** Who uploaded it. */
  by?: string;
}

const CDN = "https://html.scribdassets.com";

/** Waits and tries again when Scribd is busy or asks us to slow down. */
async function fetchScribd(path: string, headers: Record<string, string> = { Accept: "text/html" }, signal?: AbortSignal) {
  for (let attempt = 1; ; attempt++) {
    const timeout = AbortSignal.timeout(20_000);
    const res = await fetch(`https://www.scribd.com${path}`, {
      headers,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (res.ok) return res;
    if (attempt === 4 || (res.status !== 429 && res.status < 500)) throw new Error(`Scribd returned ${res.status}`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}

const fetchHtml = async (path: string) => (await fetchScribd(path)).text();

const pathOf = (input: string) => new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`).pathname;

const decode = (s: string) => new DOMParser().parseFromString(s, "text/html").documentElement.textContent ?? s;

export async function getDocument(input: string): Promise<ScribdDocument> {
  const id = pathOf(input).match(/\/(?:document|doc|presentation|embeds)\/(\d+)/)?.[1];
  if (!id) throw new Error("Not a Scribd document link");
  const html = await fetchHtml(`/document/${id}`);

  // The first few pages are usually inline; the rest are separate files.
  const found = new Map<number, string | Element>();
  const dom = new DOMParser().parseFromString(html, "text/html");
  for (const page of dom.querySelectorAll(".newpage[id^=page]")) {
    if (page.closest(".blurred_page") || !page.querySelector(".text_layer span, img[orig]")) continue;
    found.set(Number(page.id.slice(4)), page);
  }
  for (const [url, n] of html.matchAll(/https:\/\/html\.scribdassets\.com\/[\w-]+\/pages\/(\d+)-\w+\.jsonp/g)) {
    found.set(Number(n), url);
  }
  if (!found.size) throw new Error("No readable pages. The document may be private or removed.");

  const prefix = html.match(/assetPrefix = "([\w-]+)"/)?.[1];
  const fonts = [...html.matchAll(/docManager\.addFont\(\s*(\d+)\s*,\s*"([a-z]*)"/g)]
    .map(([, fontId, style]) => style + fontId)
    .sort();

  // Some documents carry a junk "PDF | PDF" tag ahead of the real title.
  const title =
    [...html.matchAll(/<meta property="og:title" content="([^"]*)"/g)]
      .map(([, value]) => decode(value).replace(/\s*\|\s*PDF\b.*$|\.pdf$/i, "").trim())
      .find((value) => value && value.toUpperCase() !== "PDF") ?? `Scribd ${id}`;

  const by = html.match(/"publisher_info":\{[^{}]*?"name":("(?:[^"\\]|\\.)*"),"url":("https:\/\/www\.scribd\.com\/user\/(?:[^"\\]|\\.)*")/);

  return {
    title,
    author: by ? { name: JSON.parse(by[1]) as string, url: JSON.parse(by[2]) as string } : undefined,
    cover: html.match(/<meta property="og:image" content="([^"]+)"/)?.[1] ?? null,
    totalPages: Math.max(html.split("docManager.addPage(").length - 1, found.size),
    pages: [...found].sort((a, b) => a[0] - b[0]).map(([, page]) => page),
    fontsUrl: prefix && fonts.length ? `${CDN}/${prefix}/${fonts.join(",")}/12/ttfs.css` : null,
  };
}

/**
 * Every document a profile has published, a batch at a time, following the same
 * "load more" requests the site makes as you scroll to the bottom.
 */
export async function* readProfile(input: string, signal?: AbortSignal): AsyncGenerator<ProfileDocument[]> {
  const PROFILE = /^\/(?:user|u|author)\/\d+(?:\/[^/]+)?/;
  const link = pathOf(input).match(PROFILE)?.[0];
  if (!link) throw new Error("Not a Scribd profile link");
  // Scribd redirects to the profile's own address, which is what the list hangs off.
  const res = await fetchScribd(link.split("/").length < 4 ? `${link}/x` : link, undefined, signal);
  const home = new URL(res.url).pathname.match(PROFILE)?.[0];
  if (!home) throw new Error("Could not read this profile");

  const seen = new Set<string>();
  // Keeps going until Scribd has no further page, whatever it says about having more.
  let more = false;
  let stale = 0;
  for (let page = 1; page <= 2000; page++) {
    let listing: { content: string; has_more: boolean } | undefined;
    for (let attempt = 1; !listing; attempt++) {
      const res = await fetchScribd(
        `${home}/uploads?page=${page}`,
        { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
        signal,
      );
      if (res.headers.get("content-type")?.includes("json")) listing = await res.json();
      // Past the last page Scribd redirects away to the profile itself.
      else if (!new URL(res.url).pathname.endsWith("/uploads")) return;
      // A web page at the same address is Scribd holding us off, not the end of the list.
      else if (attempt === 4) {
        if (!more && page > 1) return;
        throw new Error(`Scribd stopped answering after ${seen.size} documents. Try again in a minute.`);
      } else await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
    const { content, has_more } = listing;
    more = has_more;

    const batch: ProfileDocument[] = [];
    const name = content.match(/class="uploader">([^<]+)</)?.[1];
    // One chunk for each document in the grid, so its cover stays with its link.
    for (const cell of content.split('data-object_id="')) {
      const link = cell.match(/scribd\.com\/(document|doc|presentation)\/(\d+)\/([^"\\?#<\s]*)/);
      if (!link || seen.has(link[2])) continue;
      const [, kind, id, slug] = link;
      seen.add(id);
      const title = cell.match(/class="under_title">([^<]+)</)?.[1];
      batch.push({
        url: `https://www.scribd.com/${kind}/${id}/${slug}`,
        title: title ? decode(title).trim() : slug.replace(/-/g, " "),
        cover: cell.match(/https:\/\/imgv2[^"\s]+\/298x396\/[^"\s]+/)?.[0],
        by: name && decode(name).trim(),
      });
    }
    if (batch.length) {
      stale = 0;
      yield batch;
    } else if (!content.includes('data-object_id="') || ++stale === 3) {
      // An empty page, or nothing new three times running.
      return;
    }
  }
}
