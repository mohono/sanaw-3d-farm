import * as THREE from "three";
import { Parts, tube, V } from "./geo";
import type { SiteFinish } from "./site";
import { groundAt } from "../land/terrain";

// Farm signs, in Persian first and English under it: a teal band carrying the title in both
// languages, then the details. Persian is set right to left in Vazirmatn with Persian digits.
// The page loads its fonts from Google; the boards are drawn at once with the system fonts and
// drawn again when the real fonts have arrived.

export type SignText = { fa: string; en: string; faLines?: string[]; enLines?: string[] };

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
/** Western digits (and the decimal point) to Persian ones. */
export const faNum = (s: string) => s.replace(/\d/g, (d) => FA_DIGITS[+d]).replace(/(\d|[۰-۹])\.(?=[۰-۹])/g, "$1٫");

const W = 512, H = 384;
const fitted: THREE.CanvasTexture[] = [];

function draw(c: HTMLCanvasElement, t: SignText) {
  const g = c.getContext("2d")!;
  g.fillStyle = "#f2f1ec";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#1d5b58";
  g.fillRect(0, 0, W, 132);
  const fit = (text: string, font: (n: number) => string, start: number, max: number) => {
    let n = start;
    do g.font = font(n--);
    while (g.measureText(text).width > max && n > 14);
  };
  // the band: Persian title on the right, English under it on the left
  g.fillStyle = "#f2f1ec";
  g.direction = "rtl";
  g.textAlign = "right";
  fit(faNum(t.fa), (n) => `bold ${n}px Vazirmatn, Tahoma, sans-serif`, 54, 464);
  g.fillText(faNum(t.fa), W - 24, 64);
  g.direction = "ltr";
  g.textAlign = "left";
  fit(t.en, (n) => `bold ${n}px Inter, sans-serif`, 30, 464);
  g.fillText(t.en, 24, 112);
  // the details: each Persian line with its English line below it
  let y = 178;
  const fa = t.faLines ?? [], en = t.enLines ?? [];
  for (let i = 0; i < Math.max(fa.length, en.length); i++) {
    if (fa[i]) {
      g.fillStyle = "#1f2b27";
      g.direction = "rtl";
      g.textAlign = "right";
      fit(faNum(fa[i]), (n) => `600 ${n}px Vazirmatn, Tahoma, sans-serif`, 34, 464);
      g.fillText(faNum(fa[i]), W - 24, y);
      y += 40;
    }
    if (en[i]) {
      g.fillStyle = "#47544f";
      g.direction = "ltr";
      g.textAlign = "left";
      fit(en[i], (n) => `${n}px Inter, sans-serif`, 25, 464);
      g.fillText(en[i], 24, y);
      y += 44;
    }
  }
  g.strokeStyle = "#1d5b58";
  g.lineWidth = 8;
  g.strokeRect(4, 4, W - 8, H - 8);
}

/** A sign board's texture, redrawn once the page's fonts are in. */
export function signTexture(t: SignText) {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  draw(c, t);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  fitted.push(tex);
  Promise.all([document.fonts.load("bold 40px Vazirmatn"), document.fonts.load("600 30px Vazirmatn"), document.fonts.load("bold 30px Inter")])
    .then(() => {
      draw(c, t);
      tex.needsUpdate = true;
    })
    .catch(() => {});
  return tex;
}

/**
 * A sign on two posts at (x, z), its face turned toward (cos f, sin f): the posts and steel
 * backing go into `p`; returns the board's face geometry and its texture.
 */
export function signBoard(p: Parts<SiteFinish>, x: number, z: number, facing: number, t: SignText, w = 2.4, h = 1.8, low = 0.9) {
  const g = groundAt(x, z);
  const dir = V(Math.cos(facing), 0, Math.sin(facing)), across = V(-dir.z, 0, dir.x), yaw = Math.PI / 2 - facing;
  for (const k of [-w * 0.38, w * 0.38]) {
    const q = V(x, g, z).addScaledVector(across, k).addScaledVector(dir, -0.08);
    p.add("galv", tube(q.clone().setY(g - 0.3), q.clone().setY(g + low + h + 0.05), 0.04, 8));
  }
  const cy = g + low + h / 2;
  p.add("galvDark", new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.03).rotateY(yaw).translate(x - dir.x * 0.02, cy, z - dir.z * 0.02));
  return { geo: new THREE.PlaneGeometry(w, h).rotateY(yaw).translate(x + dir.x * 0.002, cy, z + dir.z * 0.002), tex: signTexture(t) };
}
