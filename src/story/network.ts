import * as THREE from "three";
import { hq, power } from "../estate/layout";
import type { Pt } from "../kit/geo";
import { polePlaces } from "../land/PowerLine";
import { groundAt } from "../land/terrain";
import { ghParents } from "../smart/ghFans";
import { deviceAnchors, deviceCables, valveIds } from "../smart/Network";
import type { DeviceId } from "./cues";
import { SECTIONS } from "./lands";

// The SANAW network on the estate, as the platform story draws it: who reports to whom, and the way
// each link really runs: along the real cable where the kit lays one (smart/Network's `wire`), else
// as below. A module talks to its station over the station's cable bus; a Field Station
// is wired to the gateway, so that link follows the estate's pole lines to the HQ; the gateway and the
// Cellular Station reach the cloud over the internet, drawn as an arc into the sky. Nothing here goes
// through the air between gateway and stations, and nothing touches the unbranded mast.

/**
 * Each device's next hop toward the cloud, tier by tier as the hardware is: a probe to its Sensor
 * Hub; a module (relay, drive, solar unit, hub) to its Field Station over the station's wired bus; a
 * Field Station to the SANAW Gateway over its cable; the Gateway to the on-site server; the server
 * to the 4G modem, and the modem over the air to SANAW Cloud. A Cellular Station goes straight up.
 */
export const PARENT: Record<DeviceId, DeviceId> = {
  modem: "cloud",
  server: "modem",
  gateway: "server",
  // the Field Stations, wired to the gateway; the Cellular Station, straight to the cloud
  "water.station": "gateway",
  "wheat.station": "gateway",
  "orchard.station": "gateway",
  "grain.station": "gateway",
  "maize.station": "cloud",
  // each station's modules
  ...under("water.station", ["water.pump", "water.booster", "water.valve", "water.flowHub", "water.pressureHub", "water.tankHub", "water.tank2Hub"]),
  ...under("wheat.station", ["wheat.climateHub", "wheat.soilHub", "wheat.solar"]),
  ...under("maize.station", ["maize.pivot", "maize.climateHub", "maize.soilHub", "maize.solar", "maize.pressureHub", "maize.soil2Hub"]),
  // the greenhouses: a station per compartment, a relay per fan (smart/ghFans)
  ...ghParents("ghA"),
  ...ghParents("ghB", true),
  // the garden: the well pump, the booster, a relay at each valve box, the drip main's hub, the tank's, two soil stations
  ...under("orchard.station", ["orchard.pump", "orchard.booster", ...valveIds, "orchard.flowHub", "orchard.pressureHub", "orchard.tankHub", ...[1, 2, 3, 4, 5, 6, 7].map((n) => `orchard.soilHub${n}`), "orchard.canopyNetHub", "orchard.canopyHub", "orchard.canopyLowHub", "orchard.frost", "orchard.frost2", "orchard.coldComp", "orchard.coldDoor", "orchard.coldHub", "orchard.filterDpHub"]),
  ...under("grain.station", ["grain.hub", "grain.fan", "grain.fan2", "grain.fan3", "grain.fan4", ...[1, 2, 3, 4].flatMap((n) => [`grain.bin${n}LevelHub`, `grain.bin${n}AirHub`])]),
  "weather.station": "gateway",
  ...under("weather.station", ["weather.climateHub", "weather.lightHub", "weather.windHub", "weather.dirHub", "weather.solar"]),
  // the probes, each on its Sensor Hub (the wind's transmitters on the hubs' 4–20 mA inputs)
  "water.flow": "water.flowHub",
  "water.tank": "water.tankHub",
  "water.tank2": "water.tank2Hub",
  "water.pressure": "water.pressureHub",
  "wheat.soil": "wheat.soilHub",
  "maize.soil": "maize.soilHub",
  "wheat.climate": "wheat.climateHub",
  "maize.climate": "maize.climateHub",
  "grain.climate": "grain.hub",
  ...Object.fromEntries([1, 2, 3, 4].flatMap((n) => [[`grain.bin${n}Level`, `grain.bin${n}LevelHub`], [`grain.bin${n}Air`, `grain.bin${n}AirHub`]])),
  "maize.pressure": "maize.pressureHub",
  "maize.soil2": "maize.soil2Hub",
  "orchard.tank": "orchard.tankHub",
  "orchard.flow": "orchard.flowHub",
  "orchard.pressure": "orchard.pressureHub",
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`orchard.soil${n}`, `orchard.soilHub${n}`])),
  ...Object.fromEntries(["canopyNet", "canopy", "canopyLow"].map((p) => [`orchard.${p}`, `orchard.${p}Hub`])),
  "orchard.cold": "orchard.coldHub",
  "orchard.filterDp": "orchard.filterDpHub",
  "weather.climate": "weather.climateHub",
  "weather.light": "weather.lightHub",
  "weather.wind": "weather.windHub",
  "weather.windDir": "weather.dirHub",
};
function under(station: DeviceId, modules: DeviceId[]) {
  return Object.fromEntries(modules.map((m) => [m, station]));
}

