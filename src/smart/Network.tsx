import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { hq, power } from "../estate/layout";
import { PANEL as WELL_PANEL } from "../farm/PumpStation";
import { booster, pivot, pumpPad, reservoir, reservoir2, weatherMast, weatherPlot, yard as grainYard, yardPlan } from "../farm/layout";
import { vcyl } from "../kit/build";
import { box3, tube, V, type Pt } from "../kit/geo";
import { Lamps, Near, type Rect } from "../kit/scene";
import { gatherPaint, type SiteFinish } from "../kit/site";
import { blocks, blockZ, house } from "../greenhouse/layout";
import { paintMaterial } from "../greenhouse/paint";
import { coldRoom, crossAlley, frostFan, frostFanSouth, head, headland, southSections, valves } from "../orchard/layout";
import { polePlaces } from "../land/PowerLine";
import { groundAt } from "../land/terrain";
import { refreshShadows } from "../perf";
import { DeviceSet, plateTexture, type Kind, type Thing } from "./devices";
import { boilerKit, fertigationKit, ghMast, greenhouseKit } from "./ghKit";
import { cctv, wheatMargin } from "./layout";

// The SANAW network on the estate, wired the way the public line-up describes it. The Gateway at
// the HQ is the head of the site. A Field Station in a cabinet on each zone's power pole runs that
// zone's modules: Relay Controllers switch the pumps and the greenhouse fans, a Variable Drive
// Controller sets the booster's speed, Sensor Hubs bring on the probes. Out where no cable goes,
// a Cellular Station and a Solar Power Unit stand on their own rack. The soil-moisture posts beside
// them are plain farm instruments and carry no SANAW name: there is no soil probe in the line-up.
// All of it is small, so each place is its own close-up group that the hero view never draws.

const ALL: SiteFinish[] = ["white", "teal", "dark", "frame", "galv", "galvDark", "blue", "yellow", "concrete"];

/** The pole of `line` nearest (x, z). */
function pole(line: Pt[], [x, z]: Pt) {
  return polePlaces(line).reduce((b, q) => (Math.hypot(q.p.x - x, q.p.z - z) < Math.hypot(b.p.x - x, b.p.z - z) ? q : b)).p;
}

/** A tap's last pole. (The taps, in estate/layout's order.) */
const tap = (i: number) => {
  const line = power.taps[i];
  return pole(line, line[line.length - 1]);
};
const TAP = { hub: 2, greenhouse: [3, 4], orchard: 5 };

/** A station's rack beside a field: two posts, its box, the Solar Power Unit that keeps it running off grid, two Sensor Hubs (each takes one probe: the air's, the soil's) and the Climate Probe, and the panel on top, turned to the sun. */
function stationRack(s: DeviceSet, [x, z]: Pt, kind: Kind, zone: string) {
  const g = groundAt(x, z), hw = 0.55;
  for (const k of [-hw, hw]) {
    s.p.add("galv", vcyl(x + k, z, g - 0.1, g + 2.35, 0.035, 8));
    s.p.add("concrete", vcyl(x + k, z, g - 0.1, g + 0.06, 0.13, 10));
  }
  for (const y of [0.42, 1.42]) s.p.add("galv", tube(V(x - hw, g + y, z), V(x + hw, g + y, z), 0.02, 6));
  s.mount(kind, x - 0.26, g + 1.0, z + 0.03, 0, `${zone}.station`);
  s.mount("solar", x + 0.27, g + 1.05, z + 0.03, 0, `${zone}.solar`);
  s.mount("hub", x + 0.15, g + 0.55, z + 0.03, 0, `${zone}.climateHub`);
  s.mount("hub", x + 0.4, g + 0.55, z + 0.03, 0, `${zone}.soilHub`);
  s.p.add("blue", new THREE.BoxGeometry(1.3, 0.03, 0.85).rotateX(-0.55).translate(x, g + 2.5, z - 0.03));
  s.p.add("galvDark", new THREE.BoxGeometry(1.34, 0.02, 0.89).rotateX(-0.55).translate(x, g + 2.48, z - 0.03));
  // the Climate Probe, out on an arm in the open air, its cable back to the hub
  s.p.add("galv", tube(V(x + hw, g + 1.9, z), V(x + hw + 0.5, g + 1.9, z), 0.016, 6));
  s.climateProbe(x + hw + 0.5, g + 1.89, z, `${zone}.climate`);
  const G = (id: string) => s.glands.get(`${zone}.${id}`)!;
  s.wire(`${zone}.climate`, [V(x + hw + 0.5, g + 1.69, z), V(x + hw + 0.46, g + 1.74, z), V(G("climateHub").x + 0.06, g + 0.8, z + 0.05), G("climateHub").clone()], 0.005);
  // the solar unit and the hubs on the station's bus, a short run under them
  for (const m of ["solar", "climateHub", "soilHub"]) s.wire(`${zone}.${m}`, [G(m).clone(), V(G(m).x, g + 0.3, G(m).z), V(G("station").x, g + 0.3, G(m).z), G("station").clone()], 0.005);
}

/** A rack's Soil Moisture Probe at two depths, at (px, pz), cabled along the ground to the rack's soil hub. */
function rackSoil(s: DeviceSet, zone: string, [px, pz]: Pt) {
  const hub = s.glands.get(`${zone}.soilHub`)!;
  const pg = groundAt(px, pz);
  s.soilProbe(px, pz, pg, 0.3, `${zone}.soil`);
  s.soilProbe(px + 0.25, pz, groundAt(px + 0.25, pz), 0.6);
  const at = (x: number, z: number, h = 0.03) => V(x, groundAt(x, z) + h, z);
  s.wire(`${zone}.soil`, [at(px, pz, 0.36), at(px, pz), at(hub.x, hub.z), hub.clone()], 0.005);
  s.cable([at(px + 0.25, pz, 0.36), at(px + 0.25, pz), at(px, pz)], 0.005);
}

/** A box's cable down to the ground, along it (through `via`) to the foot of a pole, and up the pole into the station strapped to it. */
function toPole(s: DeviceSet, id: string, station: string, via: Pt[] = []) {
  const a = s.glands.get(id)!, st = s.glands.get(station)!;
  const at = (x: number, z: number) => V(x, groundAt(x, z) + 0.04, z);
  s.wire(id, [a.clone(), at(a.x, a.z), ...via.map(([x, z]) => at(x, z)), at(st.x, st.z), st.clone()], 0.006);
}

/**
 * The office's network cabinet, an open wall rack on the west gable by the meter box, its kit side by
 * side: the 4G modem, the on-site server (it runs the on-site console and the offline rule chains)
 * with the switch every station's cable comes into under it, and the SANAW Gateway. The modem's
 * antenna stands on the gable's apex; the stations' line comes down from the office's pole into the
 * top of the rack, the weather station's up from under the grass.
 */
