// Capture SANAW device widgets and tour concepts with simulated readings.
// Set SANAW_CAPTURE_ROOT to a clean export prepared once using
//   mkdir -p /tmp/sanaw-widget-preview
//   git -C ~/Projects/workspace-front archive 3fcfb46b src public package.json package-lock.json | tar -xf - -C /tmp/sanaw-widget-preview
//   npm ci --prefix /tmp/sanaw-widget-preview --ignore-scripts
// Then run node tools/record-widgets.mjs [station names ...]
import { spawn } from "node:child_process";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { once } from "node:events";
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { build, createServer } from "vite";
import { collectSamples, times } from "./widget-samples.mjs";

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

const vite = await createServer({
  cacheDir: "node_modules/.vite-recorder",
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
  logLevel: "error",
  optimizeDeps: { noDiscovery: true, include: [] },
});
const channels = await collectSamples(vite);
const { deviceWidgets } = await vite.ssrLoadModule("/src/tour/dashboard.ts");
await vite.close();
const check = process.argv.includes("--check");
const wanted = process.argv.slice(2).filter((arg) => arg !== "--check");
const manifest = "src/tour/widget-samples.json";
if (wanted.length) {
  const previous = JSON.parse(readFileSync(manifest, "utf8"));
  for (const id of wanted) assert(Object.hasOwn(channels, id), id);
  for (const id of Object.keys(channels)) {
    if (!wanted.includes(id)) assert.deepEqual(channels[id], previous[id], "Also re-record " + id);
  }
}
const selected = wanted.length ? wanted : Object.keys(channels);
const jobs = ["fa", "en"].flatMap((lang) => selected.map((id) => ({ lang, id })));
async function record() {
  const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: true });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 608, height: 452, deviceScaleFactor: 1.5 });
    page.on("pageerror", (e) => {
      throw e;
    });
    page.on("console", (msg) => console.log(msg.text().slice(0, 200)));
    // Serve static assets from the pinned export. Never connect to a real device.
    await page.setRequestInterception(true);
    page.on("request", async (request) => {
      const url = new URL(request.url());
      if (url.origin !== "http://capture.local") return request.abort();
      if (url.pathname === "/")
        return request.respond({
          contentType: "text/html",
          body: "<!doctype html><meta charset=utf-8><main></main>",
        });
      if (url.pathname.startsWith("/images/") || url.pathname.startsWith("/fonts/")) {
        return request.respond({
          contentType: url.pathname.endsWith(".svg") ? "image/svg+xml" : "font/woff2",
          body: readFileSync(join(root, "public", url.pathname)),
        });
      }
      return request.respond({ status: 204 });
    });
    await page.goto("http://capture.local/");
    await page.addStyleTag({ content: css + fonts });
    await page.evaluate(
      (channels, deviceWidgets) => Object.assign(window, { channels, deviceWidgets }) && true,
      channels,
      deviceWidgets,
    );
    await page.addScriptTag({ content: output[0].code });
    while (jobs.length) {
      const { lang, id } = jobs.shift();
      const out = "public/platform/widgets/" + lang;
      mkdirSync(out, { recursive: true });

      const frames = [];
      for (const n of times.keys()) {
        await page.evaluate((id, n, lang) => window.renderWidget(id, n, lang), id, n, lang);
        if (!n) {
          await page.mouse.move(0, 0);
          await page.waitForFunction(
            () =>
              [...document.querySelectorAll(".device-icon-host")].every((el) => el.querySelector("svg")),
            { timeout: 3000 },
          );
          await page.evaluate(() => document.fonts.ready);
        }
        const issues = await page.evaluate(
          (id, n) => {
            const issues = [];
            const main = document.querySelector("main");
            const cards = main.querySelectorAll(".w-64");
            if (
              cards.length < 1 ||
              cards.length > 2 ||
              [...cards].some((el) => el.getBoundingClientRect().bottom > innerHeight)
            )
              issues.push("missing or cropped card");
            for (const el of main.querySelectorAll(".truncate, .tabular-nums")) {
              if (el.scrollWidth > el.clientWidth + 1) issues.push("truncated " + el.innerText);
            }
            if (!!main.querySelector("[data-concept]") !== (window.deviceWidgets[id] === "prototype"))
              issues.push("incorrect widget provenance");
            // Only check quantities belonging to these devices. The simulator
            // also reports identifiers, switch codes and programme settings.
            const rows = window.channels[id].frames[n];
            const [a, b = "", c] = rows;
            const readings =
              {
                motor: [b],
                relay: [a],
                zone: [b, c],
                lights: [a],
                brooder: [a, b.split("  ")[0]],
                cold: [a, b.split(/\s+/)[2]],
                drain: [a, b.split(/\s+/)[1]],
                fan: [b],
                incubator: [a, b.split(" ")[0]],
                air: [a.split(/\s+/)[1], b.split(/\s+/)[1]],
              }[id] ?? rows;
            const visible = main.innerText.replaceAll(",", "");
            for (const row of readings) {
              for (const number of row.replaceAll(",", "").match(/\d+(?:\.\d+)?/g) || []) {
                if (!visible.includes(number)) issues.push("missing " + number);
              }
            }
            return issues;
          },
          id,
          n,
        );
        if (issues.length) {
          if (check) {
            console.log(lang, id, n, issues);
            process.exitCode = 1;
          } else throw Error([lang, id, n, ...issues].join(" "));
        }
        if (check) continue;
        if (!n) await page.screenshot({ path: out + "/" + id + ".webp", quality: 94 });
        if (n === 2) {
          const value = await page.$(".w-64 .tabular-nums");
          if (value) await value.hover();
          await new Promise((resolve) => setTimeout(resolve, 350));
        }
        if (n === 4) {
          await page.mouse.move(0, 0);
          await new Promise((resolve) => setTimeout(resolve, 230));
        }
        frames.push(await page.screenshot({ type: "jpeg", quality: 98 }));
      }
      if (check) continue;
      const ff = spawn(
        "ffmpeg",
        [
          "-loglevel",
          "error",
          "-y",
          "-f",
          "image2pipe",
          "-framerate",
          "1",
          "-i",
          "pipe:0",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-threads",
          "2",
          "-crf",
          "15",
          "-pix_fmt",
          "yuv420p",
          "-r",
          "6",
          "-movflags",
          "+faststart",
          out + "/" + id + ".mp4",
        ],
        { stdio: ["pipe", "ignore", "inherit"] },
      );
      const closed = once(ff, "close");
      ff.stdin.end(Buffer.concat(frames));
      assert.equal((await closed)[0], 0, id);
      console.log(lang, id);
    }
  } finally {
    await browser.close();
  }
}
await Promise.all(Array.from({ length: Math.min(check ? 1 : 4, jobs.length) }, record));
if (!check)
  writeFileSync(
    manifest,
    "{\n" +
      Object.entries(channels)
        .map(([id, meter]) => "  " + JSON.stringify(id) + ": " + JSON.stringify(meter))
        .join(",\n") +
      "\n}\n",
  );
