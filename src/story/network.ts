import * as THREE from "three";
import { hq, power } from "../estate/layout";
import type { Pt } from "../kit/geo";
import { polePlaces } from "../land/PowerLine";
import { groundAt } from "../land/terrain";
import { deviceAnchors } from "../smart/Network";
import type { DeviceId } from "./cues";

// The SANAW network on the estate, as the platform story draws it: who reports to whom, and the way
// each link really runs. A module talks to its station over the station's cable bus; a Field Station
// is wired to the gateway, so that link follows the estate's pole lines to the HQ; the gateway and the
// Cellular Station reach the cloud over the internet, drawn as an arc into the sky. Nothing here goes
// through the air between gateway and stations, and nothing touches the unbranded mast.

/** Each device's next hop toward the cloud. */
export const PARENT: Record<DeviceId, DeviceId> = {
  gateway: "cloud",
  "water.station": "gateway",
  "water.pump": "water.station",
  "water.booster": "water.station",
  "water.flow": "water.station",
  "water.tank": "water.station",
};

/** Points a link passes on the way, besides its two ends: a probe's cable runs through its Sensor Hub. */
const VIA: Record<DeviceId, DeviceId> = {
  "water.flow": "water.flowHub",
  "water.tank": "water.tankHub",
};

/** The hops a reading takes from a device up to `to` (the cloud unless said). */
export function upPath(from: DeviceId, to: DeviceId = "cloud"): DeviceId[] {
  const out = [from];
  while (out[out.length - 1] !== to && PARENT[out[out.length - 1]]) out.push(PARENT[out[out.length - 1]]);
  return out;
}

/** The hops a command takes from `from` (the cloud unless said) down to a device. */
export const downPath = (to: DeviceId, from: DeviceId = "cloud") => upPath(to, from).reverse();

/** How high the station-to-gateway cable hangs on the poles, above the ground. */
const ON_POLES = 6;
/** A cable laid along the ground, just above it so it isn't lost in the surface. */
const ON_GROUND = 0.06;

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const at = (x: number, z: number, h: number) => V(x, groundAt(x, z) + h, z);

/** A straight run along the ground from a to b, its height following the land. */
function groundRun(a: THREE.Vector3, b: THREE.Vector3, step = 6) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / step));
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) out.push(at(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, ON_GROUND));
  return out;
}

/** Along a pole line from its pole nearest `from` to its pole nearest `to`, at cable height. */
function alongPoles(line: Pt[], from: Pt, to: Pt) {
  const poles = polePlaces(line).map((q) => q.p);
  const near = ([x, z]: Pt) => poles.reduce((b, p, i) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(poles[b].x - x, poles[b].z - z) ? i : b), 0);
  const i = near(from), j = near(to);
  const run = i <= j ? poles.slice(i, j + 1) : poles.slice(j, i + 1).reverse();
  return run.map((p) => V(p.x, p.y + ON_POLES, p.z));
}

/** A device down its post or wall to the ground. */
const drop = (a: THREE.Vector3) => [a.clone(), at(a.x, a.z, ON_GROUND)];

const main = power.main;
/** Where each tap leaves the main line. */
const tapStart = (i: number) => power.taps[i][0];
const tapEnd = (i: number) => power.taps[i][power.taps[i].length - 1];

/** From a station on the last pole of tap `i` to the gateway on the HQ office: back along its tap, up the main line, along the office's tap. */
function stationOnTap(i: number, station: THREE.Vector3, gateway: THREE.Vector3) {
  const office = tapEnd(0);
  return [
    station.clone(),
    ...alongPoles(power.taps[i], tapEnd(i), tapStart(i)),
    ...alongPoles(main, tapStart(i), tapStart(0)),
    ...alongPoles(power.taps[0], tapStart(0), office),
    // from the office's pole across to the gable, and down to the gateway
    V(gateway.x - 0.1, groundAt(office[0], office[1]) + ON_POLES - 1.5, gateway.z),
    gateway.clone(),
  ];
}

/** The internet: an arc from the ground up into the sky. */
function toSky(a: THREE.Vector3, cloud: THREE.Vector3) {
  const c = V(a.x, (a.y + cloud.y) * 0.62, a.z);
  return new THREE.QuadraticBezierCurve3(a.clone(), c, cloud.clone()).getPoints(24);
}

/** The way one link runs, child to parent, in world space. The cloud's point is the moment's. */
export function route(child: DeviceId, cloud: THREE.Vector3): THREE.Vector3[] | null {
  const A = anchors();
  const a = A.get(child), parent = PARENT[child];
  if (!a || !parent) return null;
  if (parent === "cloud") return toSky(a, cloud);
  const b = A.get(parent);
  if (!b) return null;

  // a Field Station on the water hub's pole, wired to the gateway along the pole lines
  if (child === "water.station") return stationOnTap(2, a, b);

  // a module on the station's bus: down to the pad, across it (through its Sensor Hub), up the station's pole
  const via = VIA[child] ? A.get(VIA[child]) : undefined;
  const pts = [...drop(a)];
  if (via) pts.push(...groundRun(pts[pts.length - 1], at(via.x, via.z, ON_GROUND)).slice(1), via.clone(), at(via.x, via.z, ON_GROUND));
  pts.push(...groundRun(pts[pts.length - 1], at(b.x, b.z, ON_GROUND)).slice(1), b.clone());
  return pts;
}

let cache: Map<DeviceId, THREE.Vector3> | null = null;
const anchors = () => (cache ??= deviceAnchors());

/** Where a device is, for the cloud the moment's point. */
export function anchorOf(id: DeviceId, cloud: THREE.Vector3) {
  return id === "cloud" ? cloud : anchors().get(id) ?? null;
}

/** The gateway's office, for views that frame it. */
export const office = hq.office;