function officeKit(s: DeviceSet) {
  const o = hq.office, g = groundAt(o.x0, o.z0) + 0.14, X = o.x0, z0 = 151.4, z1 = 152.9, d = 0.36;
  const y0 = g + 1.15, y1 = g + 1.95, yaw = -Math.PI / 2;
  // the rack: back, ends, top and bottom, and a hood over it
  s.p.add("dark", box3(X - 0.02, X, y0, y1, z0, z1));
  for (const z of [z0, z1 - 0.02]) s.p.add("dark", box3(X - d, X, y0, y1, z, z + 0.02));
  for (const y of [y0, y1 - 0.02]) s.p.add("dark", box3(X - d, X, y, y + 0.02, z0, z1));
  s.p.add("frame", box3(X - d - 0.06, X, y1, y1 + 0.03, z0 - 0.04, z1 + 0.04));
  // a white LED strip under its top, so the kit shows in the shade of the gable
  for (let k = 0; k < 7; k++) s.lamps.push({ at: [X - 0.3, y1 - 0.035, z0 + 0.15 + k * 0.2], color: "#f4f7ff", on: () => true, size: 0.014 });
  // the kit, on the back plate, facing out
  const back = X - 0.02;
  s.mount("modem", back, g + 1.62, 151.6, yaw, "modem");
  s.mount("server", back, g + 1.62, 152.0, yaw, "server");
  s.mount("switch", back, g + 1.36, 152.0, yaw, "switch");
  s.mount("gateway", back, g + 1.6, 152.6, yaw, "gateway");
  const G = (id: string) => s.glands.get(id)!;
  const c = X - 0.08;
  s.wire("gateway", [G("gateway"), V(c, G("gateway").y - 0.05, G("gateway").z), V(c, G("gateway").y - 0.05, 152.27), V(c, G("server").y, 152.27), G("server")], 0.004);
  s.wire("server", [G("server"), V(c, G("server").y, 151.78), V(c, G("modem").y, 151.78), G("modem")], 0.004);
  // the modem's antenna: its cable out of the top, up the gable and along its rake to a short mast at the apex
  const ridge = g + o.eave + o.rise, apexZ = (o.z0 + o.z1) / 2, mx = X - 0.12;
  s.p.add("galv", tube(V(mx, ridge - 0.5, apexZ), V(mx, ridge + 1.5, apexZ), 0.025, 8));
  s.p.add("galvDark", box3(mx, X, ridge - 0.45, ridge - 0.35, apexZ - 0.05, apexZ + 0.05), box3(mx, X, ridge + 0.1, ridge + 0.2, apexZ - 0.05, apexZ + 0.05));
  s.p.add("dark", vcyl(mx, apexZ, ridge + 1.5, ridge + 2.25, 0.016, 8), vcyl(mx, apexZ, ridge + 2.25, ridge + 2.3, 0.024, 8));
  const tip = V(mx, ridge + 2.28, apexZ);
  s.wire("modem", [G("modem"), V(c, G("modem").y, 151.5), V(c, y1 + 0.06, 151.5), V(X - 0.05, g + o.eave - 0.2, 151.5), V(X - 0.05, ridge - 0.3, apexZ - 0.4), V(mx, ridge - 0.3, apexZ), tip]);
  // the stations' line: down from the office's pole into the rack's top, to the switch and on to the gateway
  const p0 = tap(0), pg = groundAt(p0.x, p0.z);
  const entry = V(X - 0.2, y1 + 0.03, 152.45);
  const intoSwitch = [entry, V(X - 0.2, G("switch").y, 152.45), V(X - 0.12, G("switch").y - 0.02, 152.2), G("switch"), V(c, G("switch").y - 0.04, 152.6), G("gateway")];
  const drop = [V(p0.x, pg + 6, p0.z), V(p0.x + 1.2, pg + 5.2, p0.z + 0.3), V(X - 0.2, g + 3.4, 152.45)];
  s.cable([...drop, entry], 0.009);
  s.cable(intoSwitch.slice(0, 4), 0.005);
  s.cables.set("@office.in", [...drop, ...intoSwitch]);
  // and the weather station's cable, in from under the grass at the rack's foot
  const foot = V(X - 0.25, g - 0.05, 152.75);
  s.cables.set("@office.ground", [foot, V(X - 0.25, y0 + 0.03, 152.75), V(X - 0.12, G("switch").y - 0.02, 152.25), G("switch"), V(c, G("switch").y - 0.04, 152.6), G("gateway")]);
  s.cable([V(X - 0.25, g, 152.75), V(X - 0.25, y0 + 0.03, 152.75)], 0.01);
}

