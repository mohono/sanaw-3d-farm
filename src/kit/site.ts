import * as THREE from "three";
import { weathered } from "./weather";
import { rng } from "../land/Wheat";
import { receiveMovingShadow } from "./movingShadow";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { REAL } from "../real/flag";
import { upgradeSite } from "../real/materials";

// Finishes for the farm's structures: hot-dip galvanised corrugated steel (grain bins, the
// leg), profiled cladding and roof sheet (sheds), concrete, glass, safety yellow, white
// fibreglass and so on. The ribbed and corrugated ones carry a procedural normal map, scaled so
// one texture repeat is one metre of surface (see uvMeters) or, on a bin, set per bin.

export type SiteFinish =
  | "binWall"
  | "galv"
  | "galvDark"
  | "concrete"
  | "clad"
  | "roof"
  | "frame"
  | "white"
  | "dark"
  | "glass"
  | "yellow"
  | "red"
  | "orange"
  | "green"
  | "blue"
  | "wood"
  | "poly"
  | "lamp"
  | "grate"
  | "screen"
  | "water"
  | "copper"
  | "masonry"
  | "teal";

/** A tileable normal map of parallel ribs across v (corrugation) or u (cladding), `count` per repeat. */
function ribs(count: number, across: "u" | "v", profile: "sine" | "trapezoid") {
  const S = 128;
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const t = ((across === "v" ? y : x) / S) * count;
      const f = t - Math.floor(t);
      // slope of the profile at this point
      let slope: number;
      if (profile === "sine") slope = Math.cos(f * Math.PI * 2) * 0.9;
      else slope = f < 0.15 ? 1.4 : f < 0.35 ? 0 : f < 0.5 ? -1.4 : 0;
      const n = across === "v" ? new THREE.Vector3(0, -slope, 1).normalize() : new THREE.Vector3(-slope, 0, 1).normalize();
      data.set([(n.x * 0.5 + 0.5) * 255, (n.y * 0.5 + 0.5) * 255, (n.z * 0.5 + 0.5) * 255, 255], (y * S + x) * 4);
    }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Spangled galvanising, a little streaked by weather. */