/** Points a link passes on the way, besides its two ends (none now: every hub is a tier of its own). */
const VIA: Record<DeviceId, DeviceId> = {};

/** Which pole line each Field Station's cable takes back to the HQ: the last pole of a tap, or a pole of the main line. */
const STATION_LINE: Record<DeviceId, { tap: number } | { main: true } | { ground: true }> = {
  "water.station": { tap: 2 },
  "ghA.station": { tap: 3 },
  "ghA.station2": { tap: 3 },
  "ghB.station": { tap: 4 },
  "ghB.station2": { tap: 4 },
  "ghA.roof": { tap: 3 },
  "ghA.roof2": { tap: 3 },
  "ghA.boiler": { tap: 3 },
  "ghA.fert": { tap: 3 },
  "ghB.fert": { tap: 4 },
  "ghB.roof": { tap: 4 },
  "ghB.roof2": { tap: 4 },
  "ghB.boiler": { tap: 4 },
  "orchard.station": { tap: 5 },
  "wheat.station": { main: true },
  "grain.station": { main: true },
  // the weather station, beside the office: a cable under the grass to the gateway
  "weather.station": { ground: true },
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
  return [station.clone(), ...alongPoles(power.taps[i], tapEnd(i), tapStart(i)), ...mainToGateway(tapStart(i), gateway)];
}

/** From a station by the main line: across to its nearest pole, then up the main line to the HQ. */
function stationOnMain(station: THREE.Vector3, gateway: THREE.Vector3) {
  return [station.clone(), at(station.x, station.z, ON_POLES * 0.5), ...mainToGateway([station.x, station.z], gateway)];
}

/** Along the main line from its pole nearest `from` to the office's tap, along that, and down into the office's cabinet: the switch, then the gateway. */
function mainToGateway(from: Pt, gateway: THREE.Vector3) {
  const office = tapEnd(0);
  const into = cables().get("@office.in");
  return [
    ...alongPoles(main, from, tapStart(0)),
    ...alongPoles(power.taps[0], tapStart(0), office),
    ...(into ? into.map((p) => p.clone()) : [V(gateway.x - 0.1, groundAt(office[0], office[1]) + ON_POLES - 1.5, gateway.z), gateway.clone()]),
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
  // over the air: from the antenna's tip, where the kit wires one up to it
  const cable = cables().get(child);
  if (parent === "cloud") return cable ? [...cable.map((p) => p.clone()), ...toSky(cable[cable.length - 1], cloud).slice(1)] : toSky(a, cloud);
  const b = A.get(parent);
  if (!b) return null;
  // where the kit lays a real cable, the link is that cable (a station's runs to the foot of the line)
  const line = STATION_LINE[child];
  if (cable && line && "tap" in line) return [...cable, ...alongPoles(power.taps[line.tap], tapEnd(line.tap), tapStart(line.tap)), ...mainToGateway(tapStart(line.tap), b)];
  if (cable && !line) return cable.map((p) => p.clone());

  // a Field Station, wired to the gateway along the pole lines
  if (line) {
    if ("tap" in line) return stationOnTap(line.tap, a, b);
    if ("main" in line) return stationOnMain(a, b);
    // under the grass to the foot of the office's cabinet, and up into it
    const into = cables().get("@office.ground");
    if (into) return [...drop(a), ...groundRun(at(a.x, a.z, ON_GROUND), at(into[0].x, into[0].z, ON_GROUND)).slice(1), ...into.map((p) => p.clone())];
    return [...drop(a), ...groundRun(at(a.x, a.z, ON_GROUND), at(b.x - 0.3, b.z, ON_GROUND)).slice(1), b.clone()];
  }

  // a module on the station's bus: down to the pad, across it (through its Sensor Hub), up the station's pole
  const via = VIA[child] ? A.get(VIA[child]) : undefined;
  const pts = [...drop(a)];
  if (via) pts.push(...groundRun(pts[pts.length - 1], at(via.x, via.z, ON_GROUND)).slice(1), via.clone(), at(via.x, via.z, ON_GROUND));
  pts.push(...groundRun(pts[pts.length - 1], at(b.x, b.z, ON_GROUND)).slice(1), b.clone());
  return pts;
}

let cache: Map<DeviceId, THREE.Vector3> | null = null;
const anchors = () => (cache ??= deviceAnchors());
let cableCache: Map<DeviceId, THREE.Vector3[]> | null = null;
const cables = () => (cableCache ??= deviceCables());

/** Where a device is; the cloud and the manager's phone are where the moment puts them. */
export function anchorOf(id: DeviceId, cloud: THREE.Vector3, phone?: THREE.Vector3) {
  if (id === "cloud") return cloud;
  if (id === "phone") return phone ?? null;
  const land = SECTIONS.find((s) => s.id === id);
  if (land) {
    const x = (land.rect.x0 + land.rect.x1) / 2, z = (land.rect.z0 + land.rect.z1) / 2;
    return V(x, groundAt(x, z) + 1, z);
  }
  return anchors().get(id) ?? null;
}

/** The gateway's office, for views that frame it. */
export const office = hq.office;