/** The SANAW parts on the weather station's mast (farm/WeatherStation.tsx builds the mast and the instruments). */
function weatherMastKit(s: DeviceSet) {
  const { x, z } = weatherMast, g = groundAt(weatherPlot.x, weatherPlot.z);
  // the lattice's faces: boxes on clamp plates just outside its legs
  const r = 0.27, west = -Math.PI / 2;
  const plate = (px: number, py: number, pz: number, w: number, h: number, alongX: boolean) =>
    s.p.add("galvDark", alongX ? box3(px - w / 2, px + w / 2, py - h / 2, py + h / 2, pz - 0.01, pz + 0.01) : box3(px - 0.01, px + 0.01, py - h / 2, py + h / 2, pz - w / 2, pz + w / 2));
  // on the west face, toward the office and the gate: the station and its Solar Power Unit
  plate(x - r + 0.02, g + 1.55, z - 0.1, 0.55, 0.8, false);
  s.mount("station", x - r, g + 1.55, z - 0.1, west, "weather.station");
  plate(x - r + 0.02, g + 0.95, z + 0.25, 0.45, 0.55, false);
  s.mount("solar", x - r, g + 0.95, z + 0.25, west, "weather.solar");
  // on the south face: the hubs, wind speed and direction above, the air's and the light's below (a hub takes one probe)
  plate(x, g + 2.5, z + r - 0.02, 0.6, 0.35, true);
  s.mount("hub", x - 0.14, g + 2.5, z + r, 0, "weather.windHub");
  s.mount("hub", x + 0.14, g + 2.5, z + r, 0, "weather.dirHub");
  s.mount("hub", x - 0.14, g + 2.1, z + r, 0, "weather.climateHub");
  s.mount("hub", x + 0.14, g + 2.1, z + r, 0, "weather.lightHub");
  // the Climate Probe out on its arm at 2 m, the Light Probe higher, both to the south, in the open air
  s.p.add("galv", tube(V(x, g + 2.0, z + r), V(x, g + 2.0, z + 1.0), 0.018, 6));
  s.climateProbe(x, g + 1.99, z + 1.0, "weather.climate");
  s.p.add("galv", tube(V(x, g + 3.3, z + r), V(x + 0.35, g + 3.3, z + 0.85), 0.016, 6));
  s.lightProbe(x + 0.35, g + 3.3, z + 0.85, "weather.light");
  s.p.add("dark", tube(V(x, g + 1.85, z + 0.97), V(x, g + 2.05, z + r + 0.1), 0.005, 3), tube(V(x + 0.33, g + 3.3, z + 0.83), V(x + 0.02, g + 2.2, z + r + 0.1), 0.005, 3));
  // the solar panel on a bracket above, tilted to the sun (south)
  s.p.add("galv", tube(V(x, g + 3.9, z + r), V(x, g + 3.9, z + 0.6), 0.025, 6));
  s.p.add("blue", new THREE.BoxGeometry(1.2, 0.03, 0.8).rotateX(0.55).translate(x, g + 4.05, z + 0.8));
  s.p.add("galvDark", new THREE.BoxGeometry(1.24, 0.02, 0.84).rotateX(0.55).translate(x, g + 4.03, z + 0.8));
  // its cable down the mast and away under the grass to the office
  s.p.add("dark", tube(V(x - r - 0.1, g + 1.2, z - 0.1), V(x - r - 0.02, g + 0.05, z - 0.1), 0.012, 4));
  // the wind sensors at the top, read by the two hubs
  s.anchors.set("weather.wind", V(x + 1.1, g + 10.2, z));
  s.anchors.set("weather.windDir", V(x - 1.1, g + 10.2, z));
  // the cables, down the mast's south-west leg: each hub and the solar unit to the station, the probes and the wind transmitters to their hubs
  const G = (id: string) => s.glands.get(id)!, leg = (y: number) => V(x - r + 0.04, y, z + r - 0.04);
  for (const id of ["weather.climateHub", "weather.lightHub", "weather.windHub", "weather.dirHub", "weather.solar"]) s.wire(id, [G(id).clone(), leg(G(id).y - 0.05), leg(G("weather.station").y - 0.45), G("weather.station").clone()], 0.005);
  s.wire("weather.climate", [V(x, g + 1.79, z + 1.0), V(x, g + 1.85, z + 0.97), V(x - 0.1, g + 1.95, z + r + 0.1), G("weather.climateHub").clone()], 0.004);
  s.wire("weather.light", [V(x + 0.35, g + 3.3, z + 0.85), V(x + 0.33, g + 3.3, z + 0.83), V(x + 0.16, g + 2.2, z + r + 0.1), G("weather.lightHub").clone()], 0.004);
  s.wire("weather.wind", [V(x + 1.1, g + 10.0, z), V(x + 0.2, g + 9.6, z + r - 0.04), V(x + 0.2, g + 2.9, z + r - 0.04), G("weather.windHub").clone()], 0.005);
  s.wire("weather.windDir", [V(x - 1.1, g + 10.0, z), V(x - 0.2, g + 9.6, z + r - 0.04), V(x - 0.2, g + 2.9, z + r - 0.04), G("weather.dirHub").clone()], 0.005);
}

/** By the first grain bin's aeration fan: a post with the fan's Relay Controller, a Sensor Hub, and the Climate Probe that watches the store's air. */
function binPost(s: DeviceSet, x: number, z: number) {
  const g = groundAt(x, z);
  s.p.add("concrete", vcyl(x, z, g - 0.1, g + 0.1, 0.16, 10));
  s.p.add("galv", vcyl(x, z, g, g + 2.3, 0.04, 8));
  s.mount("hub", x, g + 1.05, z + 0.04, 0, "grain.hub");
  s.p.add("galv", tube(V(x, g + 2.1, z), V(x + 0.55, g + 2.1, z), 0.016, 6));
  s.climateProbe(x + 0.55, g + 2.09, z, "grain.climate");
  s.wire("grain.climate", [V(x + 0.55, g + 1.89, z), V(x + 0.52, g + 1.94, z), V(x + 0.02, g + 1.16, z + 0.06), s.glands.get("grain.hub")!.clone()], 0.005);
  // each bin's aeration fan with its own Relay Controller, on a post beside it
  [153.5, 168.5, 190.5, 205.5].forEach((fx, i) => {
    const px = fx + 1.3, pz = -176.3, pg = groundAt(px, pz);
    s.p.add("concrete", vcyl(px, pz, pg - 0.1, pg + 0.1, 0.12, 10));
    s.p.add("galv", vcyl(px, pz, pg, pg + 1.6, 0.035, 8));
    s.mount("relay", px, pg + 1.2, pz + 0.04, 0, i ? `grain.fan${i + 1}` : "grain.fan");
    s.cable([V(px - 0.11, pg + 1.25, pz + 0.09), V(fx + 0.4, pg + 1.0, pz - 0.5)], 0.004);
    // the bin's own probes: a Level Probe on the roof looking down on the grain, a Climate Probe in the headspace through the roof, each on its hub low on the post
    const bx = fx - 3.5, bz = -184, n = i + 1, bg = groundAt(bx, bz), eave = bg + 0.35 + yardPlan.binEave, R0 = yardPlan.binR;
    const roofY = (r: number) => eave + (R0 * Math.tan(Math.PI / 6) - 0.4) * (1 - (r - 0.7) / (R0 + 0.18 - 0.7));
    s.tankProbe(bx, roofY(2.6) + 0.18, bz + 2.6, `grain.bin${n}Level`);
    s.p.add("galv", vcyl(bx, bz + 2.6, roofY(2.6) - 0.05, roofY(2.6) + 0.18, 0.06, 10));
    s.p.add("galv", vcyl(bx - 1.9, bz + 1.0, roofY(2.15) - 0.05, roofY(2.15) + 0.3, 0.05, 8));
    s.climateProbe(bx - 1.9, roofY(2.15) + 0.5, bz + 1.0, `grain.bin${n}Air`);
    s.mount("hub", px - 0.13, pg + 0.72, pz + 0.04, 0, `grain.bin${n}LevelHub`);
    s.mount("hub", px + 0.13, pg + 0.72, pz + 0.04, 0, `grain.bin${n}AirHub`);
    const down = (x: number) => [V(x, eave + 0.05, bz + R0 + 0.05), V(x, bg + 0.4, bz + R0 + 0.05), V(x, groundAt(x, pz) + 0.03, pz - 0.2)];
    s.wire(`grain.bin${n}Level`, [V(bx, roofY(2.6) + 0.3, bz + 2.6), V(bx + 0.4, roofY(R0) + 0.06, bz + R0), ...down(bx + 0.4), s.glands.get(`grain.bin${n}LevelHub`)!.clone()], 0.005);
    s.wire(`grain.bin${n}Air`, [V(bx - 1.9, roofY(2.15) + 0.32, bz + 1.0), V(bx - 1.2, roofY(R0) + 0.06, bz + R0), ...down(bx - 1.2), s.glands.get(`grain.bin${n}AirHub`)!.clone()], 0.005);
  });
}

