// Bundles the CLI and packs it as dist-cli/binder-cli.tgz.
import { execSync } from "node:child_process";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

const app = JSON.parse(readFileSync("package.json", "utf8"));
rmSync("dist-cli", { recursive: true, force: true });

await build({
  entryPoints: ["cli/binder.ts"],
  outfile: "dist-cli/binder.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  external: ["jsdom", "@napi-rs/canvas"],
  alias: { "@tauri-apps/plugin-http": "./cli/tauri-http.ts" },
  banner: {
    js: "#!/usr/bin/env node\nimport { createRequire } from 'node:module';\nconst require = createRequire(import.meta.url);",
  },
});

writeFileSync(
  "dist-cli/package.json",
  JSON.stringify(
    {
      name: "binder-cli",
      version: app.version,
      license: "GPL-3.0",
      type: "module",
      bin: { binder: "binder.mjs" },
      engines: app.engines,
      dependencies: { jsdom: app.devDependencies.jsdom, "@napi-rs/canvas": app.devDependencies["@napi-rs/canvas"] },
    },
    null,
    2,
  ),
);
execSync("npm pack --silent", { cwd: "dist-cli" });
renameSync(`dist-cli/binder-cli-${app.version}.tgz`, "dist-cli/binder-cli.tgz");
