import * as THREE from "three";
import { fieldA, passWidth, passX0, passZ0, passZ1 } from "./layout";

// The live harvest of Field A, as one analytic mask every crop surface agrees on.
// The front of the field was cut days ago (baled stubble); in the live block behind it the
// headlands are already open, and the combine works passes along z that move east from the
// track: pass k runs north (toward the yard) when k is even, south when odd. The state is three
// numbers; the ground shader, the edge tufts, the near-camera tufts and the cut-edge wall all
// read the same ones, so they always agree on where the crop stands.

/** How far the harvest has got. */
export type HarvestState = {
  /** passes finished */
  passes: number;
  /** how far along the current pass (0–1, in its direction of travel) */
  progress: number;
  /** 0 normally; rises to 1 as the finished block grows back for the next cycle */
  regrow: number;
  /** the baler behind: windrows picked up (from pass 0, in the combine's order), plus how far along the next it has got */
  baled?: number;
};

export const passX1 = passX0 + passWidth * fieldA.passes;

/** Shared by reference with every crop material: write it once per frame, all of them follow. */
export const harvestUniform = { value: new THREE.Vector4() };

export const harvest: HarvestState = { passes: 0, progress: 0.45, regrow: 0, baled: 0 };

/** Push the state into the shared uniform. */
export function syncHarvest() {
  harvestUniform.value.set(harvest.passes, harvest.progress, harvest.regrow, harvest.baled ?? 0);
}
syncHarvest();

const f = (n: number) => n.toFixed(3);

/**
 * GLSL (declares `uniform vec4 uHarvest`; bind it to harvestUniform):
 *   harvestCutAt(p)        1 where the wheat at world (x, z) has been cut, else 0 (hard edged)
 *   harvestCut(p, fw)      the same, anti-aliased over a pixel footprint fw = fwidth(p)
 *   harvestPath(p)         x: distance across from the centre line of the combine path that cut p;
 *                          y: 0 a live pass, 1 a headland, 2 the front part harvested earlier
 *   harvestShade(p, s)     0–1: how much the standing crop's edge shades cut ground toward a low sun (s = sun direction in xz)
 *   harvestBaledAt(p)      1 where the baler has already picked up the live block's windrow
 */
export const harvestGLSL = /* glsl */ `
uniform vec4 uHarvest;
const vec4 HA_F = vec4(${f(fieldA.x0)}, ${f(fieldA.z0)}, ${f(fieldA.x1)}, ${f(fieldA.z1)});
const vec4 HA_P = vec4(${f(passX0)}, ${f(passZ0)}, ${f(passX1)}, ${f(passZ1)});
const float HA_W = ${f(passWidth)};
float harvestHash(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
float harvestCutAt(vec2 p) {
  if (p.x < HA_F.x || p.x > HA_F.z || p.y < HA_F.y || p.y > HA_F.w) return 0.0;
  if (p.y > HA_P.w) return 1.0; // the front, harvested earlier
  if (p.x < HA_P.x || p.x > HA_P.z || p.y < HA_P.y) return 1.0; // headlands
  float k = floor((p.x - HA_P.x) / HA_W);
  float t = (p.y - HA_P.y) / (HA_P.w - HA_P.y);
  float along = mod(k, 2.0) < 0.5 ? 1.0 - t : t;
  float c = k < uHarvest.x - 0.5 ? 1.0 : abs(k - uHarvest.x) < 0.5 ? step(along, uHarvest.y) : 0.0;
  // growing back for the next cycle: in patches, like a time-lapse
  float patchy = mix(harvestHash(p * 0.21), harvestHash(p * 0.9 + 7.0), 0.35);
  return c * step(uHarvest.z, patchy * 0.98);
}
float harvestCut(vec2 p, vec2 fw) {
  vec2 o = fw * 0.3;
  return 0.25 * (harvestCutAt(p + vec2(-o.x, -o.y)) + harvestCutAt(p + vec2(o.x, -o.y)) + harvestCutAt(p + vec2(-o.x, o.y)) + harvestCutAt(p + vec2(o.x, o.y)));
}
vec2 harvestPath(vec2 p) {
  float k = floor((p.x - HA_P.x) / HA_W);
  float across = p.x - HA_P.x - (k + 0.5) * HA_W;
  if (p.y > HA_P.w) return vec2(across, 2.0);
  if (p.x < HA_P.x) return vec2(p.x - HA_F.x - 6.0, 1.0);
  if (p.x > HA_P.z) return vec2(HA_F.z - 6.0 - p.x, 1.0);
  if (p.y < HA_P.y) { float b = p.y - HA_F.y; return vec2(b - (floor(b / 12.0) + 0.5) * 12.0, 1.0); }
  return vec2(across, 0.0);
}
float harvestBaledAt(vec2 p) {
  if (p.y > HA_P.w || p.y < HA_P.y || p.x < HA_P.x || p.x > HA_P.z) return 0.0;
  float k = floor((p.x - HA_P.x) / HA_W);
  float t = (p.y - HA_P.y) / (HA_P.w - HA_P.y);
  float along = mod(k, 2.0) < 0.5 ? 1.0 - t : t;
  float done = floor(uHarvest.w + 1e-4);
  return k < done - 0.5 ? 1.0 : abs(k - done) < 0.5 ? step(along, uHarvest.w - done) : 0.0;
}
float harvestShade(vec2 p, vec2 s) {
  float sh = 0.0;
  for (int i = 0; i < 4; i++) sh = max(sh, 1.0 - harvestCutAt(p + s * (1.2 + float(i) * 2.5)));
  return sh;
}
`;

/** The same test on the CPU (hard edged, without the regrow patches), for placing things. */
export function cutAt(x: number, z: number, s: HarvestState = harvest) {
  if (x < fieldA.x0 || x > fieldA.x1 || z < fieldA.z0 || z > fieldA.z1) return false;
  if (z > passZ1 || x < passX0 || x > passX1 || z < passZ0) return true;
  const k = Math.floor((x - passX0) / passWidth);
  const t = (z - passZ0) / (passZ1 - passZ0);
  const along = k % 2 === 0 ? 1 - t : t;
  return (k < s.passes || (k === s.passes && along <= s.progress)) && s.regrow < 0.5;
}

/** Where the combine's header is cutting now: its centre (x, z) and its heading (−1 north, +1 south). */
export function cutFront(s: HarvestState = harvest) {
  const k = s.passes;
  const x = passX0 + (k + 0.5) * passWidth;
  const north = k % 2 === 0;
  const z = north ? passZ1 - (passZ1 - passZ0) * s.progress : passZ0 + (passZ1 - passZ0) * s.progress;
  return { x, z, dir: north ? -1 : 1 };
}
