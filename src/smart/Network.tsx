import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { hq, power } from "../estate/layout";
import { PANEL as WELL_PANEL } from "../farm/PumpStation";
import { booster, pumpPad, reservoir, weatherMast, weatherPlot, yard as grainYard } from "../farm/layout";
import { vcyl } from "../kit/build";
import { box3, tube, V, type Pt } from "../kit/geo";
import { soilStation } from "../kit/furniture";
import { Lamps, Near, type Rect } from "../kit/scene";
import { gatherPaint, type SiteFinish } from "../kit/site";
import { blocks, blockZ, house, spanX } from "../greenhouse/layout";
import { paintMaterial } from "../greenhouse/paint";
import { head, lot } from "../orchard/layout";
import { polePlaces } from "../land/PowerLine";
import { groundAt } from "../land/terrain";
import { refreshShadows } from "../perf";
import { DeviceSet, plateTexture, type Kind } from "./devices";
import { cctv, maizeEdge, wheatMargin } from "./layout";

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

/** A station's rack beside a field: two posts, its box, the Solar Power Unit that keeps it running off grid, a Sensor Hub and a Climate Probe, and the panel on top, turned to the sun. */
function stationRack(s: DeviceSet, [x, z]: Pt, kind: Kind, zone: string) {
  const g = groundAt(x, z), hw = 0.55;
  for (const k of [-hw, hw]) {
    s.p.add("galv", vcyl(x + k, z, g - 0.1, g + 2.35, 0.035, 8));
    s.p.add("concrete", vcyl(x + k, z, g - 0.1, g + 0.06, 0.13, 10));
  }
  for (const y of [0.42, 1.42]) s.p.add("galv", tube(V(x - hw, g + y, z), V(x + hw, g + y, z), 0.02, 6));
  s.mount(kind, x - 0.26, g + 1.0, z + 0.03, 0, `${zone}.station`);
  s.mount("solar", x + 0.27, g + 1.05, z + 0.03, 0, `${zone}.solar`);
  s.mount("hub", x + 0.27, g + 0.55, z + 0.03, 0, `${zone}.hub`);
  s.p.add("blue", new THREE.BoxGeometry(1.3, 0.03, 0.85).rotateX(-0.55).translate(x, g + 2.5, z - 0.03));
  s.p.add("galvDark", new THREE.BoxGeometry(1.34, 0.02, 0.89).rotateX(-0.55).translate(x, g + 2.48, z - 0.03));
  // the Climate Probe, out on an arm in the open air, its cable back to the hub
  s.p.add("galv", tube(V(x + hw, g + 1.9, z), V(x + hw + 0.5, g + 1.9, z), 0.016, 6));
  s.climateProbe(x + hw + 0.5, g + 1.89, z, `${zone}.climate`);
  s.p.add("dark", tube(V(x + hw + 0.46, g + 1.74, z), V(x + 0.27, g + 0.68, z + 0.05), 0.005, 3));
}

/** Inside a greenhouse, cables run along the fan wall's inner face this high, over the knee wall and under the fans. */
const GH_BUS = house.y + 1.17;
/** A gutter post of the fan wall, between two fans: span s's left edge. */
const ghPost = (s: number) => spanX(s);

/**
 * One greenhouse's SANAW kit, all of it on the station's wired bus. On the inside of the fan wall,
 * where the crew passes along the cross aisle: the west compartment's panel (the Field Station and
 * its three fan stages' Relay Controllers) and the east one's (its three stages). In each compartment
 * a Climate and a Light Probe hang from a truss with their Sensor Hub; its cable runs up the hanger,
 * along the truss and the gutter to the fan wall, down a gutter post and along the wall to the panel.
 * The station's own cable leaves under the wall and runs buried to the yard's transformer pole, up
 * which it goes to the line back to the office.
 */
