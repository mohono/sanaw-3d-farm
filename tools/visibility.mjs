#!/usr/bin/env node
// Which scene parts each tour chapter can see, from rendered pixels: every half second of the route,
// each part is drawn in its own flat colour (occlusion counts: what is behind the greenhouse isn't
// seen) with a slightly wider lens than the tour's, to allow for the visitor's glance. Parts that
// never cover a pixel in a chapter are written to src/tour/visibility.json, and the tour switches
// them off there. Re-run it whenever the route changes.
//
//   node tools/visibility.mjs [--gpu nvidia|intel] [--step 0.5] [--margin 1.15]
import fs from "node:fs";
import puppeteer from "puppeteer-core";

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const gpu = arg("gpu", "nvidia");
const step = Number(arg("step", "0.5"));
const margin = Number(arg("margin", "1.15"));
/** Parts every chapter keeps: the ground, the crops and the farm's working machinery, and what lays detail out on the GPU. */
const KEEP = new Set(["land", "wheat", "farm", "detail", "sky"]);

const env = { ...process.env };
if (gpu === "nvidia") Object.assign(env, { __NV_PRIME_RENDER_OFFLOAD: "1", __GLX_VENDOR_LIBRARY_NAME: "nvidia", __EGL_VENDOR_LIBRARY_FILENAMES: "/usr/share/glvnd/egl_vendor.d/10_nvidia.json" });
else env.__EGL_VENDOR_LIBRARY_FILENAMES = "/usr/share/glvnd/egl_vendor.d/50_mesa.json";
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome", headless: "new", env, protocolTimeout: 1800000,
  args: ["--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--no-first-run", "--window-size=960,540"],
  defaultViewport: { width: 960, height: 540 },
});
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await page.goto("http://localhost:5180/?real=1&tour=1", { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForFunction(() => window.__scene && window.__frames > 5 && window.__scene.children.length > 10, { timeout: 480000, polling: 1000 });
  const result = await page.evaluate(async (step, margin) => {
    const scene = window.__scene, gl = window.__gl, tour = window.__tour, THREE = window.__THREE;
    tour.setPlaying(false);
    const frames = (n) => new Promise((done) => { const f = window.__frames; const w = () => (window.__frames - f >= n ? done() : requestAnimationFrame(w)); w(); });
    const W = 320, H = 180;
    const rt = new THREE.WebGLRenderTarget(W, H);
    const px = new Uint8Array(W * H * 4);
    const seen = {};
    let duration = 0;
    for (const c of tour.chapterNames) seen[c] = {};
    duration = tour.duration;
    for (let t = 0; t <= duration; t += step) {
      tour.seek(t);
      await frames(3);
      const chapter = tour.chapterNames[tour.chapter];
      const parts = [];
      scene.traverse((o) => { if (o.name.startsWith("part:")) parts.push(o); });
      const inPart = new Map();
      parts.forEach((p, i) => p.traverse((o) => inPart.set(o, i)));
      const saved = [];
      const mats = parts.map((_, i) => new THREE.MeshBasicMaterial({ color: new THREE.Color((i + 1) / 255, 0, 0), side: THREE.DoubleSide, fog: false, toneMapped: false }));
      scene.traverse((o) => {
        if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
        saved.push([o, o.material, o.visible]);
        const i = inPart.get(o);
        if (i === undefined) o.visible = false;
        else o.material = mats[i];
      });
      const cam = gl.xr ? null : null;
      const camera = window.__camera;
      const fov = camera.fov, view = camera.view && { ...camera.view };
      camera.clearViewOffset();
      camera.fov = Math.min(150, (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * margin) * 180) / Math.PI);
      camera.updateProjectionMatrix();
      const bg = scene.background, fogS = scene.fog;
      scene.background = null;
      scene.fog = null;
      gl.setRenderTarget(rt);
      gl.setClearColor(0x000000, 1);
      gl.clear();
      gl.render(scene, camera);
      gl.readRenderTargetPixels(rt, 0, 0, W, H, px);
      gl.setRenderTarget(null);
      scene.background = bg;
      scene.fog = fogS;
      camera.fov = fov;
      if (view && view.enabled) camera.setViewOffset(view.fullWidth, view.fullHeight, view.offsetX, view.offsetY, view.width, view.height);
      camera.updateProjectionMatrix();
      for (const [o, m, v] of saved) { o.material = m; o.visible = v; }
      mats.forEach((m) => m.dispose());
      for (let k = 0; k < W * H; k++) {
        const i = px[k * 4] - 1;
        if (i >= 0 && i < parts.length) {
          const n = parts[i].name.slice(5);
          seen[chapter][n] = (seen[chapter][n] ?? 0) + 1;
        }
      }
    }
    rt.dispose();
    const all = new Set();
    scene.traverse((o) => { if (o.name.startsWith("part:")) all.add(o.name.slice(5)); });
    tour.setPlaying(true);
    return { seen, all: [...all] };
  }, step, margin);
  const table = {};
  for (const [chapter, counts] of Object.entries(result.seen)) {
    table[chapter] = result.all.filter((p) => !KEEP.has(p) && !counts[p]).sort();
    console.log(chapter.padEnd(12), "hides", table[chapter].join(", ") || "-");
    console.log("".padEnd(12), "sees ", Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${p} ${n}`).join(", "));
  }
  fs.writeFileSync("src/tour/visibility.json", JSON.stringify(table, null, 2) + "\n");
  console.log("wrote src/tour/visibility.json");
} finally {
  await browser.close();
}
