import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box3, tint, tube, uvMeters, plain, V } from "../kit/geo";
import { livery } from "../kit/livery";
import { BIN } from "./layout";
import { DECK_Y } from "./work";

const DECK = { y: DECK_Y };

// The orchard's machines in the farm's own fleet colours, built narrow for 3.5 m alleys. Each is
// one geometry with its colours on the vertices, so all of them together are a handful of draws;
// the farm's 180 hp row tractor would not fit between these rows. Local frames: x forward, y up,
// z across, on the ground, origin under the rear (or only) axle.

const C = { ...livery, white: "#e9eae4", tank: "#e8e9e2", hi: "#d4f02a", skin: "#b98a68", cloth: "#3d4f63", steel: "#a3a8ab", yellow: "#e3b21f" };

const add = (list: THREE.BufferGeometry[], g: THREE.BufferGeometry, c: string) => list.push(tint(g, c));
const b = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => box3(x0, x1, y0, y1, z0, z1);

/** A lugged tyre on its rim, radius 1 and width 1 (scaled per wheel), its axle along z. */
export function wheelUnit() {
  const list: THREE.BufferGeometry[] = [];
  add(list, new THREE.CylinderGeometry(0.93, 0.93, 1, 18).rotateX(Math.PI / 2), C.rubber);
  add(list, new THREE.CylinderGeometry(0.6, 0.6, 1.04, 14).rotateX(Math.PI / 2), C.paint);
  add(list, new THREE.CylinderGeometry(0.2, 0.2, 1.12, 8).rotateX(Math.PI / 2), C.chassis);
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    add(list, new THREE.BoxGeometry(0.14, 0.09, 1.0).rotateY(k % 2 ? 0.4 : -0.4).translate(0, 0.95, 0).rotateZ(a), C.rubber);
  }
  return mergeGeometries(list);
}

export const TRACTOR = { wheelbase: 1.85, rear: { r: 0.62, w: 0.3, z: 0.56 }, front: { r: 0.38, w: 0.2, z: 0.5 }, hitchX: -0.85 };

/** A narrow specialist tractor: 1.42 m over the tyres, a low hood, a small cab. */
export function narrowTractor() {
  const L = TRACTOR.wheelbase;
  const l: THREE.BufferGeometry[] = [];
  add(l, b(-0.7, L + 0.5, 0.38, 0.72, -0.27, 0.27), C.chassis);
  add(l, b(L - 0.08, L + 0.08, 0.3, 0.46, -0.44, 0.44), C.chassis);
  add(l, b(0.55, L + 0.5, 0.72, 1.3, -0.3, 0.3), C.paint); // hood
  add(l, b(L + 0.5, L + 0.54, 0.76, 1.26, -0.26, 0.26), C.black);
  for (const s of [-1, 1]) {
    add(l, b(0.65, L + 0.45, 1.16, 1.2, s * 0.3 - 0.012, s * 0.3 + 0.012), C.accent);
    add(l, b(L + 0.44, L + 0.54, 1.12, 1.22, s * 0.21 - 0.05, s * 0.21 + 0.05), C.lamp);
  }
  add(l, tube(V(0.85, 1.3, 0.2), V(0.85, 2.15, 0.2), 0.035, 7), C.steel);
  // cab
  add(l, b(-0.62, 0.55, 0.78, 1.1, -0.5, 0.5), C.paint);
  add(l, b(-0.58, 0.5, 1.1, 2.08, -0.47, 0.47), C.glass);
  for (const [x, s] of [[0.5, 1], [0.5, -1], [-0.58, 1], [-0.58, -1]] as const) add(l, b(x - 0.025, x + 0.025, 1.1, 2.08, s * 0.47 - 0.025, s * 0.47 + 0.025), C.chassis);
  add(l, b(-0.68, 0.58, 2.08, 2.2, -0.56, 0.56), C.roof);
  for (const s of [-1, 1]) {
    add(l, b(0.56, 0.6, 2.1, 2.17, s * 0.3 - 0.07, s * 0.3 + 0.07), C.lamp);
    // the fenders over the rear tyres
    add(l, b(-0.55, 0.55, 1.26, 1.32, s * 0.56 - 0.17, s * 0.56 + 0.17), C.paint);
    add(l, b(-0.58, -0.52, 0.8, 1.3, s * 0.56 - 0.17, s * 0.56 + 0.17), C.paint);
    add(l, b(0.52, 0.58, 0.8, 1.3, s * 0.56 - 0.17, s * 0.56 + 0.17), C.paint);
    add(l, b(-0.6, -0.57, 1.05, 1.15, s * 0.62 - 0.05, s * 0.62 + 0.05), C.tail);
  }
  // drawbar, hitch, driver's outline through the glass
  add(l, b(-0.95, -0.55, 0.36, 0.46, -0.08, 0.08), C.chassis);
  add(l, b(-0.2, 0.15, 1.1, 1.75, -0.18, 0.18), C.cloth);
  add(l, new THREE.SphereGeometry(0.11, 8, 6).translate(-0.02, 1.86, 0), C.skin);
  return mergeGeometries(l);
}

