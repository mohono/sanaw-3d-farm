import * as THREE from "three";
import { weathered } from "./weather";
import { receiveMovingShadow } from "./movingShadow";
import { REAL } from "../real/flag";
import { withOcclusion } from "../real/occ";

// The farm's own fleet colours: warm ivory bodywork, graphite chassis and running gear, a deep
// teal stripe, white cab roofs. Chosen to match no real manufacturer, and nothing carries a
// logo. Every machine on the farm draws from these materials, so the fleet reads as one.

export type Finish = "paint" | "accent" | "chassis" | "steel" | "rubber" | "glass" | "roof" | "rim" | "lamp" | "tail" | "amber" | "orange" | "black" | "grain" | "decal" | "window";

export const livery: Record<Finish, string> = {
  paint: "#e2dac7",
  accent: "#1d5b58",
  chassis: "#2a2c2f",
  steel: "#a3a8ab",
  rubber: "#171819",
  glass: "#18232a",
  roof: "#f1efe8",
  rim: "#3a3d40",
  lamp: "#efece0",
  tail: "#8a1a14",
  amber: "#f39a1e",
  orange: "#e0661a",
  black: "#101112",
  grain: "#c99d55",
  decal: "#f4f2ea",
  window: "#1d2b31",
};

/** Loose grain seen close: a tileable speckle of kernels in golden tones (heaps in tanks, carts, trailers). */
function grainTexture() {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#a9813f";
  g.fillRect(0, 0, S, S);
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1600; i++) {
    const l = 0.75 + r() * 0.45;
    g.fillStyle = `rgb(${Math.round(222 * l)},${Math.round(178 * l)},${Math.round(98 * l)})`;
    g.beginPath();
    g.ellipse(r() * S, r() * S, 1.6, 1.0, r() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 4);
  return t;
}

/** A heap of grain under a central fill: steep near the peak, flattening to the walls (radius 1, height 1, base at 0). */
export function heapGeometry() {
  const prof = [[1, 0], [0.93, 0.1], [0.72, 0.38], [0.46, 0.64], [0.22, 0.84], [0.06, 0.96], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(prof, 32);
}

let cache: Record<Finish, THREE.MeshStandardMaterial> | null = null;

/** One shared material per finish. */
export function fleetMaterials() {
  if (cache) return cache;
  const std = (color: string, roughness: number, metalness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  cache = {
    paint: std(livery.paint, 0.38, 0.22),
    accent: std(livery.accent, 0.38, 0.25),
    chassis: std(livery.chassis, 0.55, 0.45),
    steel: std(livery.steel, 0.38, 0.8),
    rubber: std(livery.rubber, 0.92, 0),
    glass: new THREE.MeshPhysicalMaterial({ color: livery.glass, roughness: 0.04, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.4 }),
    roof: std(livery.roof, 0.35, 0.1),
    rim: std(livery.rim, 0.45, 0.6),
    lamp: std(livery.lamp, 0.15, 0.1, { emissive: "#ffefcf", emissiveIntensity: 2.4 }), // work lights on: it is nearly sunset
    tail: std(livery.tail, 0.25, 0.1, { emissive: "#8a0d06", emissiveIntensity: 0.9 }),
    amber: std(livery.amber, 0.3, 0.05, { emissive: "#ff8a00", emissiveIntensity: 0.6, transparent: true, opacity: 0.92 }),
    orange: std(livery.orange, 0.4, 0.05),
    black: std(livery.black, 0.6, 0.3),
    grain: std("#ffffff", 0.95, 0, { map: grainTexture() }),
    decal: std(livery.decal, 0.4, 0.1),
    // cab glass you can see into (the realistic models have a cab interior behind it)
    window: new THREE.MeshPhysicalMaterial({ color: livery.window, roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, transparent: true, opacity: 0.55, depthWrite: false }),
  };
  if (REAL) {
    // factory paint is a dielectric under a clear coat: brighter body colour, a crisp second highlight
    const coat = (color: string, roughness: number) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.14 });
    cache.paint = coat(livery.paint, 0.36);
    cache.accent = coat(livery.accent, 0.34);
    cache.roof = coat(livery.roof, 0.32);
  }
  // the machines shade themselves and each other
  for (const m of Object.values(cache)) receiveMovingShadow(m);
  // and they have been working all day: grime low down, dust on every flat
  // (the showcase machines are kept cleaner: grime dulls the clear coat and greys the ivory)
  for (const k of ["paint", "accent", "chassis", "steel", "roof", "rim", "black", "orange", "decal"] as const)
    weathered(cache[k], "machine", REAL && (k === "paint" || k === "accent" || k === "roof") ? 0.5 : 1);
  if (REAL) for (const m of Object.values(cache)) withOcclusion(m);
  return cache;
}
