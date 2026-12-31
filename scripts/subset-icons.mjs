// Cuts Material Symbols Rounded down to the icons Binder uses, keeping its variable axes
// (FILL, weight, grade, optical size). Run after adding an icon here: node scripts/subset-icons.mjs
import fontkit from "@pdf-lib/fontkit";
import { readFileSync, writeFileSync } from "node:fs";
import subsetFont from "subset-font";

const ICONS = {
  previous: "skip_previous", playlist: "playlist_add", read: "menu_book", zoomIn: "add", zoomOut: "remove",
  back: "arrow_back", check: "check", close: "close", download: "download", expand: "keyboard_arrow_down",
  file: "description", folder: "folder", folderOpen: "folder_open", history: "history",
  home: "home", bookmark: "bookmark", person: "person", link: "link", more: "more_vert", openInNew: "open_in_new", paste: "content_paste",
  pause: "pause", play: "play_arrow", refresh: "refresh", search: "search",
  share: "share", skip: "skip_next", top: "vertical_align_top",
};

const source = readFileSync("node_modules/material-symbols/material-symbols-rounded.woff2");
const font = fontkit.create(source);
const points = Object.entries(ICONS).map(([name, symbol]) => {
  const [glyph] = font.layout(symbol).glyphs;
  const point = font.characterSet.find((c) => font.glyphForCodePoint(c).id === glyph.id);
  if (!point) throw new Error(`No symbol called ${symbol}`);
  return [name, point];
});

const subset = await subsetFont(source, String.fromCodePoint(...points.map(([, p]) => p)), { targetFormat: "woff2" });
writeFileSync("src/assets/symbols.woff2", subset);
writeFileSync(
  "src/components/symbols.ts",
  `// Written by scripts/subset-icons.mjs.\nexport const SYMBOLS = {\n${points
    .map(([name, p]) => `  ${name}: "\\u{${p.toString(16)}}",`)
    .join("\n")}\n};\n`,
);
console.log(`${points.length} icons, ${subset.length} bytes`);
