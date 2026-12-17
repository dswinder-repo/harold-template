#!/usr/bin/env node
// Builds the connector as one Vercel Function in Vercel's Build Output API layout (version 3), so it can be deployed
// from a folder of another repository (the Harold starter's connector/) with no package.json at that repository's root.
//
//   node scripts/build-output.mjs <output dir>     e.g. ../.vercel/output from the starter's connector/ folder
//
// Every route goes to the one function, which serves the Hono app through @hono/node-server's request listener.
// This repository's own Vercel project keeps using the zero-config Hono build (vercel.json, server.ts); this is only
// for the starter.

import { build } from "esbuild";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(process.cwd(), process.argv[2] || ".vercel/output");
const fn = resolve(out, "functions/index.func");

await rm(out, { recursive: true, force: true });
await mkdir(fn, { recursive: true });

await build({
  stdin: {
    contents: 'import { getRequestListener } from "@hono/node-server";\nimport app from "./server.ts";\nexport default getRequestListener(app.fetch);\n',
    resolveDir: root, sourcefile: "vercel-entry.ts", loader: "ts",
  },
  bundle: true, platform: "node", format: "esm", target: "node22", outfile: resolve(fn, "index.mjs"),
  // Some bundled CommonJS packages call require(); give the ES module one.
  banner: { js: 'import { createRequire as __harold_cr } from "node:module"; const require = __harold_cr(import.meta.url);' },
  logLevel: "warning", legalComments: "none",
});

await writeFile(resolve(fn, ".vc-config.json"), JSON.stringify({
  runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, supportsResponseStreaming: true, maxDuration: 60,
}, null, 2));
await writeFile(resolve(out, "config.json"), JSON.stringify({ version: 3, routes: [{ src: "/(.*)", dest: "/index" }] }, null, 2));
console.log(`harold-connector: Build Output written to ${out}`);