function greenhouseKit(s: DeviceSet, b: (typeof blocks)[number], zone: string, pole: THREE.Vector3) {
  const wall = blockZ(b, house.z1), inw = b.flip ? 1 : -1, yaw = b.flip ? 0 : Math.PI;
  const face = wall + inw * 0.16, bus = wall + inw * 0.13, Y = house.y;
  const P = (x: number, y: number, z = bus) => V(x, y, z);
  const backplate = (x0: number, x1: number, y0: number, y1: number) => s.p.add("galv", box3(x0, x1, y0, y1, Math.min(face, wall + inw * 0.14), Math.max(face, wall + inw * 0.14)));

  // the west panel, on the post between the last two fans before the doors
  const wx = ghPost(7);
  backplate(wx - 0.7, wx + 0.7, Y + 1.05, Y + 2.45);
  const st = V(wx - 0.36, Y + 1.75, face);
  s.mount("station", st.x, st.y, st.z, yaw, `${zone}.station`);
  [0, 1, 2].forEach((k) => s.mount("relay", wx + 0.08 + k * 0.25, Y + 1.85, face, yaw, `${zone}.fan${k + 1}`));
  // the east panel, on the post between the east compartment's first two spans
  const ex = ghPost(9);
  backplate(ex - 0.45, ex + 0.45, Y + 1.45, Y + 2.25);
  [0, 1, 2].forEach((k) => s.mount("relay", ex - 0.25 + k * 0.25, Y + 1.85, face, yaw, `${zone}.fan${k + 4}`));

  const sg = s.glands.get(`${zone}.station`)!;
  /** Into the station's gland from below, off the wall's bus run at x. */
  const toStation = (x: number) => [P(x, GH_BUS), P(sg.x, GH_BUS), sg.clone()];
  // the west relays: a short run down the panel and across under the station
  for (const k of [1, 2, 3]) {
    const g = s.glands.get(`${zone}.fan${k}`)!;
    s.wire(`${zone}.fan${k}`, [g.clone(), P(g.x, Y + 1.3, g.z), P(sg.x, Y + 1.3, g.z), sg.clone()], 0.005);
  }
  // the east relays: down to the bus and along the wall to the station
  for (const k of [4, 5, 6]) {
    const g = s.glands.get(`${zone}.fan${k}`)!;
    s.wire(`${zone}.fan${k}`, [g.clone(), P(g.x, GH_BUS), ...toStation(g.x).slice(1)], 0.005);
  }

  // the probes: a hub each compartment, hung at the end of a crop row, between two rows, where the aisle sees them
  const hang = blockZ(b, -82.8), top = Y + house.gutter - 0.3;
  [3, 12].forEach((span, c) => {
    const x = spanX(span) + house.span / 2, n = c ? "2" : "";
    s.p.add("galv", tube(V(x, Y + 2.72, hang), V(x, top, hang), 0.006, 4));
    s.climateProbe(x, Y + 2.72, hang, `${zone}.climate${n}`);
    s.mount("hub", x, Y + 3.3, hang + inw * -0.012, b.flip ? Math.PI : 0, `${zone}.hub${n}`);
    s.p.add("galv", tube(V(x, Y + 4.7, hang), V(x + 0.42, Y + 4.7, hang), 0.008, 4));
    s.lightProbe(x + 0.42, Y + 4.71, hang, `${zone}.light${n}`);
    const hub = s.glands.get(`${zone}.hub${n}`)!;
    // the hub's bus cable: up the hanger, along the truss to the gutter on the panel's side, along the gutter to the fan wall, down its post and along the wall
    const gx = spanX(c ? span : span + 1);
    const busRun = [P(hub.x + 0.03, hub.y + 0.32, hub.z), P(hub.x + 0.03, top, hub.z), P(gx, top, hub.z), P(gx, top), P(gx, GH_BUS), ...toStation(gx).slice(1)];
    s.wire(`${zone}.hub${n}`, [hub.clone(), ...busRun]);
    // each probe's own lead to the hub
    const cTop = V(x, Y + 2.72, hang), lBase = V(x + 0.42, Y + 4.71, hang);
    const cLead = [cTop, P(x + 0.03, Y + 2.9, hub.z), P(hub.x + 0.03, hub.y - 0.02, hub.z), hub.clone()];
    const lLead = [lBase, P(x + 0.06, Y + 4.4, hub.z), P(hub.x + 0.06, hub.y + 0.35, hub.z), P(hub.x + 0.03, hub.y + 0.32, hub.z)];
    s.cable(cLead, 0.004);
    s.cable(lLead, 0.004);
    s.cables.set(`${zone}.climate${n}`, [...cLead, ...busRun].map((q) => q.clone()));
    s.cables.set(`${zone}.light${n}`, [...lLead, ...busRun.slice(1)].map((q) => q.clone()));
  });

  // the station's cable out to the line: down the panel, under the wall, buried to the pole, up it
  const out = wall - inw * 0.4, foot = groundAt(pole.x, pole.z);
  const lead = [sg.clone(), P(sg.x, Y + 0.05), V(sg.x, Y - 0.05, out), V(pole.x + 0.12, foot - 0.05, pole.z), V(pole.x + 0.12, foot + 0.3, pole.z), V(pole.x + 0.12, foot + 6, pole.z)];
  s.cable(lead.slice(0, 2));
  s.p.add("dark", tube(lead[4], V(lead[5].x, lead[5].y + 0.2, lead[5].z), 0.02, 6));
  s.cables.set(`${zone}.station`, lead);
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
  // on the south face: the hubs, wind speed and direction above, the probes' below
  plate(x, g + 2.5, z + r - 0.02, 0.6, 0.35, true);
  s.mount("hub", x - 0.14, g + 2.5, z + r, 0, "weather.windHub");
  s.mount("hub", x + 0.14, g + 2.5, z + r, 0, "weather.dirHub");
  s.mount("hub", x, g + 2.1, z + r, 0, "weather.hub");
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
}