/** At the orchard's well head: a frame with the well pump's Relay Controller and the two drip blocks' valves, and the Flow Probe on the drip main. */
/** Where the garden's drip main runs along the cross alley, and the south orchard's sub-main along its first alley (orchard/Water.tsx). */
const MAIN_Z = crossAlley.z1 - 0.7, SOUTH_Z = southSections[1].z0 - 0.7;
/** The garden's soil stations that are SANAW's: beside the main block's and the Golab block's plain ones (orchard/Instruments.tsx). */
/** A soil station in every block (in an alley, beside a row), each a three-depth Soil Moisture Probe on its own hub: main, Golab, the netted block, the front block, and the south orchard's three; `south` ones are on the south sub-main. */
const SOIL_POSTS: [number, number, string, boolean][] = [
  [-138.55, -146.4, "1", false],
  [-166.55, -82.4, "2", false],
  [-229.25, -140.4, "3", false],
  [-124.25, -82.4, "4", false],
  [-229.25, 24.6, "5", true],
  [-124.25, 24.6, "6", true],
  [-229.25, 94.6, "7", true],
];
/** The canopy's air, at 1.5 m in the trees: under the net, in the open main block, and in the south orchard's low corner where cold air pools. */
const CANOPY_POSTS: [number, number, string, boolean][] = [
  [-232.75, -152.4, "canopyNet", false],
  [-141.75, -152.4, "canopy", false],
  [-250.25, 112.6, "canopyLow", true],
];
/** The drip valve boxes, by id: the north block's four on the main, the south orchard's four on its sub-main. */
export const valveIds = valves.map((v, i) => `orchard.v${i < 4 ? "N" : "S"}${v.zone}`);

/**
 * The garden's SANAW kit, on the orchard station's wired bus. At the well head, on a frame at the
 * front of the yard: the Field Station and the Sensor Hubs of the drip main's Flow and Pressure
 * Probes (on the filters' outlet header), one each; a Relay Controller on the well pump's starter, a Variable
 * Drive Controller by the booster, the buffer tank's level on its own hub. Out in the orchard: a
 * Relay Controller beside each of the eight valve boxes, and two Soil Moisture Probes with their
 * hubs, all wired back along the mains. The station's cable runs to the tap's pole and up it.
 */
