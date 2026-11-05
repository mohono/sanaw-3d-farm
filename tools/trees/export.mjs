#!/usr/bin/env node
// Generates the farm's tree variants once with ez-tree and writes them to public/real/trees/:
// one GLB per variant (src/land/treeSpecs.ts) plus only the bark and leaf pictures they use.
// The page then never loads ez-tree itself (about 4 MB of script with every picture inside).
//
//   npm run dev -- --port 5182   (any port)
//   node tools/trees/export.mjs [--port 5182]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const port = arg("port", "5180");
const root = path.resolve(import.meta.dirname, "../..");
const outDir = path.join(root, "public/real/trees");
fs.mkdirSync(path.join(outDir, "tex"), { recursive: true });

const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-first-run"] });
let files;
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await page.goto(`http://localhost:${port}/tools/trees/export.html`, { waitUntil: "load", timeout: 120000 });
  await page.waitForFunction(() => window.__exportTrees, { timeout: 120000 });
  files = await page.evaluate(() => window.__exportTrees());
} finally {
  await browser.close();
}

const used = new Set();
for (const [slug, b64] of Object.entries(files)) {
  const buf = Buffer.from(b64, "base64");
  fs.writeFileSync(path.join(outDir, `${slug}.glb`), buf);
  // the scene's extras say which pictures the variant needs
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString());
  const x = json.nodes.find((n) => n.extras?.bark).extras;
  if (x.bark.textured) for (const k of ["ao", "color", "normal"]) used.add(`bark/${x.bark.type}_${k}_1k.jpg`);
  used.add(`leaves/${x.leaves.type}_color.png`);
  console.log(slug, (buf.length / 1024).toFixed(0), "KB");
}
// meshopt with fine grids: about 0.4 mm on a 25 m tree, so nothing visible changes
for (const slug of Object.keys(files)) {
  const f = path.join(outDir, `${slug}.glb`);
  execFileSync("npx", ["-y", "@gltf-transform/cli@4.5.1", "meshopt", f, f, "--level", "medium", "--quantize-position", "16", "--quantize-normal", "10", "--quantize-texcoord", "14"], { stdio: "ignore" });
  console.log(slug, "compressed", (fs.statSync(f).size / 1024).toFixed(0), "KB");
}
const assets = path.join(root, "node_modules/@dgreenheck/ez-tree/src/lib/assets");
for (const f of used) {
  fs.copyFileSync(path.join(assets, f), path.join(outDir, "tex", path.basename(f)));
  console.log("tex", path.basename(f));
}