/** By the first grain bin's aeration fan: a post with the fan's Relay Controller, a Sensor Hub, and the Climate Probe that watches the store's air. */
function binPost(s: DeviceSet, x: number, z: number) {
  const g = groundAt(x, z);
  s.p.add("concrete", vcyl(x, z, g - 0.1, g + 0.1, 0.16, 10));
  s.p.add("galv", vcyl(x, z, g, g + 2.3, 0.04, 8));
  s.mount("relay", x, g + 1.45, z + 0.04, 0, "grain.fan");
  s.mount("hub", x, g + 1.05, z + 0.04, 0, "grain.hub");
  s.p.add("galv", tube(V(x, g + 2.1, z), V(x + 0.55, g + 2.1, z), 0.016, 6));
  s.climateProbe(x + 0.55, g + 2.09, z, "grain.climate");
  s.p.add("dark", tube(V(x + 0.52, g + 1.94, z), V(x + 0.02, g + 1.16, z + 0.06), 0.005, 3));
}

/** At the orchard's well head: a frame with the well pump's Relay Controller and the two drip blocks' valves, and the Flow Probe on the drip main. */
function headFrame(s: DeviceSet, x: number, z: number) {
  const g = groundAt(x, z);
  for (const k of [-0.42, 0.42]) s.p.add("galv", vcyl(x + k, z, g, g + 1.9, 0.03, 8));
  s.p.add("galv", tube(V(x - 0.42, g + 1.2, z), V(x + 0.42, g + 1.2, z), 0.018, 6), tube(V(x - 0.42, g + 1.6, z), V(x + 0.42, g + 1.6, z), 0.018, 6));
  [["orchard.pump", -0.25], ["orchard.valve", 0.01], ["orchard.valve4", 0.27]].forEach(([id, k]) => s.mount("relay", x + (k as number), g + 1.4, z + 0.02, 0, id as string));
  s.p.add("galv", new THREE.BoxGeometry(1.1, 0.03, 0.4).rotateX(0.16).translate(x, g + 1.93, z + 0.08));
  // the drip main leaving the filters, with its probe
  s.p.add("blue", new THREE.CylinderGeometry(0.06, 0.06, 3, 12).rotateZ(Math.PI / 2).translate(x, g + 0.35, z + 0.9));
  s.flowProbe(x + 0.6, g + 0.35, z + 0.9, 0.06, "orchard.flow");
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

  // the HQ: the Gateway, on the office's gable by its meter box
  const o = hq.office;
  place("gateway", o, 90, (s) => s.mount("gateway", o.x0, groundAt(o.x0, o.z0) + 0.14 + 1.5, o.z0 + 2.4, -Math.PI / 2, "gateway"));

  // the weather station beside the office: its Field Station on the mast, wired to the gateway next
  // door; Sensor Hubs reading the anemometer and the vane on their 4–20 mA inputs, and one bringing
  // the Climate and Light Probes onto the bus; the solar panel over them all
  place("weather", around(weatherPlot.x, weatherPlot.z, weatherPlot.size / 2 + 4), 110, (s) => weatherMastKit(s));

  // the water hub: its station on the pole, the pumps' controllers on their panels, the flow and the level
  const padY = groundAt((pumpPad.x0 + pumpPad.x1) / 2, (pumpPad.z0 + pumpPad.z1) / 2) + 0.15, skid = padY + 0.15;
  place("hub", { x0: pumpPad.x0, x1: pumpPad.x1, z0: pumpPad.z0, z1: pumpPad.z1 }, 90, (s) => {
    s.onPole("station", tap(TAP.hub), 0, "water.station");
    s.mount("relay", WELL_PANEL.x + 0.36, skid + 1.0, WELL_PANEL.z + 0.575, 0, "water.pump");
    const { x: bx, z: bz } = booster;
    const vx = bx + 3.6, vz = bz - 3 + 0.515;
    s.mount("drive", vx + 0.42, skid + 1.5, vz, 0, "water.booster");
    // the valve on the main to the pivot, beside the drive
    s.mount("relay", vx + 0.7, skid + 1.5, vz, 0, "water.valve");
    s.mount("hub", vx + 0.42, skid + 1.0, vz, 0, "water.flowHub");
    s.flowProbe(bx + 3.6, skid + 1.7, bz + 1.2, 0.15, "water.flow");
    // the level, from a post on the south crest, on an arm out over the water
    const R = reservoir, crest = padY + R.crest, x = R.x0 + 11, z = R.z1 + 0.7;
    s.p.add("galv", vcyl(x, z, crest - 0.2, crest + 1.4, 0.035, 8));
    s.p.add("galv", tube(V(x, crest + 1.2, z), V(x, crest + 1.2, R.z1 - 1.3), 0.02, 6));
    s.tankProbe(x, crest + 1.18, R.z1 - 1.3, "water.tank");
    s.mount("hub", x, crest + 0.65, z + 0.03, 0, "water.tankHub");
    s.p.add("dark", tube(V(x, crest + 1.2, R.z1 - 1.25), V(x, crest + 0.8, z), 0.005, 3));
  });

  // the grain yard and the orchard: a station on the pole that feeds them
  const yx = pole(power.main, power.yardTx);
  place("grain-yard", { x0: grainYard.x0, x1: grainYard.x1, z0: grainYard.z0, z1: grainYard.z1 }, 90, (s) => {
    s.onPole("station", yx, 0, "grain.station");
    binPost(s, 146.4, -176.2);
  });
  const ox = tap(TAP.orchard);
  place("orchard", { x0: ox.x - 30, x1: ox.x, z0: lot.z0 + 100, z1: lot.z1 }, 90, (s) => {
    s.onPole("station", ox, 0, "orchard.station");
    headFrame(s, head.well.x + 3.2, head.z1 - 1.2);
    // the fertigation tank's level, from a bracket on its roof, and its Sensor Hub low on the tank's side
    const T = head.tank, g = groundAt(T.x, T.z), top = g + T.h;
    s.p.add("galv", tube(V(T.x + T.r - 0.3, top + 0.02, T.z), V(T.x + T.r - 0.3, top + 0.32, T.z), 0.02, 6));
    s.tankProbe(T.x + T.r - 0.3, top + 0.32, T.z, "orchard.tank");
    s.mount("hub", T.x, g + 1.2, T.z + T.r + 0.02, 0, "orchard.tankHub");
  });

  // each greenhouse: its station, the fan wall's relays, probes in both compartments
  blocks.forEach((b, i) => {
    const zs = [blockZ(b, house.z0 - 30), blockZ(b, -30)];
    const zone = `gh${b.name}`;
    place(`greenhouse-${b.name}`, { x0: house.x0, x1: house.x1, z0: Math.min(...zs), z1: Math.max(...zs) }, 70, (s) => greenhouseKit(s, b, zone, tap(TAP.greenhouse[i])));
  });

  // the fields' edges: a station on its own rack, and beside it a plain soil-moisture post
  const ring = (s: DeviceSet, at: Pt, kind: Kind, soil: Pt, probes: Pt, zone: string) => {
    stationRack(s, at, kind, zone);
    soilStation(s.p, soil[0], soil[1], probes);
  };
  place("maize-edge", around(...maizeEdge.station, 20), 120, (s) => {
    ring(s, maizeEdge.station, "cellular", maizeEdge.soil, maizeEdge.soilProbes, "maize");
    // the pivot's start and stop, on the station's bus, its cable buried out to the pivot's panel
    const [x, z] = maizeEdge.station;
    s.mount("relay", x - 0.26, groundAt(x, z) + 0.55, z + 0.03, 0, "maize.pivot");
  });
  place("wheat-margin", around(...wheatMargin.station, 20), 120, (s) => ring(s, wheatMargin.station, "station", wheatMargin.soil, wheatMargin.soilProbes, "wheat"));

  // the gates' cameras
  cctv.forEach((c, i) => place(`cctv-${i}`, around(c.x, c.z, 8), 130, (s) => cctvPole(s, c.x, c.z, c.looks)));
  return out;
}

function Body({ set }: { set: DeviceSet }) {
  const { paint, plates } = useMemo(() => {
    const parts = set.p.build();
    return { paint: gatherPaint(parts, ALL), plates: set.platesGeometry() };
  }, [set]);
  const plateMat = useMemo(() => new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.5 }), []);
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