function orchardKit(s: DeviceSet, pole: THREE.Vector3) {
  const g = groundAt((head.x0 + head.x1) / 2, (head.z0 + head.z1) / 2) + 0.07;
  const fz = -37.0, fx = -107.6, yard = -37.4;
  const at = (x: number, z: number, h = 0.06) => V(x, groundAt(x, z) + h, z);
  // the frame at the front of the yard, facing the cross road
  for (const k of [-0.75, 0.75]) s.p.add("galv", vcyl(fx + k, fz, g, g + 2, 0.03, 8));
  s.p.add("galv", box3(fx - 0.75, fx + 0.75, g + 1.0, g + 1.9, fz - 0.02, fz));
  s.p.add("galv", new THREE.BoxGeometry(1.7, 0.03, 0.45).rotateX(0.16).translate(fx, g + 2.02, fz + 0.12));
  s.mount("station", fx - 0.36, g + 1.45, fz, 0, "orchard.station");
  s.mount("hub", fx + 0.2, g + 1.55, fz, 0, "orchard.flowHub");
  s.mount("hub", fx + 0.47, g + 1.55, fz, 0, "orchard.pressureHub");
  const sg = s.glands.get("orchard.station")!;
  /** From a point in the yard, along the front of the yard to under the station, and up into it. */
  const home = (x: number) => [V(x, g + 0.02, yard), V(sg.x, g + 0.02, yard), sg.clone()];
  const wireHome = (id: string, pts: THREE.Vector3[]) => {
    const all = [...pts, ...home(pts[pts.length - 1].x)];
    s.wire(id, all, 0.006);
  };
  const lh = s.glands.get("orchard.flowHub")!, lp = s.glands.get("orchard.pressureHub")!;
  for (const [id, h] of [["orchard.flowHub", lh], ["orchard.pressureHub", lp]] as const) s.wire(id, [h.clone(), V(h.x, g + 0.02, fz + 0.05), V(h.x, g + 0.02, yard), V(sg.x, g + 0.02, yard), sg.clone()], 0.006);

  // the drip main's probes, on the top header out of the filters
  const hy = g - 0.07 + 1.7, hz = -39.8;
  s.flowProbe(-107.4, hy, hz, 0.06, "orchard.flow");
  s.pressureProbe(-106.0, hy + 0.06, hz, "orchard.pressure");
  s.wire("orchard.flow", [V(-107.4, hy + 0.17, hz), V(-107.4, hy + 0.17, hz + 0.3), V(-107.4, g + 0.02, hz + 0.3), V(-107.4, g + 0.02, yard), V(lh.x, g + 0.02, yard), lh.clone()], 0.004);
  s.wire("orchard.pressure", [V(-106.0, hy + 0.3, hz), V(-106.0, hy + 0.3, hz + 0.3), V(-106.0, g + 0.02, hz + 0.3), V(-106.0, g + 0.02, yard), V(lp.x, g + 0.02, yard), lp.clone()], 0.004);

  // the well pump's relay, on its starter panel's door
  const wx = head.well.x + 2.05, wz = head.well.z + 0.5;
  s.mount("relay", wx, g - 0.07 + 1.1, wz, 0, "orchard.pump");
  const pg = s.glands.get("orchard.pump")!;
  wireHome("orchard.pump", [pg.clone(), V(pg.x, g + 0.02, pg.z + 0.1), V(pg.x, g + 0.02, yard)]);
  // the booster's drive, on a post at its plinth
  const bx = -101.5, bz = -38.9;
  s.p.add("galv", vcyl(bx, bz - 0.05, g - 0.07, g + 1.5, 0.03, 8));
  s.mount("drive", bx, g + 1.15, bz, 0, "orchard.booster");
  const bg = s.glands.get("orchard.booster")!;
  wireHome("orchard.booster", [bg.clone(), V(bx, g + 0.02, bz + 0.05), V(bx, g + 0.02, yard)]);

  // the buffer tank's level, from a bracket on its roof, its hub low on the tank's side, clear of the ladder
  const T = head.tank, tg = groundAt(T.x, T.z), top = tg + T.h;
  s.p.add("galv", tube(V(T.x + T.r - 0.3, top + 0.02, T.z), V(T.x + T.r - 0.3, top + 0.32, T.z), 0.02, 6));
  s.tankProbe(T.x + T.r - 0.3, top + 0.32, T.z, "orchard.tank");
  const hx = T.x + 1.4, hz2 = T.z + Math.sqrt(T.r * T.r - 1.4 * 1.4) + 0.03;
  s.mount("hub", hx, tg + 1.2, hz2, 0.47, "orchard.tankHub");
  const th = s.glands.get("orchard.tankHub")!;
  s.wire("orchard.tank", [V(T.x + T.r - 0.3, top + 0.2, T.z), V(T.x + T.r + 0.04, top - 0.1, T.z), V(T.x + T.r + 0.04, tg + 1.5, T.z), V(th.x, th.y + 0.3, th.z), th.clone()], 0.004);
  wireHome("orchard.tankHub", [th.clone(), V(th.x, g + 0.02, th.z + 0.2), V(th.x, g + 0.02, yard)]);

  // out in the orchard: the trunks along the mains, back to the yard (north: up the riser and across; south: up the east margin)
  const north = [at(-116.3, MAIN_Z + 0.25), at(-116.3, headland.front), V(-116.3, g + 0.02, yard)];
  const south = [at(-99.3, SOUTH_Z + 0.25), at(-99.3, -13), V(-99.3, g + 0.02, yard)];
  s.cable([at(-223, MAIN_Z + 0.25), ...north], 0.008);
  s.cable([at(-223, SOUTH_Z + 0.25), ...south], 0.008);
  valves.forEach((v, i) => {
    const id = valveIds[i], rx = v.x + 0.85;
    const vg = groundAt(rx, v.z);
    s.p.add("galv", vcyl(rx, v.z - 0.05, vg, vg + 1.25, 0.03, 8));
    s.mount("relay", rx, vg + 0.95, v.z, 0, id);
    const rg = s.glands.get(id)!;
    const mainZ = (i < 4 ? MAIN_Z : SOUTH_Z) + 0.25;
    // and its output to the valve's solenoid
    s.cable([V(rx - 0.11, vg + 0.95, v.z + 0.05), V(v.x + 0.1, vg + 0.85, v.z + 0.05)], 0.004);
    s.cable([rg.clone(), at(rx, v.z, 0.04), at(rx, mainZ)], 0.005);
    wireHome(id, [rg.clone(), at(rx, v.z, 0.04), at(rx, mainZ), ...(i < 4 ? north : south)]);
  });
  // the soil stations: a Soil Moisture Probe at three depths (30, 60, 90 cm) and its hub on a post, cabled to the main
  for (const [x, z, n, inSouth] of SOIL_POSTS) {
    const trunkZ = (inSouth ? SOUTH_Z : MAIN_Z) + 0.25, trunk = inSouth ? south : north;
    const sgr = groundAt(x, z);
    s.p.add("galv", vcyl(x, z - 0.05, sgr, sgr + 1.3, 0.03, 8));
    s.mount("hub", x, sgr + 1.0, z, 0, `orchard.soilHub${n}`);
    s.soilProbe(x - 0.5, z + 0.3, groundAt(x - 0.5, z + 0.3), 0.3, `orchard.soil${n}`);
    s.soilProbe(x - 0.5, z + 0.55, groundAt(x - 0.5, z + 0.55), 0.6);
    s.soilProbe(x - 0.5, z + 0.8, groundAt(x - 0.5, z + 0.8), 0.9);
    s.cable([at(x - 0.5, z + 0.8, 0.36), at(x - 0.5, z + 0.8, 0.03), at(x - 0.5, z + 0.55, 0.03)], 0.004);
    const hg = s.glands.get(`orchard.soilHub${n}`)!;
    s.wire(`orchard.soil${n}`, [at(x - 0.5, z + 0.3, 0.36), at(x - 0.5, z + 0.3, 0.03), at(x, z + 0.3, 0.03), at(x, z, 0.03), V(x, hg.y - 0.1, z + 0.05), hg.clone()], 0.004);
    s.cable([at(x - 0.5, z + 0.55, 0.36), at(x - 0.5, z + 0.55, 0.03), at(x, z + 0.3, 0.03)], 0.004);
    s.cable([hg.clone(), at(x, z, 0.04), at(x, trunkZ)], 0.005);
    wireHome(`orchard.soilHub${n}`, [hg.clone(), at(x, z, 0.04), at(x, trunkZ), ...trunk]);
  }
  // the canopy's air: a post in the row with the Climate Probe on an arm at 1.5 m, its hub below
  for (const [x, z, id, inSouth] of CANOPY_POSTS) {
    const g0 = groundAt(x, z), trunkZ = (inSouth ? SOUTH_Z : MAIN_Z) + 0.25, trunk = inSouth ? south : north;
    s.p.add("galv", vcyl(x, z, g0, g0 + 1.75, 0.03, 8));
    s.p.add("galv", tube(V(x, g0 + 1.7, z), V(x + 0.45, g0 + 1.7, z), 0.014, 6));
    s.climateProbe(x + 0.45, g0 + 1.69, z, `orchard.${id}`);
    s.mount("hub", x, g0 + 1.0, z + 0.03, 0, `orchard.${id}Hub`);
    const hg = s.glands.get(`orchard.${id}Hub`)!;
    s.wire(`orchard.${id}`, [V(x + 0.45, g0 + 1.49, z), V(x + 0.42, g0 + 1.55, z), V(x + 0.03, g0 + 1.4, z + 0.05), hg.clone()], 0.004);
    s.cable([hg.clone(), at(x, z, 0.04), at(x, trunkZ)], 0.005);
    wireHome(`orchard.${id}Hub`, [hg.clone(), at(x, z, 0.04), at(x, trunkZ), ...trunk]);
  }
  // each frost fan's Relay Controller, on a post by its panel, armed for spring nights
  for (const [F, id, inSouth] of [[frostFan, "orchard.frost", false], [frostFanSouth, "orchard.frost2", true]] as const) {
    const px = F.x + 1.5, pz = F.z + 1.5, pg = groundAt(px, pz), trunkZ = (inSouth ? SOUTH_Z : MAIN_Z) + 0.25, trunk = inSouth ? south : north;
    s.p.add("galv", vcyl(px, pz - 0.05, pg, pg + 1.5, 0.03, 8));
    s.mount("relay", px, pg + 1.15, pz, 0, id);
    const rg = s.glands.get(id)!;
    s.cable([V(px - 0.11, pg + 1.15, pz + 0.05), V(F.x - 0.6, pg + 1.2, F.z + 1.3)], 0.004);
    s.cable([rg.clone(), at(px, pz, 0.04), at(px, trunkZ)], 0.005);
    wireHome(id, [rg.clone(), at(px, pz, 0.04), at(px, trunkZ), ...trunk]);
  }
  // the cold room: on its east wall by the door, the compressor's Relay Controller and a hub with no probe on the door's contact; inside, a Climate Probe by the door on its own hub
  {
    const cx = coldRoom.x1 + 0.02, cg = groundAt(cx, coldRoom.doorZ), ry = cg + 1.6, east = Math.PI / 2;
    const zc = coldRoom.doorZ - coldRoom.doorW / 2 - 1.1;
    s.p.add("galv", box3(cx, cx + 0.02, cg + 0.9, cg + 2.0, zc - 0.55, zc + 0.6));
    s.mount("relay", cx + 0.02, ry, zc - 0.28, east, "orchard.coldComp");
    s.mount("hub", cx + 0.02, ry, zc, east, "orchard.coldDoor");
    s.mount("hub", cx + 0.02, ry, zc + 0.28, east, "orchard.coldHub");
    // the probe inside, hung by the door, its lead through the wall
    const ix = coldRoom.x1 - 0.8, iz = coldRoom.doorZ - coldRoom.doorW / 2 - 0.6;
    s.p.add("galv", tube(V(ix, cg + 2.2, iz), V(ix, cg + coldRoom.eave - 0.3, iz), 0.006, 4));
    s.climateProbe(ix, cg + 2.2, iz, "orchard.cold");
    const G2 = (id: string) => s.glands.get(id)!;
    s.wire("orchard.cold", [V(ix, cg + 2.0, iz), V(ix, cg + 2.6, iz), V(cx + 0.05, cg + 2.6, zc + 0.28), G2("orchard.coldHub").clone()], 0.004);
    s.cable([V(coldRoom.x1 + 0.12, cg + coldRoom.doorH + 0.05, coldRoom.doorZ - coldRoom.doorW / 2 + 0.05), V(cx + 0.05, cg + 2.2, zc), G2("orchard.coldDoor").clone()], 0.004);
    s.cable([V(cx + 0.05, ry + 0.18, zc - 0.28), V(cx + 0.05, cg + coldRoom.eave - 0.2, zc - 0.28)], 0.006);
    for (const id of ["orchard.coldComp", "orchard.coldDoor", "orchard.coldHub"]) {
      const gl = G2(id);
      wireHome(id, [gl.clone(), V(gl.x + 0.06, cg + 0.04, gl.z), V(gl.x + 0.06, g + 0.02, yard)]);
    }
  }
  // the filters' pressure drop: a head on the inlet header below and one on the outlet header above, their hub on the frame
  {
    const dx = -105.5;
    s.pressureProbe(dx, g - 0.07 + 0.36, hz, "orchard.filterDp");
    s.pressureProbe(dx, hy + 0.06, hz);
    s.mount("hub", fx + 0.47, g + 1.2, fz, 0, "orchard.filterDpHub");
    const dh = s.glands.get("orchard.filterDpHub")!;
    s.wire("orchard.filterDp", [V(dx, g - 0.07 + 0.6, hz), V(dx, g + 0.02, hz + 0.35), V(dx, g + 0.02, yard), V(dh.x, g + 0.02, yard), dh.clone()], 0.004);
    s.cable([V(dx, hy + 0.3, hz), V(dx, hy + 0.3, hz + 0.35), V(dx, g + 0.02, hz + 0.35)], 0.004);
    s.wire("orchard.filterDpHub", [dh.clone(), V(dh.x, g + 0.02, fz + 0.05), V(dh.x, g + 0.02, yard), V(sg.x, g + 0.02, yard), sg.clone()], 0.006);
  }

  // the station's own cable: along the front of the yard, out to the tap's pole, up it
  const lx = pole.x - 0.12;
  const lead = [sg.clone(), V(sg.x, g + 0.02, yard), V(-98.9, g + 0.02, yard), at(lx, pole.z, -0.05), at(lx, pole.z, 0.3), at(lx, pole.z, 6)];
  s.cable(lead.slice(0, 3), 0.006);
  s.p.add("dark", tube(lead[4], at(lx, pole.z, 6.2), 0.02, 6));
  s.cables.set("orchard.station", lead);
}

