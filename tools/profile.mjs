#!/usr/bin/env node
// What the GPU spends its time on, measured with GPU timer queries (EXT_disjoint_timer_query_webgl2),
// which time the GPU's own work and so don't suffer the frame-rate jitter of an 8 fps page.
//   1. a real frame, every render call timed: the scene pass, the image effects, the machine shadows
//   2. each scene part drawn alone into a full-size target: its own cost (overdraw makes these add up
//      to more than the whole, so read them as a ranking)
//
//   node tools/profile.mjs [--gpu intel|nvidia] [--size 1920x1080] [--times 20,95] [--warm 45] [--query "real=1&tour=1"] [--port 5180]
import puppeteer from "puppeteer-core";

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const query = arg("query", "real=1&tour=1");
const gpu = arg("gpu", "intel");
const [width, height] = arg("size", "1920x1080").split("x").map(Number);
const times = arg("times", "95").split(",").map(Number);
const warm = Number(arg("warm", "45"));
const port = arg("port", "5180");
const env = { ...process.env };
if (gpu === "nvidia") Object.assign(env, { __NV_PRIME_RENDER_OFFLOAD: "1", __GLX_VENDOR_LIBRARY_NAME: "nvidia", __EGL_VENDOR_LIBRARY_FILENAMES: "/usr/share/glvnd/egl_vendor.d/10_nvidia.json" });
else env.__EGL_VENDOR_LIBRARY_FILENAMES = "/usr/share/glvnd/egl_vendor.d/50_mesa.json";

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome", headless: "new", env, protocolTimeout: 1800000,
  args: ["--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--no-first-run", `--window-size=${width},${height}`],
  defaultViewport: { width, height },
});
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await page.goto(`http://localhost:${port}/?${query}`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForFunction(() => window.__scene && window.__frames > 5 && window.__scene.children.length > 10, { timeout: 480000, polling: 1000 });
  const name = await page.evaluate(() => {
    const gl = window.__gl.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown";
  });
  console.log(`GPU ${name} | ${width}x${height}`);
  await page.evaluate((t) => { window.__tour.setPlaying(false); window.__tour.seek(t); }, times[0]);
  await sleep(warm);

  for (const t of times) {
    await page.evaluate((x) => window.__tour.seek(x), t);
    await sleep(4);
    const r = await page.evaluate(async () => {
      const renderer = window.__gl, gl = renderer.getContext(), THREE = window.__THREE, scene = window.__scene, camera = window.__camera;
      const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      const frames = (n) => new Promise((done) => { const f = window.__frames; const w = () => (window.__frames - f >= n ? done() : requestAnimationFrame(w)); w(); });
      const result = (q) => new Promise((done) => {
        const poll = () => {
          if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return requestAnimationFrame(poll);
          const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
          const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
          gl.deleteQuery(q);
          done(disjoint ? NaN : ns / 1e6);
        };
        poll();
      });
      const median = (a) => { const b = a.filter((x) => !Number.isNaN(x)).sort((x, y) => x - y); return b[Math.floor(b.length / 2)] ?? NaN; };

      // 1. a real frame: wrap every render call in a query, labelled by what it draws
      const calls = [];
      const orig = renderer.render.bind(renderer);
      renderer.render = (s, c) => {
        const q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        orig(s, c);
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        const target = renderer.getRenderTarget();
        const label = s === scene ? (c === camera ? "scene" : "scene, other camera") : s.children.length <= 1 ? "effects" : "machine shadows";
        calls.push({ label, q, frame: window.__frames });
      };
      await frames(12);
      renderer.render = orig;
      const byFrame = new Map();
      for (const c of calls) {
        const ms = await result(c.q);
        const f = byFrame.get(c.frame) ?? {};
        f[c.label] = (f[c.label] ?? 0) + ms;
        byFrame.set(c.frame, f);
      }
      const labels = [...new Set(calls.map((c) => c.label))];
      const frame = {};
      const fl = [...byFrame.values()].slice(2, -1);
      for (const l of labels) frame[l] = median(fl.map((f) => f[l] ?? 0));
      frame.total = median(fl.map((f) => Object.values(f).reduce((a, b) => a + b, 0)));
      frame.calls = calls.length / Math.max(1, byFrame.size);

      // 2. each part on its own, into a full-size target, with the same camera
      const parts = [];
      scene.traverse((o) => { if (/^(part|farm):/.test(o.name)) parts.push(o); });
      const top = parts.filter((p) => p.name.startsWith("part:") && p.name !== "part:farm").concat(parts.filter((p) => p.name.startsWith("farm:")));
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType });
      // the tour switches parts on and off every frame: hold it while parts are switched here
      window.__partsFrozen = true;
      const saved = new Map();
      scene.traverse((o) => saved.set(o, o.visible));
      const timeAlone = async () => {
        const ms = [];
        for (let i = 0; i < 5; i++) {
          renderer.setRenderTarget(rt);
          const q = gl.createQuery();
          gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
          orig(scene, camera);
          gl.endQuery(ext.TIME_ELAPSED_EXT);
          renderer.setRenderTarget(null);
          ms.push(await result(q));
        }
        return median(ms);
      };
      const each = {};
      for (const p of top) {
        for (const o of saved.keys()) o.visible = false;
        let a = p;
        while (a) { a.visible = true; a = a.parent; }
        p.traverse((o) => (o.visible = saved.get(o) ?? true));
        each[p.name] = await timeAlone();
      }
      // everything in no part (the sky, the sun): parts hidden, the rest as it was
      for (const [o, v] of saved) o.visible = v;
      for (const p of parts) p.visible = false;
      each["(sky and loose)"] = await timeAlone();
      // nothing at all: what a render costs before anything is drawn (clear, background, shadow updates)
      for (const o of saved.keys()) if (o !== scene) o.visible = false;
      each["(empty scene)"] = await timeAlone();
      const env = scene.environment, bg = scene.background;
      scene.environment = null;
      scene.background = null;
      each["(empty, no env or background)"] = await timeAlone();
      scene.environment = env;
      scene.background = bg;
      each["background is"] = bg ? 1 : 0;
      for (const [o, v] of saved) o.visible = v;
      window.__partsFrozen = false;
      rt.dispose();
      return { frame, each };
    });
    console.log(`\n── tour ${t} s ──  whole frame on the GPU: ${r.frame.total.toFixed(1)} ms (at most ${(1000 / r.frame.total).toFixed(0)} fps), ${r.frame.calls.toFixed(0)} render calls`);
    for (const [k, v] of Object.entries(r.frame)) if (k !== "total" && k !== "calls") console.log(`   ${k.padEnd(22)} ${v.toFixed(1).padStart(6)} ms`);
    console.log("   parts drawn alone:");
    for (const [k, v] of Object.entries(r.each).sort((a, b) => b[1] - a[1])) if (v >= 0.3) console.log(`   ${k.padEnd(22)} ${v.toFixed(1).padStart(6)} ms`);
  }
} finally {
  await browser.close();
}