function galvTexture() {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#b8bdc0";
  g.fillRect(0, 0, S, S);
  const r = rng(91);
  for (let i = 0; i < 260; i++) {
    const l = 165 + r() * 50;
    g.fillStyle = `rgba(${l},${l + 3},${l + 6},0.5)`;
    g.beginPath();
    g.ellipse(r() * S, r() * S, 2 + r() * 6, 2 + r() * 6, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 30; i++) {
    g.fillStyle = `rgba(120,118,110,${0.05 + r() * 0.08})`;
    g.fillRect(r() * S, 0, 1 + r() * 3, S);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Concrete: mottled grey with a few cracks and stains. */
/** Yellow facing brick in running bond with pale joints, the usual gate-pillar brick here (one repeat = 1 m square). */
function brickTexture() {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#cfc4ae";
  g.fillRect(0, 0, S, S);
  const r = rng(23);
  const rows = 16, perRow = 5, bh = S / rows, bw = S / perRow;
  for (let j = 0; j < rows; j++)
    for (let i = -1; i < perRow; i++) {
      const x = i * bw + (j % 2 ? bw / 2 : 0), l = 0.86 + r() * 0.22;
      g.fillStyle = `rgb(${Math.round(196 * l)},${Math.round(160 * l)},${Math.round(112 * l)})`;
      g.fillRect(x + 1.5, j * bh + 1.5, bw - 3, bh - 3);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function concreteTexture() {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#a7a49c";
  g.fillRect(0, 0, S, S);
  const r = rng(17);
  for (let i = 0; i < 2500; i++) {
    const l = 140 + r() * 60;
    g.fillStyle = `rgba(${l},${l - 2},${l - 8},0.35)`;
    g.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 3);
  }
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `rgba(90,86,78,${0.025 + r() * 0.035})`;
    g.beginPath();
    g.ellipse(r() * S, r() * S, 10 + r() * 30, 8 + r() * 20, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = "rgba(70,68,62,0.18)";
  for (let i = 0; i < 5; i++) {
    let x = r() * S, y = r() * S;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) g.lineTo((x += (r() - 0.5) * 30), (y += (r() - 0.5) * 30));
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / 4, 1 / 4);
  return t;
}

/** A dryer's perforated screen: rows of small holes. */
function screenTexture() {
  const S = 64;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#b5babd";
  g.fillRect(0, 0, S, S);
  g.fillStyle = "#3c3f42";
  for (let y = 2; y < S; y += 6) for (let x = (y / 6) % 2 ? 2 : 5; x < S; x += 6) g.fillRect(x, y, 2, 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Chain-link fencing: diamonds of galvanised wire on transparency (one repeat = 0.25 m). */
export function chainLinkTexture() {
  const S = 64;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.strokeStyle = "rgba(190,196,200,1)";
  g.lineWidth = 2;
  for (let k = -S; k < S * 2; k += 16) {
    g.beginPath();
    g.moveTo(k, 0);
    g.lineTo(k + S, S);
    g.moveTo(k + S, 0);
    g.lineTo(k, S);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4);
  return t;
}

/** Woven field fence: line wires closer together near the ground, vertical stays every 15 cm (one repeat = 1 m wide, the full height). */
export function wovenWireTexture() {
  const W = 128, H = 128;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.strokeStyle = "rgba(170,175,172,1)";
  g.lineWidth = 1.6;
  // line wires: graduated spacing, tight at the bottom where small animals push
  let y = H - 2, gap = 6;
  while (y > 0) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y);
    g.stroke();
    y -= gap;
    gap = Math.min(18, gap * 1.18);
  }
  for (let x = 0; x < W; x += W / 6.5) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, H);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

let cache: Record<SiteFinish, THREE.MeshStandardMaterial> | null = null;

/** One shared material per structural finish (all of them take the machines' moving shadows). */
export function siteMaterials() {
  if (cache) return cache;
  const galv = galvTexture();
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  const binWall = galv.clone();
  binWall.repeat.set(4, 1);
  const corr = ribs(8, "v", "sine");
  corr.repeat.set(1, 12);
  const clad = ribs(5, "u", "trapezoid");
  const roof = ribs(5, "u", "trapezoid");
  const screen = screenTexture();
  screen.repeat.set(12, 30);
  cache = {
    binWall: std({ map: binWall, normalMap: corr, normalScale: new THREE.Vector2(0.9, 0.9), color: "#ffffff", metalness: 0.65, roughness: 0.42 }),
    galv: std({ map: galv, color: "#e8eaeb", metalness: 0.6, roughness: 0.45 }),
    galvDark: std({ color: "#7f868a", metalness: 0.55, roughness: 0.5 }),
    concrete: std({ map: concreteTexture(), roughness: 0.92 }),
    clad: std({ color: "#ddd6c6", normalMap: clad, normalScale: new THREE.Vector2(0.8, 0.8), metalness: 0.2, roughness: 0.55 }),
    roof: std({ color: "#7b8286", normalMap: roof, normalScale: new THREE.Vector2(0.8, 0.8), metalness: 0.45, roughness: 0.5 }),
    frame: std({ color: "#3b4144", metalness: 0.4, roughness: 0.55 }),
    white: std({ color: "#ecebe6", roughness: 0.6 }),
    dark: std({ color: "#1b1d1f", roughness: 0.6, metalness: 0.2 }),
    glass: new THREE.MeshPhysicalMaterial({ color: "#1b252b", roughness: 0.05, metalness: 0.2, clearcoat: 1, envMapIntensity: 1.3 }),
    yellow: std({ color: "#e3b21f", roughness: 0.5, metalness: 0.15 }),
    red: std({ color: "#a42a22", roughness: 0.5, metalness: 0.2 }),
    orange: std({ color: "#e0661a", roughness: 0.5, metalness: 0.1 }),
    green: std({ color: "#2f6b3a", roughness: 0.5, metalness: 0.2 }),
    blue: std({ color: "#1f4f8c", roughness: 0.4, metalness: 0.2 }),
    wood: std({ color: "#8a6c4c", roughness: 0.9 }),
    poly: std({ color: "#e9eee8", roughness: 0.4, transparent: true, opacity: 0.55, depthWrite: false }),
    lamp: std({ color: "#f2efe2", emissive: "#ffe9c4", emissiveIntensity: 3.2, roughness: 0.2 }), // the yard lights are on
    grate: std({ color: "#2a2b2c", metalness: 0.6, roughness: 0.5 }),
    screen: std({ map: screen, metalness: 0.5, roughness: 0.5 }),
    water: new THREE.MeshPhysicalMaterial({ color: "#3d4f52", roughness: 0.05, metalness: 0.1, clearcoat: 1, envMapIntensity: 1.2 }),
    copper: std({ color: "#b06f3c", metalness: 0.7, roughness: 0.35 }),
    masonry: std({ map: brickTexture(), roughness: 0.9 }),
    // the estate's own colour (the fleet's stripe, the signs' band): gate arch, flagpole, trims
    teal: std({ color: "#1d5b58", roughness: 0.45, metalness: 0.3 }),
  };
  if (REAL) upgradeSite(cache);
  for (const m of Object.values(cache)) receiveMovingShadow(m);
  // weathered by a few seasons
  for (const k of ["binWall", "galv", "galvDark", "grate"] as const) weathered(cache[k], "galv");
  for (const k of ["clad", "roof", "frame", "white", "yellow", "red", "orange", "green", "blue", "teal"] as const) weathered(cache[k], "painted");
  weathered(cache.concrete, "concrete");
  return cache;
}

/**
 * Small painted parts can all share one mesh, their colour riding on the vertices: takes the
 * given finishes out of `parts` and returns them merged (to draw with a vertex-coloured material).
 */
export function gatherPaint(parts: Map<SiteFinish, THREE.BufferGeometry>, finishes: SiteFinish[]) {
  const sm = siteMaterials();
  const list: THREE.BufferGeometry[] = [];
  for (const k of finishes) {
    const g = parts.get(k);
    if (!g) continue;
    const c = sm[k].color, n = g.getAttribute("position").count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    list.push(g);
    parts.delete(k);
  }
  return mergeGeometries(list);
}