function cctvPole(s: DeviceSet, x: number, z: number, looks: number[]) {
  const g = groundAt(x, z), top = g + 6;
  s.p.add("concrete", vcyl(x, z, g - 0.1, g + 0.12, 0.2, 10));
  s.p.add("galv", vcyl(x, z, g, top, 0.055, 8, 0.075));
  s.p.add("white", box3(x - 0.13, x + 0.13, g + 1.5, g + 1.9, z - 0.11, z + 0.1)); // its junction box
  for (const a of looks) {
    const dx = Math.cos(a), dz = Math.sin(a), ax = x + dx * 0.34, az = z + dz * 0.34, y = top - 0.25;
    const yaw = Math.atan2(dz, dx);
    s.p.add("galvDark", tube(V(x, y + 0.14, z), V(ax, y + 0.14, az), 0.02, 5));
    s.p.add("white", new THREE.BoxGeometry(0.34, 0.12, 0.13).rotateZ(-0.22).rotateY(-yaw).translate(ax + dx * 0.1, y, az + dz * 0.1));
    s.p.add("dark", new THREE.BoxGeometry(0.02, 0.09, 0.1).rotateZ(-0.22).rotateY(-yaw).translate(ax + dx * 0.28, y - 0.04, az + dz * 0.28));
  }
}

type Place = { name: string; rect: Rect; r: number; set: DeviceSet };

