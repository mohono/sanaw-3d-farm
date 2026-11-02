#!/usr/bin/env node
// Close views of one scene object (a machine, a building) for model reviews, from offsets in the object's own frame
// (x forward, y up, z across, as the machines are built), so a view stays the same however the object is turned.
// The farm clock is held, so the machine stands still.
//
//   node tools/closeup.mjs --name combine --out DIR [--query real=1] [--views "front:9,4,-7;side:0,3,-12"] [--size 1600x900] [--t 30]
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const name = arg("name");
const out = arg("out");
const query = arg("query", "real=1");
const [width, height] = arg("size", "1600x900").split("x").map(Number);
const views = arg("views", "front:10,4,-8;left:0,3.5,-13;rear:-11,4.5,7").split(";").map((v) => {
  const [label, xyz] = v.split(":");
  return { label, off: xyz.split(",").map(Number) };
});
const lookUp = Number(arg("lookup", "1.8"));
const fov = Number(arg("fov", "40"));
const t = arg("t", "");
fs.mkdirSync(out, { recursive: true });

const env = { ...process.env, __NV_PRIME_RENDER_OFFLOAD: "1", __GLX_VENDOR_LIBRARY_NAME: "nvidia", __EGL_VENDOR_LIBRARY_FILENAMES: "/usr/share/glvnd/egl_vendor.d/10_nvidia.json" };
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome", headless: "new", env, protocolTimeout: 600000,
  args: ["--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--no-first-run", `--window-size=${width},${height}`],
  defaultViewport: { width, height },
});
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await page.goto(`http://localhost:5180/?${query}`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForFunction((n) => window.__scene && window.__frames > 5 && window.__scene.getObjectByName(n) && window.__vf_cam, { timeout: 480000, polling: 1000 }, name);
  if (t) await page.evaluate((x) => window.__vf_farm.seek(Number(x)), t);
  await sleep(4);
  await page.evaluate(() => window.__vf_farm.rate(0));
  await sleep(20);
  for (const v of views) {
    await page.evaluate(
      (n, off, lookUp, fov) => {
        const THREE = window.__THREE;
        const o = window.__scene.getObjectByName(n);
        o.updateMatrixWorld(true);
        const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
        o.matrixWorld.decompose(p, q, s);
        const { c, cam } = window.__vf_cam();
        cam.position.copy(new THREE.Vector3(...off).applyQuaternion(q).add(p));
        c.target.copy(p).add(new THREE.Vector3(0, lookUp, 0));
        cam.fov = fov;
        cam.updateProjectionMatrix();
        c.update();
      },
      name, v.off, lookUp, fov,
    );
    await sleep(3);
    const file = path.join(out, `${v.label}.jpg`);
    await page.screenshot({ path: file, type: "jpeg", quality: 90 });
    console.log("shot", file);
  }
} finally {
  await browser.close();
}