export const SPRAYER = { wheel: { r: 0.45, w: 0.24, z: 0.74 }, fanX: -1.55 };

/** A trailed air-blast sprayer: a 1,500 L tank, the axial fan in its shroud behind, nozzle arcs either side. */
export function sprayerModel() {
  const l: THREE.BufferGeometry[] = [];
  const cy = 1.08;
  add(l, new THREE.CylinderGeometry(0.62, 0.62, 2, 18).rotateZ(Math.PI / 2).translate(-0.05, cy, 0), C.tank);
  add(l, new THREE.SphereGeometry(0.62, 16, 8).scale(0.45, 1, 1).translate(0.95, cy, 0), C.tank);
  add(l, new THREE.CylinderGeometry(0.628, 0.628, 0.1, 18).rotateZ(Math.PI / 2).translate(0.2, cy, 0), C.accent);
  add(l, new THREE.CylinderGeometry(0.18, 0.18, 0.1, 12).translate(0.1, cy + 0.65, 0), C.chassis); // lid
  add(l, b(-1.2, 1.05, 0.44, 0.56, -0.45, 0.45), C.chassis);
  add(l, b(-0.05, 0.05, 0.42, 0.5, -0.75, 0.75), C.chassis);
  add(l, tube(V(0.95, 0.5, 0), V(2.45, 0.42, 0), 0.05, 7), C.chassis); // drawbar
  // the shroud, its grille at the back, the nozzle manifolds as arcs
  add(l, new THREE.CylinderGeometry(0.74, 0.7, 0.5, 18, 1, true).rotateZ(Math.PI / 2).translate(SPRAYER.fanX + 0.3, cy, 0), C.chassis);
  add(l, new THREE.CylinderGeometry(0.72, 0.72, 0.03, 18, 1, true).rotateZ(Math.PI / 2).translate(SPRAYER.fanX + 0.05, cy, 0), C.steel);
  for (let k = 0; k < 4; k++) add(l, new THREE.BoxGeometry(0.02, 1.44, 0.02).rotateX((k * Math.PI) / 4).translate(SPRAYER.fanX, cy, 0), C.steel);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const a = -0.9 + (k / 6) * 1.8;
      const cz = s * Math.cos(a) * 0.86, y = cy + Math.sin(a) * 0.86;
      add(l, tube(V(SPRAYER.fanX + 0.34, y, cz), V(SPRAYER.fanX + 0.34, y + Math.sin(a) * 0.1, cz + s * Math.cos(a) * 0.1), 0.018, 5), C.black);
    }
    const pts = [-0.9, -0.3, 0.3, 0.9].map((a) => V(SPRAYER.fanX + 0.34, cy + Math.sin(a) * 0.86, s * Math.cos(a) * 0.86));
    for (let k = 0; k < 3; k++) add(l, tube(pts[k], pts[k + 1], 0.016, 5), C.steel);
  }
  return mergeGeometries(l);
}

/** A rear-mounted flail mower, a little narrower than the alley's clear width: drawn from the tractor's hitch back. */
export function mowerModel() {
  const l: THREE.BufferGeometry[] = [];
  const x0 = -1.75, x1 = -0.95;
  add(l, b(x0, x1, 0.18, 0.62, -0.92, 0.92), C.orange);
  add(l, b(x0 - 0.1, x1 - 0.1, 0.62, 0.68, -0.82, 0.82), C.chassis);
  for (const s of [-1, 1]) {
    add(l, b(x0, x1, 0.02, 0.2, s * 0.92 - 0.03, s * 0.92 + 0.03), C.chassis); // skid
    add(l, tube(V(x1, 0.5, s * 0.38), V(-0.75, 0.62, s * 0.3), 0.03, 5), C.chassis); // lower links
  }
  add(l, tube(V(x1, 0.68, 0), V(-0.7, 1.0, 0), 0.03, 5), C.chassis); // top link
  add(l, tube(V(x1, 0.55, 0), V(-0.7, 0.68, 0), 0.03, 5), C.steel); // PTO shaft
  add(l, new THREE.CylinderGeometry(0.1, 0.1, 1.7, 10).rotateX(Math.PI / 2).translate(x0 - 0.02, 0.14, 0), C.steel); // the rear roller
  return mergeGeometries(l);
}