function places(): Place[] {
  const out: Place[] = [];
  const place = (name: string, rect: Rect, r: number, fill: (s: DeviceSet) => void) => {
    const set = new DeviceSet();
    fill(set);
    out.push({ name, rect, r, set });
  };
  const around = (x: number, z: number, h: number): Rect => ({ x0: x - h, x1: x + h, z0: z - h, z1: z + h });

  // the HQ: the network cabinet on the office's gable, by its meter box
  place("office", hq.office, 110, (s) => officeKit(s));

  // the weather station beside the office: its Field Station on the mast, wired to the gateway next
  // door; Sensor Hubs reading the anemometer and the vane on their 4–20 mA inputs, and one bringing
  // the Climate and Light Probes onto the bus; the solar panel over them all
  place("weather", around(weatherPlot.x, weatherPlot.z, weatherPlot.size / 2 + 4), 110, (s) => weatherMastKit(s));

  // the water hub: its station on the pole, the pumps' controllers on their panels, the flow and the level
  const padY = groundAt((pumpPad.x0 + pumpPad.x1) / 2, (pumpPad.z0 + pumpPad.z1) / 2) + 0.15, skid = padY + 0.15;
  place("hub", { x0: pumpPad.x0 - 6, x1: pumpPad.x1, z0: pumpPad.z0 - 8, z1: pumpPad.z1 }, 90, (s) => {
    const tp = tap(TAP.hub);
    s.onPole("station", tp, 0, "water.station");
    s.mount("relay", WELL_PANEL.x + 0.36, skid + 1.0, WELL_PANEL.z + 0.575, 0, "water.pump");
    const { x: bx, z: bz } = booster;
    const vx = bx + 3.6, vz = bz - 3 + 0.515;
    s.mount("drive", vx + 0.42, skid + 1.5, vz, 0, "water.booster");
    s.mount("hub", vx + 0.42, skid + 1.0, vz, 0, "water.flowHub");
    s.mount("hub", vx + 0.68, skid + 1.0, vz, 0, "water.pressureHub");
    // the booster's discharge: its Flow Probe and its Pressure Probe on the same pipe
    s.flowProbe(bx + 3.6, skid + 1.7, bz + 1.2, 0.15, "water.flow");
    s.pressureProbe(bx + 2.6, skid + 1.85, bz + 1.2, "water.pressure");
    const fh = s.glands.get("water.flowHub")!;
    s.wire("water.flow", [V(bx + 3.6, skid + 1.96, bz + 1.2), V(bx + 3.6, skid + 1.96, vz + 0.2), V(fh.x, fh.y - 0.1, vz + 0.2), fh.clone()], 0.004);
    const ph = s.glands.get("water.pressureHub")!;
    s.wire("water.pressure", [V(bx + 2.6, skid + 2.05, bz + 1.2), V(bx + 2.6, skid + 2.05, vz + 0.25), V(ph.x, ph.y - 0.1, vz + 0.25), ph.clone()], 0.004);
    // the valve on the main to the pivot, where it leaves the pad: a valve in its box, its relay on a post
    const mx = bx + 5, mz = pumpPad.z0 - 1.5, mg = groundAt(mx, mz);
    s.p.add("concrete", box3(mx - 0.6, mx + 0.6, mg, mg + 0.08, mz - 0.45, mz + 0.45));
    s.p.add("green", box3(mx - 0.4, mx + 0.4, mg + 0.08, mg + 0.7, mz - 0.28, mz + 0.28));
    s.p.add("red", vcyl(mx, mz, mg + 0.7, mg + 0.96, 0.05, 8));
    s.p.add("galv", vcyl(mx + 0.9, mz - 0.05, mg, mg + 1.3, 0.03, 8));
    s.mount("relay", mx + 0.9, mg + 1.0, mz, 0, "water.valve");
    s.cable([V(mx + 0.79, mg + 1.0, mz + 0.05), V(mx + 0.1, mg + 0.6, mz + 0.05)], 0.004);
    // the reservoir's level, from a post on the south crest, on an arm out over the water
    const R = reservoir, crest = padY + R.crest, x = R.x0 + 11, z = R.z1 + 0.7;
    s.p.add("galv", vcyl(x, z, crest - 0.2, crest + 1.4, 0.035, 8));
    s.p.add("galv", tube(V(x, crest + 1.2, z), V(x, crest + 1.2, R.z1 - 1.3), 0.02, 6));
    s.tankProbe(x, crest + 1.18, R.z1 - 1.3, "water.tank");
    s.mount("hub", x, crest + 0.65, z + 0.03, 0, "water.tankHub");
    const th = s.glands.get("water.tankHub")!;
    s.wire("water.tank", [V(x, crest + 1.2, R.z1 - 1.25), V(x, crest + 0.8, z), th.clone()], 0.004);
    // everything on the pad, down to the ground and along it to the station's pole
    toPole(s, "water.pump", "water.station", [[WELL_PANEL.x + 0.36, tp.z + 1.2]]);
    toPole(s, "water.booster", "water.station", [[vx + 0.42, tp.z + 1.2]]);
    toPole(s, "water.flowHub", "water.station", [[vx + 0.2, vz + 0.6], [vx + 0.2, tp.z + 1.2]]);
    toPole(s, "water.pressureHub", "water.station", [[vx + 0.9, vz + 0.6], [vx + 0.9, tp.z + 1.2]]);
    toPole(s, "water.valve", "water.station", [[mx + 0.9, tp.z + 1.2]]);
    toPole(s, "water.tankHub", "water.station", [[x, R.z1 + 4], [tp.x + 1.2, R.z1 + 4]]);
    // and the second reservoir's level, across the pivot, its cable buried beside the main
    const R2 = reservoir2, c2 = groundAt((R2.x0 + R2.x1) / 2, R2.z1 + 3) + 0.15 + R.crest, x2 = R2.x1 - 11, z2 = R2.z1 + 0.7;
    s.p.add("galv", vcyl(x2, z2, c2 - 0.2, c2 + 1.4, 0.035, 8));
    s.p.add("galv", tube(V(x2, c2 + 1.2, z2), V(x2, c2 + 1.2, R2.z1 - 1.3), 0.02, 6));
    s.tankProbe(x2, c2 + 1.18, R2.z1 - 1.3, "water.tank2");
    s.mount("hub", x2, c2 + 0.65, z2 + 0.03, 0, "water.tank2Hub");
    const t2 = s.glands.get("water.tank2Hub")!;
    s.wire("water.tank2", [V(x2, c2 + 1.2, R2.z1 - 1.25), V(x2, c2 + 0.8, z2), t2.clone()], 0.004);
    toPole(s, "water.tank2Hub", "water.station", [[x2, z2 + 3], [pivot.x - 6, pivot.z + 1.5], [pivot.x + 6, pivot.z + 1.5], [mx + 1.5, pumpPad.z0 - 3], [mx + 1.5, tp.z + 1.2]]);
  });

  // the grain yard and the orchard: a station on the pole that feeds them
  const yx = pole(power.main, power.yardTx);
  place("grain-yard", { x0: grainYard.x0, x1: grainYard.x1, z0: grainYard.z0, z1: grainYard.z1 }, 90, (s) => {
    s.onPole("station", yx, 0, "grain.station");
    binPost(s, 146.4, -176.2);
    // along the front of the bins, then across the yard to the station's pole
    for (const id of ["grain.hub", "grain.fan", "grain.fan2", "grain.fan3", "grain.fan4", ...[1, 2, 3, 4].flatMap((n) => [`grain.bin${n}LevelHub`, `grain.bin${n}AirHub`])]) {
      const a = s.glands.get(id)!;
      toPole(s, id, "grain.station", [[a.x, -172.5], [yx.x, -172.5]]);
    }
  });
  // the garden: its well head, and out in the orchard its valve boxes and soil stations, all on one bus
  place("orchard", { x0: -232, x1: -94, z0: -152, z1: 70 }, 80, (s) => orchardKit(s, tap(TAP.orchard)));

  // each greenhouse: its station, the fan wall's relays, probes in both compartments
  blocks.forEach((b, i) => {
    const zs = [blockZ(b, house.z0 - 30), blockZ(b, -30)];
    const zone = `gh${b.name}`;
    place(`greenhouse-${b.name}`, { x0: house.x0, x1: house.x1, z0: Math.min(...zs), z1: Math.max(...zs) }, 70, (s) => {
      // Greenhouse A grows the crop, Greenhouse B is the nursery; the yard's outdoor mast is Greenhouse A's
      greenhouseKit(s, b, zone, tap(TAP.greenhouse[i]), b.flip);
      if (!b.flip) ghMast(s, b, zone);
    });
    // its boiler house, behind it: the heating's and the CO2's station
    const bz = [blockZ(b, -172), blockZ(b, -150)];
    place(`boiler-${b.name}`, { x0: 52, x1: 84, z0: Math.min(...bz), z1: Math.max(...bz) }, 70, (s) => boilerKit(s, b, zone, tap(TAP.greenhouse[i])));
    // its fertigation room and water yard, front-east
    const fz = [blockZ(b, -62), blockZ(b, -34)];
    place(`fertigation-${b.name}`, { x0: 24, x1: 66, z0: Math.min(...fz), z1: Math.max(...fz) }, 70, (s) => fertigationKit(s, b, zone, tap(TAP.greenhouse[i])));
  });

  // Field B: the Cellular Station's rack at the pivot's centre, beside its panel, the pivot's relay wired into the panel
  place("pivot-centre", around(pivot.x, pivot.z, 12), 140, (s) => {
    const rx = pivot.x + 3.4, rz = pivot.z + 1.0, rg = groundAt(rx, rz);
    stationRack(s, [rx, rz], "cellular", "maize");
    s.mount("relay", rx - 0.26, rg + 0.55, rz + 0.03, 0, "maize.pivot");
    const pg = s.glands.get("maize.pivot")!, sg = s.glands.get("maize.station")!;
    s.wire("maize.pivot", [pg.clone(), V(pg.x, rg + 0.3, pg.z), V(sg.x, rg + 0.3, pg.z), sg.clone()], 0.005);
    s.cable([V(rx - 0.37, rg + 0.6, rz + 0.08), V(pivot.x + 2.62, rg + 1.2, rz)], 0.006);
    rackSoil(s, "maize", [pivot.x + 3.2, pivot.z + 3.1]);
    // the pivot's inlet pressure, a Pressure Probe on the riser, its hub on the rack
    const cg = groundAt(pivot.x, pivot.z);
    s.pressureProbe(pivot.x + 0.13, cg + 1.0, pivot.z, "maize.pressure");
    s.mount("hub", rx + 0.15, rg + 0.22, rz + 0.03, 0, "maize.pressureHub");
    const ph = s.glands.get("maize.pressureHub")!;
    s.wire("maize.pressure", [V(pivot.x + 0.13, cg + 1.2, pivot.z), V(pivot.x + 0.4, cg + 0.05, pivot.z + 0.3), V(ph.x, rg + 0.05, ph.z + 0.1), ph.clone()], 0.004);
    s.wire("maize.pressureHub", [ph.clone(), V(ph.x, rg + 0.05, ph.z), V(sg.x, rg + 0.3, ph.z), sg.clone()], 0.005);
    // a second soil post out in the circle, between the wheel tracks: its hub on its post, buried back to the rack
    const qx = pivot.x - 24, qz = pivot.z + 18, qg = groundAt(qx, qz);
    s.p.add("galv", vcyl(qx, qz - 0.05, qg, qg + 1.3, 0.03, 8));
    s.mount("hub", qx, qg + 1.0, qz, 0, "maize.soil2Hub");
    s.soilProbe(qx - 0.5, qz + 0.3, groundAt(qx - 0.5, qz + 0.3), 0.3, "maize.soil2");
    s.soilProbe(qx - 0.5, qz + 0.55, groundAt(qx - 0.5, qz + 0.55), 0.6);
    const q2 = s.glands.get("maize.soil2Hub")!;
    const atq = (x: number, z: number, h = 0.03) => V(x, groundAt(x, z) + h, z);
    s.wire("maize.soil2", [atq(qx - 0.5, qz + 0.3, 0.36), atq(qx - 0.5, qz + 0.3), atq(qx, qz + 0.3), V(qx, q2.y - 0.1, qz + 0.05), q2.clone()], 0.004);
    s.cable([atq(qx - 0.5, qz + 0.55, 0.36), atq(qx - 0.5, qz + 0.55), atq(qx - 0.5, qz + 0.3)], 0.004);
    s.wire("maize.soil2Hub", [q2.clone(), atq(qx, qz, 0.04), atq(rx, rz + 0.6, 0.04), V(sg.x, rg + 0.3, rz + 0.1), sg.clone()], 0.005);
    // its antenna: the Cellular Station's own, straight up to the cloud
    const tip = V(sg.x + 0.19, sg.y + 0.73 + 0.3, sg.z + 0.1);
    s.cables.set("maize.station", [s.anchors.get("maize.station")!.clone(), tip]);
  });
  place("wheat-margin", around(...wheatMargin.station, 20), 120, (s) => {
    stationRack(s, wheatMargin.station, "station", "wheat");
    rackSoil(s, "wheat", wheatMargin.soilProbes);
  });

  // the gates' cameras
  cctv.forEach((c, i) => place(`cctv-${i}`, around(c.x, c.z, 8), 130, (s) => cctvPole(s, c.x, c.z, c.looks)));
  return out;
}

