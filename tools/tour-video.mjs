#!/usr/bin/env node
// Films the guided tour as visitors see it, for the devices that get the video instead of the live 3D
// (src/tour/lite.ts). Real-time capture, because the tour keeps time with the platform recordings in
// its dock, which play as ordinary videos. Run it on the GTX 950M or better, with nothing else on the GPU.
// Needs the dev server and ffmpeg. Writes public/tour/tour-<lang>.mp4 and public/tour/poster-<lang>.jpg.
//
//   node tools/tour-video.mjs [--lang fa|en] [--size 1280x720] [--port 5180] [--seconds <whole tour>]
//
// Only when the tour is final and the user asks for it: see the "no recording until asked" rule.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const lang = arg("lang", "fa");
const port = arg("port", "5180");
const [width, height] = arg("size", "1280x720").split("x").map(Number);
const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "public/tour");
fs.mkdirSync(outDir, { recursive: true });
const raw = path.join(outDir, `.tour-${lang}.webm`);

const env = { ...process.env, __NV_PRIME_RENDER_OFFLOAD: "1", __GLX_VENDOR_LIBRARY_NAME: "nvidia", __EGL_VENDOR_LIBRARY_FILENAMES: "/usr/share/glvnd/egl_vendor.d/10_nvidia.json" };
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  env,
  protocolTimeout: 1800000,
  args: ["--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--autoplay-policy=no-user-gesture-required", `--window-size=${width},${height}`],
  defaultViewport: { width, height },
});
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
try {
  const page = await browser.newPage();
  // ?lite=0: always the live 3D here, whatever the GPU is called
  await page.goto(`http://localhost:${port}/?real=1&tour=1&lite=0&lang=${lang}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__tour?.ready && window.__frames > 5, { timeout: 900000, polling: 1000 });
  const duration = Number(arg("seconds", 0)) || (await page.evaluate(() => window.__tour.duration));
  // a quiet lap first, so every chapter's shaders and pictures are ready before filming
  await page.evaluate(() => { window.__tour.setPlaying(false); window.__tour.seek(0); });
  await sleep(20);
  await page.screenshot({ path: path.join(outDir, `poster-${lang}.jpg`), type: "jpeg", quality: 85 });
  const rec = await page.screencast({ path: raw, fps: 30 });
  await page.evaluate(() => window.__tour.setPlaying(true));
  await sleep(duration + 1);
  await rec.stop();
} finally {
  await browser.close();
}
// H.264 in MP4 plays on every phone; faststart lets it begin before it has fully arrived
const out = path.join(outDir, `tour-${lang}.mp4`);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", raw, "-r", "30", "-c:v", "libx264", "-preset", "slow", "-crf", "24", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", out]);
fs.unlinkSync(raw);
console.log(`${path.relative(root, out)} ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