export const BIN_TRAILER = { wheel: { r: 0.33, w: 0.2, z: 0.78 } };

/** A bin trailer with room for two bins on its low deck, and a side-loader's pillar. */
export function binTrailerModel() {
  const l: THREE.BufferGeometry[] = [];
  const y0 = DECK.y - 0.1;
  add(l, b(-1.5, 1.5, y0, DECK.y, -0.68, 0.68), C.accent);
  for (const z of [-0.68, 0.68]) add(l, b(-1.5, 1.5, y0 - 0.08, y0, z - 0.04, z + 0.04), C.chassis);
  add(l, b(-0.05, 0.05, 0.28, y0, -0.78, 0.78), C.chassis);
  add(l, tube(V(1.5, 0.52, 0), V(2.65, 0.42, 0), 0.05, 7), C.chassis);
  add(l, b(-0.1, 0.1, y0, DECK.y + 1.4, 0.66, 0.74), C.paint); // the loader's pillar, on the bins' side
  add(l, b(-0.8, 0.8, DECK.y + 1.3, DECK.y + 1.4, 0.66, 0.74), C.paint);
  for (const x of [-1.5, 1.5]) add(l, b(x - 0.03, x + 0.03, y0, DECK.y + 0.24, -0.68, 0.68), C.tail);
  return mergeGeometries(l);
}

export const FORK = { front: { x: 0, r: 0.35, w: 0.26, z: 0.52 }, rear: { x: -1.45, r: 0.27, w: 0.2, z: 0.48 }, mastX: 0.36 };

/** A compact diesel forklift, with a driver seated under the guard. */
export function forkliftModel() {
  const l: THREE.BufferGeometry[] = [];
  const { mastX } = FORK;
  add(l, b(-1.95, 0.25, 0.25, 0.9, -0.5, 0.5), C.orange);
  add(l, b(-2.05, -1.45, 0.3, 1.2, -0.48, 0.48), C.chassis); // counterweight
  add(l, b(-1.1, -0.2, 0.9, 1, -0.42, 0.42), C.chassis);
  add(l, b(-1.05, -0.65, 1, 1.35, -0.22, 0.22), C.black); // seat
  add(l, b(-0.2, 0, 0.9, 1.25, -0.22, 0.22), C.chassis); // steering column
  // the overhead guard
  for (const [x, s] of [[-1.25, 1], [-1.25, -1], [0.1, 1], [0.1, -1]] as const) add(l, tube(V(x, 0.9, s * 0.46), V(x * 0.9, 2.08, s * 0.44), 0.025, 5), C.black);
  add(l, b(-1.3, 0.18, 2.06, 2.12, -0.48, 0.48), C.black);
  // the driver
  add(l, b(-0.9, -0.62, 1.3, 1.75, -0.17, 0.17), C.hi);
  add(l, b(-0.62, -0.25, 1.05, 1.2, -0.17, 0.17), C.cloth);
  add(l, new THREE.SphereGeometry(0.11, 8, 6).translate(-0.75, 1.88, 0), C.skin);
  // the mast
  for (const s of [-1, 1]) add(l, b(mastX - 0.05, mastX + 0.05, 0.05, 2.5, s * 0.36 - 0.05, s * 0.36 + 0.05), C.chassis);
  add(l, b(mastX - 0.04, mastX + 0.04, 2.4, 2.5, -0.36, 0.36), C.chassis);
  add(l, b(mastX - 0.04, mastX + 0.04, 0.3, 0.38, -0.36, 0.36), C.chassis);
  return mergeGeometries(l);
}

export const PLATFORM = { wheel: { r: 0.32, w: 0.2 }, deckY: 1.15, axles: [-1.2, 1.2], z: 0.62 };