function Body({ set }: { set: DeviceSet }) {
  const { paint, plates } = useMemo(() => {
    const parts = set.p.build();
    return { paint: gatherPaint(parts, ALL), plates: set.platesGeometry() };
  }, [set]);
  // the plates' print a little self-lit, as a backlit label is, so the name reads in the shade
  const plateMat = useMemo(() => new THREE.MeshStandardMaterial({ map: plateTexture(), emissive: "#ffffff", emissiveMap: plateTexture(), emissiveIntensity: 0.22, roughness: 0.5 }), []);
  useEffect(() => refreshShadows(), []);
  return (
    <>
      <mesh geometry={paint} material={paintMaterial} castShadow />
      {plates && <mesh geometry={plates} material={plateMat} />}
      {set.lamps.length > 0 && <Lamps list={set.lamps} />}
    </>
  );
}

let cached: Place[] | null = null;
const placesOnce = () => (cached ??= places());

/** Every named device on the estate and the point its tag hangs from (the platform story's ids). */
export function deviceAnchors() {
  const all = new Map<string, THREE.Vector3>();
  for (const q of placesOnce()) for (const [id, at] of q.set.anchors) all.set(id, at);
  return all;
}

/** The real cables: each link's run, child to parent, where the kit wires one (the story's packets follow them). */
export function deviceCables() {
  const all = new Map<string, THREE.Vector3[]>();
  for (const q of placesOnce()) for (const [id, pts] of q.set.cables) all.set(id, pts);
  return all;
}

/** What every named thing is: its box's kind, or its probe's. */
export function deviceKinds() {
  const all = new Map<string, Thing>();
  for (const q of placesOnce()) for (const [id, k] of q.set.kinds) all.set(id, k);
  return all;
}

/** Every named box's status lamp. */
export function deviceLeds() {
  const all = new Map<string, THREE.Vector3>();
  for (const q of placesOnce()) for (const [id, at] of q.set.leds) all.set(id, at);
  return all;
}

export function Network() {
  const list = useMemo(placesOnce, []);
  return (
    <group name="smart-network">
      {list.map((q) => (
        <Near key={q.name} rect={q.rect} r={q.r}>
          <Body set={q.set} />
        </Near>
      ))}
    </group>
  );
}

