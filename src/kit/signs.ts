import * as THREE from "three";
import { Parts, tube, V } from "./geo";
import type { SiteFinish } from "./site";
import { groundAt } from "../land/terrain";

// The estate's signs, one design on every board in every zone: Persian first and English under
// it, a teal band carrying the title in both languages, then the details, and along the foot the
// farm's own name. Persian is set right to left in Vazirmatn with Persian digits. The page loads
// its fonts from Google; the boards are drawn at once with the system fonts and drawn again when
// the real fonts have arrived.

export type SignText = { fa: string; en: string; faLines?: string[]; enLines?: string[] };

/** The estate's name, on its gate and at the foot of every sign. */
export const FARM_NAME = { fa: "مزرعه ساناو", en: "SANAW FARM" };
export const TEAL = "#1d5b58";
const IVORY = "#f2f1ec";

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
/** Western digits (and the decimal point) to Persian ones. */
export const faNum = (s: string) => s.replace(/\d/g, (d) => FA_DIGITS[+d]).replace(/(\d|[۰-۹])\.(?=[۰-۹])/g, "$1٫");

const W = 512, H = 384;
const fitted: THREE.CanvasTexture[] = [];

/** The foot strip, with the farm's name: from FOOT down to the border. */
const FOOT = H - 44;

function draw(c: HTMLCanvasElement, t: SignText) {
  const g = c.getContext("2d")!;
  g.fillStyle = IVORY;
  g.fillRect(0, 0, W, H);
  g.fillStyle = TEAL;
  g.fillRect(0, 0, W, 132);
  g.fillRect(0, FOOT, W, H - FOOT);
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
  // the details: each Persian line with its English line below it, closed up if they would run into the foot
  const fa = t.faLines ?? [], en = t.enLines ?? [];
  const steps: number[] = [];
  for (let i = 0; i < Math.max(fa.length, en.length); i++) {
    if (fa[i]) steps.push(40);
    if (en[i]) steps.push(44);
  }
  const room = FOOT - 14 - 178, need = steps.slice(0, -1).reduce((a, b) => a + b, 0);
  const k = need > room ? room / need : 1;
  let y = 178;
  for (let i = 0; i < Math.max(fa.length, en.length); i++) {
    if (fa[i]) {
      g.fillStyle = "#1f2b27";
      g.direction = "rtl";
      g.textAlign = "right";
      fit(faNum(fa[i]), (n) => `600 ${n}px Vazirmatn, Tahoma, sans-serif`, Math.round(34 * Math.min(1, k + 0.1)), 464);
      g.fillText(faNum(fa[i]), W - 24, y);
      y += 40 * k;
    }
    if (en[i]) {
      g.fillStyle = "#47544f";
      g.direction = "ltr";
      g.textAlign = "left";
      fit(en[i], (n) => `${n}px Inter, sans-serif`, Math.round(25 * Math.min(1, k + 0.1)), 464);
      g.fillText(en[i], 24, y);
      y += 44 * k;
    }
  }
  // the foot: the farm's name, Persian on the right, English on the left
  g.fillStyle = IVORY;
  g.direction = "rtl";
  g.textAlign = "right";
  g.font = "bold 24px Vazirmatn, Tahoma, sans-serif";
  g.fillText(FARM_NAME.fa, W - 24, H - 15);
  g.direction = "ltr";
  g.textAlign = "left";
  g.font = "600 17px Inter, sans-serif";
  g.fillText(FARM_NAME.en.split("").join(String.fromCharCode(8202)), 24, H - 17);
  g.strokeStyle = TEAL;
  g.lineWidth = 8;
  g.strokeRect(4, 4, W - 8, H - 8);
}

/** A texture drawn by `paint` on a w × h canvas, and drawn again once the page's fonts are in. */
export function paintedTexture(w: number, h: number, paint: (c: HTMLCanvasElement) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  fitted.push(tex);
  Promise.all([document.fonts.load("bold 40px Vazirmatn"), document.fonts.load("600 30px Vazirmatn"), document.fonts.load("bold 30px Inter"), document.fonts.load("600 20px Inter")])
    .then(() => {
      paint(c);
      tex.needsUpdate = true;
    })
    .catch(() => {});
  return tex;
}

/** A sign board's texture. */
export const signTexture = (t: SignText) => paintedTexture(W, H, (c) => draw(c, t));

/** The estate's name board, for the gate: the name in ivory on the teal, Persian over English. */
export function nameTexture() {
  return paintedTexture(1280, 224, (c) => {
    const g = c.getContext("2d")!;
    g.fillStyle = TEAL;
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = IVORY;
    g.lineWidth = 6;
    g.strokeRect(14, 14, c.width - 28, c.height - 28);
    g.fillStyle = IVORY;
    g.textAlign = "center";
    g.direction = "rtl";
    g.font = "bold 104px Vazirmatn, Tahoma, sans-serif";
    g.fillText(FARM_NAME.fa, c.width / 2, 122);
    g.direction = "ltr";
    g.font = "600 44px Inter, sans-serif";
    g.fillText(FARM_NAME.en.split("").join(String.fromCharCode(8201)), c.width / 2, 186);
  });
}

/**
 * A sign on two posts at (x, z), its face turned toward (cos f, sin f): the posts and steel
 * backing go into `p`; returns the board's face geometry and its texture.
 */
export function signBoard(p: Parts<SiteFinish>, x: number, z: number, facing: number, t: SignText, w = 2.4, h = 1.8, low = 0.9) {
  return board(p, x, z, facing, signTexture(t), w, h, low);
}

/** A board on two posts like signBoard, carrying any texture. */
export function board(p: Parts<SiteFinish>, x: number, z: number, facing: number, tex: THREE.Texture, w = 2.4, h = 1.8, low = 0.9) {
  const g = groundAt(x, z);
  const dir = V(Math.cos(facing), 0, Math.sin(facing)), across = V(-dir.z, 0, dir.x), yaw = Math.PI / 2 - facing;
  for (const k of [-w * 0.38, w * 0.38]) {
    const q = V(x, g, z).addScaledVector(across, k).addScaledVector(dir, -0.08);
    p.add("galv", tube(q.clone().setY(g - 0.3), q.clone().setY(g + low + h + 0.05), 0.04, 8));
  }
  const cy = g + low + h / 2;
  p.add("galvDark", new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.03).rotateY(yaw).translate(x - dir.x * 0.02, cy, z - dir.z * 0.02));
  return { geo: new THREE.PlaneGeometry(w, h).rotateY(yaw).translate(x + dir.x * 0.002, cy, z + dir.z * 0.002), tex };
}
