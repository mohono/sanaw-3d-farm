// Bundle the pinned SANAW widgets for the local, read-only tour frame.
// Set SANAW_CAPTURE_ROOT to a clean export prepared once using
//   mkdir -p /tmp/sanaw-widget-preview
//   git -C ~/Projects/workspace-front archive 3fcfb46b src public package.json package-lock.json | tar -xf - -C /tmp/sanaw-widget-preview
//   npm ci --prefix /tmp/sanaw-widget-preview --ignore-scripts
// Then run node tools/record-widgets.mjs
import { copyFileSync } from "node:fs";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "vite";

const root = process.env.SANAW_CAPTURE_ROOT || "/tmp/sanaw-widget-preview";
const require = createRequire(join(root, "package.json"));
const entry = join(root, "fixture.jsx");
const fixture = readFileSync(new URL("./widget-fixture.jsx", import.meta.url), "utf8");
const [{ output }] = await build({
  configFile: false,
  root,
  publicDir: false,
  logLevel: "error",
  resolve: {
    alias: { "@": join(root, "src"), widgets: join(root, "src/app/[locale]/(devices)/components/widgets") },
  },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  plugins: [
    {
      name: "recording-inputs",
      enforce: "pre",
      resolveId(id) {
        if (id === entry) return entry;
        if (id.endsWith("/redux/useAppHooks")) return "\0recording-locale";
        if (id.endsWith("/Attachments/Attachments")) return "\0no-attachments";
      },
      load(id) {
        if (id === entry) return fixture;
        if (id === "\0recording-locale")
          return "export const useAppSelector = fn => fn({user:{language:document.documentElement.lang,dark:false}})";
        if (id === "\0no-attachments") return "export default () => null";
      },
    },
  ],
  build: { write: false, lib: { entry, name: "Capture", formats: ["iife"] } },
});
const globals = join(root, "src/app/[locale]/globals.css");
const { css } = await require("postcss")([require("@tailwindcss/postcss")({ base: root })]).process(
  readFileSync(globals, "utf8") +
    "\n@source inline('relative flex flex-wrap justify-center pt-3 px-4 py-2 gap-4 w-fit');",
  { from: globals },
);
const fonts =
  ["Regular", "Medium", "SemiBold", "Bold"]
    .map(
      (weight, i) =>
        "@font-face{font-family:Vazirmatn;src:url(/fonts/vazirmatn-fd/Vazirmatn-FD-" +
        weight +
        ".woff2);font-weight:" +
        (400 + i * 100) +
        "}",
    )
    .join("") +
  "@font-face{font-family:Figtree;src:url(/fonts/figtree/Figtree-Variable-Latin.woff2);font-weight:100 900}" +
  ":root{--font-vazirmatn:Vazirmatn;--font-figtree:Figtree}";

const dir = "public/platform/renderer";
mkdirSync(dir, { recursive: true });
const copy = (path) => {
  const src = join(root, "public", path), dest = join(dir, path.split("/").pop());
  if (path.endsWith(".svg")) writeFileSync(dest, readFileSync(src,"utf8").replace(/[ \t]+$/gm,"").trimEnd()+"\n");
  else copyFileSync(src,dest);
};
for (const name of [
  "grow-lamp-digital",
  "roof-hatch-digital",
  "humidity-digital",
  "flowmeter-analog",
  "water-pressure-analog",
  "soil-sensor-analog",
  "lux-analog",
  "co2-analog",
  "electric-valve-digital",
  "exhaust-fan-digital",
  "water-pump-digital",
  "stand-heater-digital",
])
  copy("images/device-icons/" + name + ".svg");
for (const [, path] of fonts.matchAll(/url\(\/(.*?)\)/g)) copy(path);
const license = readFileSync(join(root,"public/fonts/figtree/OFL.txt"),"utf8");
writeFileSync(dir+"/OFL.txt", "Copyright 2015 The Vazirmatn Project Authors (https://github.com/rastikerdar/vazirmatn)\n"+license.trimEnd()+"\n");
writeFileSync(dir + "/widgets.js", output[0].code.replaceAll("/images/device-icons/", "./"));
writeFileSync(
  dir + "/style.css",
  css +
    fonts.replaceAll(/\/fonts\/[^/]+\//g, "./") +
    "body{margin:0;overflow:hidden;background:transparent}main{display:flex;justify-content:center;gap:8px;pointer-events:none} @media(prefers-reduced-motion:reduce){*{animation:none!important}}",
);
writeFileSync(
  dir + "/index.html",
  '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="style.css"><main></main><script src="widgets.js"></script>',
);
