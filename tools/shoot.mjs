#!/usr/bin/env node
// Same-view screenshots of the farm from a headless Chrome on a chosen GPU, for before/after reviews.
// Needs the dev server (npm run dev). Prints the GPU the page really got: read it, don't assume it.
//
//   node tools/shoot.mjs --out DIR --times 0,7,15 [--query "real=1&tour=1"] [--gpu nvidia|intel] [--size 1280x720] [--settle 3] [--port 5180]
//
// --times are tour seconds, and each shot is named after its time. The frame rate it prints is only
// a rough figure: it tracks whatever else the GPU is doing, so compare draw calls and triangles instead
// unless the machine is otherwise idle.
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const out = arg("out");
if (!out) throw new Error("--out DIR is required");
const query = arg("query", "real=1&tour=1");
const times = arg("times", "0").split(",").map(Number);
const gpu = arg("gpu", "nvidia");
const [width, height] = arg("size", "1280x720").split("x").map(Number);
const settle = Number(arg("settle", "3"));
/** Seconds to let the first view compile its shaders before anything is timed. */
const warm = Number(arg("warm", "0"));
/** The dev server's port, for a second checkout running beside the first. */
const port = arg("port", "5180");
fs.mkdirSync(out, { recursive: true });

// Headless Chrome only gets a real GPU through ANGLE on EGL, with the vendor chosen by its file.
const env = { ...process.env };
if (gpu === "nvidia") {
  Object.assign(env, { __NV_PRIME_RENDER_OFFLOAD: "1", __GLX_VENDOR_LIBRARY_NAME: "nvidia", __EGL_VENDOR_LIBRARY_FILENAMES: "/usr/share/glvnd/egl_vendor.d/10_nvidia.json" });
} else {
  env.__EGL_VENDOR_LIBRARY_FILENAMES = "/usr/share/glvnd/egl_vendor.d/50_mesa.json";
}

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  env,
  protocolTimeout: 600000,
  args: ["--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist", "--enable-webgl", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--no-first-run", `--window-size=${width},${height}`],
  defaultViewport: { width, height },
});

const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  page.on("console", (m) => {
    if (m.type() === "error" || /\[farm logistics\]/.test(m.text())) console.log("CONSOLE", m.text().slice(0, 300));
  });
  const loadStart = Date.now();
  await page.goto(`http://localhost:${port}/?${query}`, { waitUntil: "domcontentloaded", timeout: 120000 });
  // lazy parts delay the whole scene: wait for meshes and running frames, not just the page
  await page.waitForFunction(() => window.__scene && window.__frames > 5 && window.__scene.children.length > 10, { timeout: 480000, polling: 1000 });
  // the tour warms itself up behind its loading screen before it starts
  await page.waitForFunction(() => !window.__tour || !window.__loading || window.__loading.phase === "ready", { timeout: 600000, polling: 1000 });
  const info = await page.evaluate(() => {
    const gl = window.__gl.getContext();
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return { gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown", tier: window.__tier };
  });
  console.log(`GPU ${info.gpu} | tier ${info.tier} | ${width}x${height} | ready after ${((Date.now() - loadStart) / 1000).toFixed(1)} s`);
  await page.evaluate(() => window.__tour?.setPlaying(false));

  if (warm) {
    await page.evaluate((x) => window.__tour?.seek(x), times[0]);
    await sleep(warm);
  }
  for (const t of times) {
    await page.evaluate((x) => window.__tour?.seek(x), t);
    // shader compiles and late content make the first seconds meaningless: read until two windows in a row agree
    const window_ = async () => {
      const f0 = await page.evaluate(() => window.__frames);
      const t0 = Date.now();
      await sleep(settle);
      return (((await page.evaluate(() => window.__frames)) - f0) * 1000) / (Date.now() - t0);
    };
    let fps = await window_();
    for (let i = 0; i < 12; i++) {
      const next = await window_();
      const agree = Math.abs(next - fps) / Math.max(next, 0.1) < 0.12;
      fps = next;
      if (agree) break;
    }
    // the whole frame's cost: three's counters normally reset at every pass, so count over a few frames by hand
    const stats = await page.evaluate(
      () =>
        new Promise((done) => {
          const info = window.__gl.info;
          info.autoReset = false;
          info.reset();
          const f = window.__frames;
          const wait = () => {
            if (window.__frames - f < 4) return requestAnimationFrame(wait);
            const n = window.__frames - f;
            const r = { calls: info.render.calls / n, triangles: info.render.triangles / n };
            info.autoReset = true;
            done(r);
          };
          requestAnimationFrame(wait);
        }),
    );
    const file = path.join(out, `${String(t).padStart(5, "0")}s.jpg`);
    await page.screenshot({ path: file, type: "jpeg", quality: 88 });
    console.log(`t ${String(t).padStart(5)} | ${fps.toFixed(1).padStart(5)} fps | ${String(Math.round(stats.calls)).padStart(5)} calls | ${(stats.triangles / 1e6).toFixed(2)} M tris | ${path.basename(file)}`);
  }
} finally {
  await browser.close();
}
