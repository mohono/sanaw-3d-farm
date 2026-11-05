#!/usr/bin/env node
// Compresses the machines' GLB files in public/real/machines with meshopt, after a Blender export.
// The grids are fine enough that nothing visible moves: about 0.2 mm on a 10 m combine.
// Files that are already compressed are left alone, so it is safe to run after every export.
// The loader (src/real/assets.ts) already decodes meshopt and undoes the quantization.
//
//   node tools/real/compress-models.mjs [file.glb ...]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "../..");
const dir = path.join(root, "public/real/machines");
const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(dir).filter((f) => f.endsWith(".glb")).map((f) => path.join(dir, f));

const extensions = (file) => {
  const b = fs.readFileSync(file);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()).extensionsUsed ?? [];
};

let before = 0, after = 0;
for (const f of files) {
  const size = fs.statSync(f).size;
  before += size;
  if (extensions(f).includes("EXT_meshopt_compression")) {
    after += size;
    continue;
  }
  execFileSync("npx", ["-y", "@gltf-transform/cli@4.5.1", "meshopt", f, f, "--level", "medium",
    "--quantize-position", "16", "--quantize-normal", "10", "--quantize-texcoord", "14", "--quantize-color", "12"], { stdio: "ignore" });
  const now = fs.statSync(f).size;
  after += now;
  console.log(path.basename(f).padEnd(22), `${(size / 1024).toFixed(0)} KB -> ${(now / 1024).toFixed(0)} KB`);
}
console.log(`all: ${(before / 1048576).toFixed(1)} MB -> ${(after / 1048576).toFixed(1)} MB`);