/** A self-propelled work platform: the crew stand on its railed deck, at the height of the upper branches. */
export function platformModel() {
  const l: THREE.BufferGeometry[] = [];
  const { deckY } = PLATFORM;
  add(l, b(-1.7, 1.7, 0.32, 0.56, -0.5, 0.5), C.chassis);
  add(l, b(-1.7, -0.5, 0.56, 0.95, -0.42, 0.42), C.orange); // engine, under the deck
  for (const x of [-1.5, 1.5]) for (const s of [-1, 1]) add(l, tube(V(x, 0.56, s * 0.4), V(x, deckY, s * 0.55), 0.03, 5), C.yellow);
  add(l, b(-1.75, 1.75, deckY - 0.06, deckY, -0.68, 0.68), C.chassis);
  for (const s of [-1, 1]) {
    const y = deckY + 1;
    add(l, tube(V(-1.7, y, s * 0.66), V(1.7, y, s * 0.66), 0.02, 5), C.yellow);
    add(l, tube(V(-1.7, y - 0.5, s * 0.66), V(1.7, y - 0.5, s * 0.66), 0.018, 5), C.yellow);
    for (const x of [-1.7, -0.6, 0.6, 1.7]) add(l, tube(V(x, deckY, s * 0.66), V(x, y, s * 0.66), 0.02, 5), C.yellow);
  }
  add(l, b(1.4, 1.6, deckY, deckY + 0.95, -0.2, 0.2), C.chassis); // the controls
  return mergeGeometries(l);
}

/** One fruit bin: four walls and a floor, open at the top, origin under its middle. Boards come from the material's map. */
export function binModel() {
  const { w, d, h } = BIN;
  const t = 0.03;
  const parts = [box3(-w / 2, w / 2, 0.06, 0.1, -d / 2, d / 2), box3(-w / 2, w / 2, 0.06, h, -d / 2, -d / 2 + t), box3(-w / 2, w / 2, 0.06, h, d / 2 - t, d / 2), box3(-w / 2, -w / 2 + t, 0.06, h, -d / 2, d / 2), box3(w / 2 - t, w / 2, 0.06, h, -d / 2, d / 2), box3(-w / 2, w / 2, 0, 0.06, -d / 2 + 0.1, -d / 2 + 0.3), box3(-w / 2, w / 2, 0, 0.06, d / 2 - 0.3, d / 2 - 0.1)];
  return mergeGeometries(parts.map((g) => plain(uvMeters(g))));
}

/** The boards on a bin's walls: strips of pale timber with dark gaps (one repeat a metre). */
export function binTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#b0946a";
  g.fillRect(0, 0, 128, 128);
  let y = 0;
  let seed = 11;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  while (y < 128) {
    g.fillStyle = `rgb(${150 + r() * 30},${128 + r() * 26},${98 + r() * 24})`;
    g.fillRect(0, y, 128, 19);
    for (let k = 0; k < 4; k++) {
      g.fillStyle = "rgba(90,70,48,0.18)";
      g.fillRect(0, y + r() * 19, 128, 1);
    }
    g.fillStyle = "#38291c";
    g.fillRect(0, y + 19, 128, 5);
    y += 24;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** The top of the fruit in a bin: a tray of apples. Origin at the fruit's level. */
export function fruitTopModel() {
  let seed = 48271;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const list: THREE.BufferGeometry[] = [];
  const { w, d } = BIN;
  add(list, new THREE.BoxGeometry(w - 0.08, 0.02, d - 0.08).translate(0, -0.02, 0), "#8a7a2c");
  // a jittered grid: a level layer of fruit, wall to wall
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 7; j++) {
      const x = ((i + 0.5) / 7 - 0.5) * (w - 0.14) + (r() - 0.5) * 0.04, z = ((j + 0.5) / 7 - 0.5) * (d - 0.14) + (r() - 0.5) * 0.04;
      add(list, new THREE.IcosahedronGeometry(0.075, 0).translate(x, 0.01 + r() * 0.03, z), r() > 0.25 ? "#d8c24f" : "#c9a544");
    }
  return mergeGeometries(list);
}

/** A figure from afar: legs, a hi-vis torso, a head. */
export function farFigure() {
  const l: THREE.BufferGeometry[] = [];
  add(l, b(-0.1, 0.1, 0, 0.9, -0.18, 0.18), "#30343a");
  add(l, b(-0.14, 0.14, 0.9, 1.5, -0.22, 0.22), C.hi);
  add(l, b(-0.1, 0.1, 1.52, 1.75, -0.1, 0.1), C.skin);
  return mergeGeometries(l);
}
