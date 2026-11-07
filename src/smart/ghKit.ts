import * as THREE from "three";
import { vcyl } from "../kit/build";
import { box3, tube, V } from "../kit/geo";
import { blockZ, boiler, doorHeight, fanWallSlots, fanY, gutterY, house, partitionX, room, spanX, water, type Block } from "../greenhouse/layout";
import { groundAt } from "../land/terrain";
import type { DeviceSet } from "./devices";
import { fanId, fanRelays, ghRoof, ghStation, ghSuffix } from "./ghFans";

// A production greenhouse's SANAW kit (Greenhouse A), as the hardware is: a station takes at most 30
// modules, a Sensor Hub takes one probe. In each compartment:
//   the fan-wall station, on a post by the doors: every exhaust fan's own Relay Controller along the
//     wall, the pad pump's relay, and (west) the roller doors' contacts on a hub with no probe;
//   the roof-and-climate station, on the partition by the cross aisle: a Variable Drive Controller for
//     each of the two vent sections (its limit switches are the racks' end stops), the screen's and the
//     circulation fans' drives, the fog pump's relay, and the hubs of the compartment's probes: Climate
//     Probes at the pad end, the middle and the fan end of the crop, one above the screen in the roof's
//     hot air, the Light and the CO2 Probes, and (cucumbers) a Soil Moisture Probe in a row's substrate.
// Behind the house the boiler station runs the burner, a mixing valve's drive for each compartment's
// heating, and the CO2 dosing valves at the tank; in the yard a mast carries the outdoor air and light.
// Every station's cable leaves buried for the yard's transformer pole and the line to the office.

const Y = house.y;
/** Inside the house, cables run along the fan wall's inner face this high, over the knee wall and under the fans. */
const GH_BUS = Y + 1.17;
/** The cables' height along the trusses, just under the gutters. */
const TOP = Y + house.gutter - 0.3;

/** A station's own cable out to the line: from its gland down, along `via` (floor or ground points), buried to the pole, and up it. */
function leadOut(s: DeviceSet, id: string, via: THREE.Vector3[], pole: THREE.Vector3, dx: number) {
  const sg = s.glands.get(id)!, foot = groundAt(pole.x, pole.z), lx = pole.x + dx;
  const pts = [sg.clone(), ...via, V(lx, foot - 0.05, pole.z), V(lx, foot + 0.3, pole.z), V(lx, foot + 6, pole.z)];
  s.cable(pts.slice(0, via.length + 1), 0.007);
  s.p.add("dark", tube(V(lx, foot + 0.3, pole.z), V(lx, foot + 6.2, pole.z), 0.02, 6));
  s.cables.set(id, pts);
}

/** A probe hung from the truss at (x, y, z) with its Sensor Hub on the hanger above it; returns the hub's gland. */
function hungProbe(s: DeviceSet, kind: "climate" | "light" | "co2", x: number, y: number, z: number, id: string, hubId: string, hubY: number, yaw: number, top = TOP) {
  s.p.add("galv", tube(V(x, Math.min(y, hubY) - 0.02, z), V(x, top, z), 0.006, 4));
  if (kind === "climate") s.climateProbe(x, y, z, id);
  else if (kind === "light") s.lightProbe(x, y, z, id);
  else s.co2Probe(x, y, z, yaw, id);
  s.mount("hub", x, hubY, z + 0.012 * Math.cos(yaw), yaw, hubId);
  const hg = s.glands.get(hubId)!;
  const lead = [V(x, kind === "climate" ? y : y - 0.18, z), V(x + 0.05, hg.y - 0.03, z), hg.clone()];
  s.cable(lead, 0.004);
  s.cables.set(id, lead.map((q) => q.clone()));
  return hg;
}

/**
 * `nursery`: Greenhouse B raises seedlings on benches, so its probes hang at bench height, it has no CO2
 * dosing and no probe over the screen; a Soil Moisture Probe sits in a tray in each compartment; its
 * shade curtain runs on a two-way Relay Controller (forward, reverse, its limit switches the end stops),
 * and the mist lines and the bench heating each have a relay.
 */
export function greenhouseKit(s: DeviceSet, b: Block, zone: string, pole: THREE.Vector3, nursery = false) {
  const wall = blockZ(b, house.z1), inw = b.flip ? 1 : -1, yaw = b.flip ? 0 : Math.PI;
  const face = wall + inw * 0.16, bus = wall + inw * 0.13;
  const Z = (z: number) => blockZ(b, z);
  const P = (x: number, y: number, z = bus) => V(x, y, z);
  const backplate = (x0: number, x1: number, y0: number, y1: number) => s.p.add("galv", box3(x0, x1, y0, y1, Math.min(face, wall + inw * 0.14), Math.max(face, wall + inw * 0.14)));
  const fans = fanRelays();
  const out = wall - inw * 0.4;
  const { doors } = fanWallSlots();

  ([0, 1] as const).forEach((comp) => {
    const st = ghStation(zone, comp), roof = ghRoof(zone, comp), n = ghSuffix(comp);

    // ── the fan-wall station: its panel on a post near the doors ──
    const px = spanX(comp ? 9 : 7);
    backplate(px - 0.7, px + 0.7, Y + 1.05, Y + 2.45);
    s.mount("station", px - 0.36, Y + 1.75, face, yaw, st);
    const slot = (k: number) => [px + 0.08 + (k % 3) * 0.25, k < 3 ? Y + 2.05 : Y + 1.62] as const;
    const panel = comp ? ["pad"] : ["pad", "doors"];
    panel.forEach((m, k) => s.mount(m === "doors" ? "hub" : "relay", slot(k)[0], slot(k)[1], face, yaw, `${zone}.${m}${n}`));
    const sg = s.glands.get(st)!;
    const toStation = (x: number) => [P(x, GH_BUS), P(sg.x, GH_BUS), sg.clone()];
    for (const m of panel) {
      const g = s.glands.get(`${zone}.${m}${n}`)!;
      s.wire(`${zone}.${m}${n}`, [g.clone(), P(g.x, g.y - 0.08, g.z), P(g.x, Y + 1.3, g.z), P(sg.x, Y + 1.3, g.z), sg.clone()], 0.004);
    }
    // the roller doors' contacts: a small switch at the head of each door, wired along the wall to their hub's two inputs
    if (!comp) {
      const dg = s.glands.get(`${zone}.doors`)!;
      for (const dx of doors) {
        s.p.add("dark", box3(dx - 0.05, dx + 0.05, Y + doorHeight + 0.05, Y + doorHeight + 0.15, Math.min(face, face + inw * 0.06), Math.max(face, face + inw * 0.06)));
        s.cable([P(dx, Y + doorHeight + 0.1, face + inw * 0.03), P(dx, Y + doorHeight + 0.3), P(dg.x + 0.05, Y + doorHeight + 0.3), P(dg.x + 0.05, dg.y - 0.02, dg.z)], 0.004);
      }
    }
    // the pad pump's output, up the panel's conduit to the gutter where the machines' power runs
    s.p.add("dark", tube(V(px + 0.33, Y + 2.45, bus), V(px + 0.33, TOP + 0.1, bus), 0.022, 6));

    // every fan's relay, on the post beside it (the one by the panel sits on the panel)
    let x0 = px, x1 = px;
    for (const f of fans.filter((q) => q.comp === comp)) {
      const id = fanId(zone, f.n), post = f.x + 1.6;
      const onPanel = Math.abs(post - px) < 0.05;
      const [rx, ry] = onPanel ? slot(4) : [post, Y + 1.55];
      s.mount("relay", rx, ry, face, yaw, id);
      const g = s.glands.get(id)!;
      s.cable([V(rx - 0.11, ry + 0.05, face + inw * 0.05), V(f.x + 0.8, ry + 0.05, face + inw * 0.05), V(f.x + 0.8, fanY + Y + 0.2, wall + inw * 0.18)], 0.004);
      if (onPanel) s.wire(id, [g.clone(), P(g.x, Y + 1.3, g.z), P(sg.x, Y + 1.3, g.z), sg.clone()], 0.004);
      else {
        s.cable([g.clone(), P(g.x, GH_BUS)], 0.005);
        s.cables.set(id, [g.clone(), ...toStation(g.x)]);
        x0 = Math.min(x0, g.x);
        x1 = Math.max(x1, g.x);
      }
    }
    s.cable([P(Math.min(x0, sg.x), GH_BUS), P(Math.max(x1, sg.x), GH_BUS)], 0.007);
    leadOut(s, st, [P(sg.x, Y + 0.05), V(sg.x, Y - 0.05, out)], pole, comp ? 0.16 : 0.08);

    // ── the roof-and-climate station, on the partition's face by the cross aisle ──
    const side = comp ? 1 : -1, fx = partitionX + side * 0.06, ryaw = (side * Math.PI) / 2;
    const zs = Z(-86.0), zm = (k: number) => Z(-86.62 - (k % 3) * 0.25), ym = (k: number) => (k < 3 ? Y + 2.05 : Y + 1.62);
    s.p.add("galv", box3(Math.min(fx, fx - side * 0.02), Math.max(fx, fx - side * 0.02), Y + 1.0, Y + 2.5, Math.min(Z(-85.5), Z(-87.6)), Math.max(Z(-85.5), Z(-87.6))));
    s.mount("station", fx, Y + 1.75, zs, ryaw, roof);
    const mods = (nursery
      ? [["vents", "drive"], ["ventsb", "drive"], ["curtain", "relay"], ["haf", "drive"], ["mist", "relay"], ["benchHeat", "relay"]]
      : [["vents", "drive"], ["ventsb", "drive"], ["screen", "drive"], ["haf", "drive"], ["fog", "relay"]]) as [string, "drive" | "relay"][];
    mods.forEach(([m, kind], k) => s.mount(kind, fx, ym(k), zm(k), ryaw, `${zone}.${m}${n}`));
    const rg = s.glands.get(roof)!, cx = fx + side * 0.1;
    for (const [m] of mods) {
      const g = s.glands.get(`${zone}.${m}${n}`)!;
      s.wire(`${zone}.${m}${n}`, [g.clone(), V(g.x, Y + 1.3, g.z), V(rg.x, Y + 1.3, g.z), V(rg.x, Y + 1.3, rg.z), rg.clone()], 0.004);
    }
    // the drives' outputs to the vents' gear-motors, the screen's and the fans', up a conduit to the gutter
    s.p.add("dark", tube(V(cx, Y + 2.5, Z(-87.2)), V(cx, TOP + 0.2, Z(-87.2)), 0.024, 6));
    /** From a point at truss height over the aisle's line (z = hz), along the truss to the partition, along it to the station, and down into it. */
    const hz = Z(-82.8) - inw * 0.012;
    const home = (from: THREE.Vector3[]) => [...from, V(cx, from[from.length - 1].y, hz), V(cx, TOP, zs), V(cx, Y + 1.3, zs), rg.clone()];

    // the fan end of the crop: Climate, Light and CO2 Probes at the end of a row, their three hubs on a bar across the hanger
    const span = comp ? 12 : 3, hang = Z(-82.8), x = spanX(span) + house.span / 2, yaw2 = b.flip ? Math.PI : 0, bar = Y + 3.5;
    /** The crop's air is read at the plants' height: the high-wire crop's middle, or just over the nursery's benches. */
    const py = nursery ? Y + 1.35 : Y + 2.72;
    s.p.add("galv", tube(V(x - 0.4, bar + 0.18, hang), V(x + 0.4, bar + 0.18, hang), 0.008, 4));
    const fanEnd: Record<string, number> = nursery ? { climate: -0.13, light: 0.13 } : { co2: -0.26, climate: 0, light: 0.26 };
    for (const [p, dx] of Object.entries(fanEnd)) s.mount("hub", x + dx, bar, hz, yaw2, `${zone}.${p}Hub${n}`);
    s.p.add("galv", tube(V(x, py, hang), V(x, TOP, hang), 0.006, 4));
    s.climateProbe(x, py, hang, `${zone}.climate${n}`);
    s.p.add("galv", tube(V(x, Y + 4.7, hang), V(x + 0.42, Y + 4.7, hang), 0.008, 4));
    s.lightProbe(x + 0.42, Y + 4.71, hang, `${zone}.light${n}`);
    if (!nursery) {
      s.p.add("galv", tube(V(x, Y + 3.1, hang), V(x - 0.32, Y + 3.1, hang), 0.006, 4));
      s.co2Probe(x - 0.32, Y + 3.1, hang, yaw2, `${zone}.co2${n}`);
    }
    const H = (p: string) => s.glands.get(`${zone}.${p}Hub${n}`)!;
    for (const p of Object.keys(fanEnd)) {
      const g = H(p), ex = g.x + 0.09;
      s.wire(`${zone}.${p}Hub${n}`, home([g.clone(), V(ex, g.y, hz), V(ex, bar + 0.22, hz), V(x + 0.03, bar + 0.22, hz), V(x + 0.03, TOP, hz)]), 0.004);
    }
    s.cable([V(x + 0.03, TOP, hz), V(cx, TOP, hz), V(cx, TOP, zs), V(cx, Y + 2.5, zs)], 0.007);
    const lead = (id: string, pts: THREE.Vector3[]) => {
      s.cable(pts, 0.004);
      s.cables.set(id, pts.map((q) => q.clone()));
    };
    lead(`${zone}.climate${n}`, [V(x, py, hang), V(x - 0.03, py + 0.18, hz), V(H("climate").x - 0.03, H("climate").y - 0.03, hz), H("climate").clone()]);
    lead(`${zone}.light${n}`, [V(x + 0.42, Y + 4.71, hang), V(x + 0.42, Y + 4.4, hz), V(H("light").x + 0.03, H("light").y - 0.03, hz), H("light").clone()]);
    if (!nursery) lead(`${zone}.co2${n}`, [V(x - 0.32, Y + 2.92, hang), V(x - 0.3, Y + 2.95, hz), V(H("co2").x - 0.03, H("co2").y - 0.03, hz), H("co2").clone()]);

    // the middle and the pad end of the crop: a Climate Probe each, so the house's gradient shows (the pads cool the air that comes in)
    for (const [where, z] of [["Mid", Z(-110)], ["Pad", Z(-136)]] as const) {
      const hg = hungProbe(s, "climate", x, py, z, `${zone}.climate${where}${n}`, `${zone}.climate${where}Hub${n}`, py + 0.68, yaw2);
      s.wire(`${zone}.climate${where}Hub${n}`, home([hg.clone(), V(hg.x + 0.09, hg.y, hg.z), V(x + 0.09, TOP, z), V(x + 0.09, TOP, hz)]), 0.004);
      s.cable([V(x + 0.09, TOP, z), V(x + 0.09, TOP, hz)], 0.005);
    }
    // above the screen, in the roof's hot air: what the vents and the screen work against
    if (!nursery) {
      const tx = x + 1.6, tz = Z(-100), ty = TOP + 0.25;
      const hg = hungProbe(s, "climate", tx, ty, tz, `${zone}.climateTop${n}`, `${zone}.climateTopHub${n}`, ty + 0.62, yaw2, ty + 1.2);
      s.wire(`${zone}.climateTopHub${n}`, home([hg.clone(), V(hg.x + 0.09, hg.y, tz), V(hg.x + 0.09, ty + 1.0, tz), V(tx + 0.09, ty + 1.0, hz)]), 0.004);
    }
    // the cucumbers' substrate: a Soil Moisture Probe in a row's hanging gutter, its hub on the row's end post
    if (nursery) {
      // the nursery: a Soil Moisture Probe in a tray on the bench under the measuring point, its hub on the hanger above
      const tx = x + 0.45, tz = Z(-88.4), ty = Y + 0.89;
      s.soilProbe(tx, tz, ty, 0.06, `${zone}.soil${n}`);
      s.p.add("galv", tube(V(x, Y + 2.0, tz), V(x, TOP, tz), 0.006, 4));
      s.mount("hub", x, Y + 2.2, tz + 0.012 * Math.cos(yaw2), yaw2, `${zone}.soilHub${n}`);
      const hg = s.glands.get(`${zone}.soilHub${n}`)!;
      lead(`${zone}.soil${n}`, [V(tx, ty + 0.3, tz), V(x + 0.05, hg.y - 0.03, tz), hg.clone()]);
      s.wire(`${zone}.soilHub${n}`, home([hg.clone(), V(hg.x + 0.09, hg.y, tz), V(x + 0.09, TOP, tz), V(x + 0.09, TOP, hz)]), 0.004);
    } else if (comp) {
      const rx = x - 0.8, rz = Z(-85.6), hx = rx + 0.42;
      s.soilProbe(rx, rz, Y + gutterY + 0.12, 0.15, `${zone}.soil${n}`);
      s.p.add("galv", vcyl(hx, rz, Y, Y + 1.6, 0.025, 8));
      s.mount("hub", hx, Y + 1.25, rz + 0.03 * -inw, yaw2, `${zone}.soilHub${n}`);
      const hg = s.glands.get(`${zone}.soilHub${n}`)!;
      lead(`${zone}.soil${n}`, [V(rx, Y + gutterY + 0.45, rz), V(hx, Y + 1.0, rz), hg.clone()]);
      s.wire(`${zone}.soilHub${n}`, home([hg.clone(), V(hx + 0.06, Y + 1.6, rz), V(hx + 0.06, TOP, rz), V(hx + 0.06, TOP, hz)]), 0.004);
    }
    leadOut(s, roof, [V(rg.x, Y + 0.05, rg.z), V(rg.x, Y + 0.05, wall + inw * 0.3), V(rg.x, Y - 0.05, out)], pole, comp ? 0.32 : 0.24);
  });
}

/** In the yard, by the fan wall: a mast with the outdoor Climate Probe on an arm and the Light Probe on top, their hubs low on it, cabled under the wall to the east compartment's station. */
export function ghMast(s: DeviceSet, b: Block, zone: string) {
  const x = 21, z = blockZ(b, -71.5), g = groundAt(x, z), top = g + 3.2;
  s.p.add("concrete", vcyl(x, z, g - 0.1, g + 0.12, 0.18, 10));
  s.p.add("galv", vcyl(x, z, g, top, 0.04, 8));
  s.p.add("galv", tube(V(x, g + 2.3, z), V(x + 0.6, g + 2.3, z), 0.016, 6));
  s.climateProbe(x + 0.6, g + 2.29, z, `${zone}.outClimate`);
  s.p.add("galv", tube(V(x, top, z), V(x, top + 0.12, z), 0.016, 6));
  s.lightProbe(x, top + 0.13, z, `${zone}.outLight`);
  s.mount("hub", x - 0.13, g + 1.25, z + 0.045, 0, `${zone}.outClimateHub`);
  s.mount("hub", x + 0.13, g + 1.25, z + 0.045, 0, `${zone}.outLightHub`);
  const G = (id: string) => s.glands.get(id)!;
  s.wire(`${zone}.outClimate`, [V(x + 0.6, g + 2.09, z), V(x + 0.55, g + 2.15, z), V(x + 0.05, g + 1.6, z + 0.05), G(`${zone}.outClimateHub`).clone()], 0.004);
  s.wire(`${zone}.outLight`, [V(x, top + 0.13, z), V(x + 0.04, top - 0.1, z + 0.04), V(x + 0.17, g + 1.6, z + 0.05), G(`${zone}.outLightHub`).clone()], 0.004);
  // their bus: down the mast, buried to the fan wall, under it and up to the east compartment's station
  const st = ghStation(zone, 1), sg = G(st), wall = blockZ(b, house.z1), inw = b.flip ? 1 : -1;
  for (const id of [`${zone}.outClimateHub`, `${zone}.outLightHub`]) {
    const hg = G(id);
    s.wire(id, [hg.clone(), V(hg.x, g + 0.03, z), V(sg.x, groundAt(sg.x, wall - inw * 0.5) + 0.02, wall - inw * 0.5), V(sg.x, Y - 0.05, wall + inw * 0.13), V(sg.x, Y + 1.3, wall + inw * 0.13), sg.clone()], 0.005);
  }
}

/**
 * The boiler house's station, on its north wall: the burner's Relay Controller and a Variable Drive
 * Controller on each compartment's heating mixing valve; by the CO2 tank, a post with each
 * compartment's dosing valve relay. Its cable runs buried round the house's east end to the pole.
 */
export function boilerKit(s: DeviceSet, b: Block, zone: string, pole: THREE.Vector3) {
  const z = blockZ(b, boiler.z1 + 0.01), out = b.flip ? -1 : 1, yaw = b.flip ? Math.PI : 0, g = Y;
  const X = 58.6;
  s.p.add("galv", box3(X - 0.4, X + 1.55, g + 1.1, g + 2.4, Math.min(z, z + out * 0.02), Math.max(z, z + out * 0.02)));
  s.mount("station", X, g + 1.75, z + out * 0.02, yaw, `${zone}.boiler`);
  ["burner", "heat", "heat2"].forEach((m, k) => s.mount(k ? "drive" : "relay", X + 0.6 + k * 0.27, g + 1.95, z + out * 0.02, yaw, `${zone}.${m}`));
  const sg = s.glands.get(`${zone}.boiler`)!;
  for (const m of ["burner", "heat", "heat2"]) {
    const mg = s.glands.get(`${zone}.${m}`)!;
    s.wire(`${zone}.${m}`, [mg.clone(), V(mg.x, g + 1.3, mg.z), V(sg.x, g + 1.3, sg.z), sg.clone()], 0.004);
  }
  // the outputs along the wall to the pumps' manifold at the house's east end
  s.cable([V(X + 1.2, g + 2.4, z + out * 0.05), V(X + 1.2, g + 2.7, z + out * 0.05), V(boiler.x1 + 1.2, g + 2.7, z + out * 0.05), V(boiler.x1 + 1.2, g + 1.0, blockZ(b, boiler.z1 + 0.4))], 0.006);
  // the CO2 dosing valves' relays, on a post by the tank
  const Q = boiler.co2, qx = Q.x - 1.6, qz = blockZ(b, Q.z + 1.4), qg = groundAt(qx, qz);
  s.p.add("concrete", vcyl(qx, qz, qg - 0.1, qg + 0.1, 0.12, 10));
  s.p.add("galv", vcyl(qx, qz, qg, qg + 1.7, 0.035, 8));
  s.mount("relay", qx - 0.13, qg + 1.3, qz + out * 0.04, yaw, `${zone}.co2v`);
  s.mount("relay", qx + 0.13, qg + 1.3, qz + out * 0.04, yaw, `${zone}.co2v2`);
  const along = blockZ(b, boiler.z1 + 0.6);
  for (const id of [`${zone}.co2v`, `${zone}.co2v2`]) {
    const vg = s.glands.get(id)!;
    s.wire(id, [vg.clone(), V(vg.x, qg + 0.03, vg.z), V(vg.x, qg + 0.03, along), V(sg.x, g + 0.03, along), V(sg.x, g + 1.3, sg.z), sg.clone()], 0.005);
    s.cable([V(vg.x, vg.y + 0.16, vg.z), V(Q.x, qg + 1.0, blockZ(b, Q.z))], 0.004);
  }
  // the station's cable: round the house's east end, buried, to the pole
  const east = house.x1 + 4;
  leadOut(s, `${zone}.boiler`, [V(sg.x, g + 0.03, sg.z), V(sg.x, g - 0.05, along), V(east, groundAt(east, along) - 0.05, along), V(east, groundAt(east, pole.z) - 0.05, pole.z)], pole, -0.1);
}

/**
 * The fertigation room's station, on the room's west wall: a latching-valve relay above each of the
 * eight zone valves, the two irrigation pumps', the dosing unit's and the fog pump's relays; on the
 * back wall by the disc filters, the hubs of the feed header's Flow Probe and of the Pressure Probe
 * whose two heads read either side of the filters (the difference says when they need washing); Level
 * Probes on the A and B stock tanks and on the raw and treated water tanks; at the well head, the
 * pump's relay on its panel and the Flow Probe on its discharge. Its cable leaves for the yard's pole.
 */
export function fertigationKit(s: DeviceSet, b: Block, zone: string, pole: THREE.Vector3) {
  const Z = (z: number) => blockZ(b, z), F = (yaw: number) => (b.flip ? Math.PI - yaw : yaw);
  const { x0, z0, zRoom } = room;
  const G = (id: string) => s.glands.get(id)!;
  const id = (m: string) => `${zone}.${m}`;
  // the station's panel on the west wall's inner face, above the fog pump
  const wx = x0 + 0.14, ws = Z(-58.6);
  s.p.add("galv", box3(wx - 0.02, wx, Y + 1.0, Y + 2.5, Math.min(Z(-59.1), Z(-56.9)), Math.max(Z(-59.1), Z(-56.9))));
  s.mount("station", wx, Y + 1.75, ws, Math.PI / 2, id("fert"));
  const sg = G(id("fert")), cx = wx + 0.12;
  /** Into the station from a point at height y on the wall line x = cx. */
  const home = (pts: THREE.Vector3[], y = Y + 1.3) => [...pts, V(cx, y, pts[pts.length - 1].z), V(cx, Y + 1.3, ws), sg.clone()];
  (["irrPump", "irrPump2", "dosing", "fogPump"] as const).forEach((m, k) => s.mount("relay", wx, k < 3 ? Y + 2.05 : Y + 1.62, Z(-58.0 + (k % 3) * 0.25), Math.PI / 2, id(m)));
  for (const m of ["irrPump", "irrPump2", "dosing", "fogPump"]) {
    const g = G(id(m));
    s.wire(id(m), [g.clone(), V(cx, g.y - 0.05, g.z), V(cx, Y + 1.3, g.z), V(cx, Y + 1.3, ws), sg.clone()], 0.004);
  }
  // the zone valves' relays, on the back wall between the risers, their bus along the wall to the station
  const back = Z(z0 + 0.13), busZ = Z(z0 + 0.2), busY = Y + 2.5;
  for (let i = 0; i < 8; i++) {
    const vx = x0 + 2.2 + i * 0.75 + 0.36;
    s.mount("relay", vx, Y + 2.15, back, F(0), id(`zone${i + 1}`));
    const g = G(id(`zone${i + 1}`));
    s.cable([V(vx - 0.11, Y + 2.05, busZ), V(vx - 0.36, Y + 1.72, busZ)], 0.004);
    s.wire(id(`zone${i + 1}`), home([g.clone(), V(g.x, busY, busZ), V(cx, busY, busZ)], busY), 0.004);
  }
  s.cable([V(x0 + 2.2 + 7 * 0.75 + 0.36, busY, busZ), V(cx, busY, busZ), V(cx, busY, ws)], 0.007);
  // the disc filters: a head either side (inlet manifold below, outlet above), the feed's Flow Probe on the outlet header; their hubs on the back wall
  const fz = Z(z0 + 1.2), fxIn = x0 + 10.65, fxOut = x0 + 10.95;
  s.pressureProbe(fxIn, Y + 0.53, fz, id("filterDp"));
  s.pressureProbe(fxOut, Y + 1.28, fz);
  s.flowProbe(x0 + 14.2, Y + 1.2, fz, 0.08, id("feedFlow"));
  s.mount("hub", x0 + 11.6, Y + 1.95, back, F(0), id("filterDpHub"));
  s.mount("hub", x0 + 11.9, Y + 1.95, back, F(0), id("feedFlowHub"));
  s.wire(id("filterDp"), [V(fxIn, Y + 0.76, fz), V(fxIn, Y + 0.76, busZ), V(G(id("filterDpHub")).x, Y + 1.7, busZ), G(id("filterDpHub")).clone()], 0.004);
  s.cable([V(fxOut, Y + 1.51, fz), V(fxOut, Y + 1.6, busZ), V(G(id("filterDpHub")).x, Y + 1.7, busZ)], 0.004);
  s.wire(id("feedFlow"), [V(x0 + 14.2, Y + 1.39, fz), V(x0 + 14.2, Y + 1.7, busZ), V(G(id("feedFlowHub")).x, Y + 1.7, busZ), G(id("feedFlowHub")).clone()], 0.004);
  for (const h of ["filterDpHub", "feedFlowHub"]) {
    const g = G(id(h));
    s.wire(id(h), home([g.clone(), V(g.x, busY, busZ), V(cx, busY, busZ)], busY), 0.004);
  }
  // the A and B stock tanks: a Level Probe on each one's lid, its hub on the tank's front, cabled along the floor into the room
  const ZS = Z(-48.3);
  for (const [k, tx] of [["A", x0 + 3.2], ["B", x0 + 6.8]] as const) {
    const px = tx + 0.62, top = Y + 2.62;
    s.p.add("galv", vcyl(px, ZS, top, top + 0.25, 0.02, 6));
    s.tankProbe(px, top + 0.25, ZS, id(`stock${k}`));
    const hz = Z(-48.3 + 1.23);
    s.mount("hub", tx + 0.55, Y + 1.35, hz, F(0), id(`stock${k}Hub`));
    const g = G(id(`stock${k}Hub`));
    s.wire(id(`stock${k}`), [V(px, top + 0.1, ZS), V(px + 0.4, top, Z(-48.3 + 0.9)), V(g.x, g.y + 0.2, hz), g.clone()], 0.004);
    s.wire(id(`stock${k}Hub`), home([g.clone(), V(g.x, Y + 0.05, hz), V(g.x, Y + 0.05, Z(zRoom + 0.3)), V(cx, Y + 0.05, Z(zRoom + 0.3))], Y + 0.05), 0.005);
  }
  // the raw and treated water tanks: a Level Probe from the rim (raw, open) or the roof (treated), the hub low on the side facing the room
  const { raw: R, treated: T, well: W } = water;
  const toRoom = (g: THREE.Vector3) => [g.clone(), V(g.x, Y + 0.04, g.z), V(g.x, Y + 0.04, Z(-50.6)), V(x0 - 0.3, Y + 0.04, Z(-50.6)), V(x0 - 0.3, Y + 0.04, Z(-57.6)), V(cx, Y + 0.1, Z(-57.6))];
  for (const [k, tank, open] of [["raw", R, true], ["treated", T, false]] as const) {
    const top = Y + tank.h, px = tank.x - 1.6;
    if (open) s.p.add("galv", tube(V(tank.x - tank.r, top + 0.35, Z(tank.z)), V(px, top + 0.35, Z(tank.z)), 0.02, 6));
    else s.p.add("galv", vcyl(px, Z(tank.z), top + 0.1, top + 0.4, 0.02, 6));
    s.tankProbe(px, top + 0.35, Z(tank.z), id(`${k}Tank`));
    const hx = tank.x + 1.5, hz = Z(tank.z - Math.sqrt(tank.r * tank.r - 1.5 * 1.5) - 0.03);
    s.mount("hub", hx, Y + 1.2, hz, F(Math.PI), id(`${k}TankHub`));
    const g = G(id(`${k}TankHub`));
    s.wire(id(`${k}Tank`), [V(px, top + 0.2, Z(tank.z)), V(tank.x - tank.r + 0.05, top + 0.2, Z(tank.z)), V(tank.x - tank.r * 0.7, top - 0.2, Z(tank.z - tank.r * 0.7)), V(hx, Y + 1.5, hz), g.clone()], 0.004);
    s.wire(id(`${k}TankHub`), home(toRoom(g)), 0.005);
  }
  // the well: its pump's relay on the starter panel's door, the Flow Probe on its discharge, the probe's hub low on the panel's frame
  const wg = groundAt(W.x, W.z), vx = W.x + 1.2, vz = Z(W.z - 1.5) + (b.flip ? -0.33 : 0.33);
  s.mount("relay", vx + 0.22, wg + 1.05, vz, F(0), id("wellPump"));
  s.flowProbe(W.x - 2.0, wg + 0.42, Z(W.z), 0.075, id("wellFlow"));
  s.mount("hub", vx - 0.22, wg + 1.05, vz, F(0), id("wellFlowHub"));
  s.wire(id("wellFlow"), [V(W.x - 2.0, wg + 0.6, Z(W.z)), V(W.x - 2.0, wg + 0.03, Z(W.z) + (b.flip ? -0.3 : 0.3)), V(vx - 0.22, wg + 0.03, vz + (b.flip ? -0.1 : 0.1)), G(id("wellFlowHub")).clone()], 0.004);
  for (const m of ["wellPump", "wellFlowHub"]) {
    const g = G(id(m));
    s.wire(id(m), home([g.clone(), V(g.x, wg + 0.03, g.z), V(g.x, wg + 0.03, Z(-44.6)), V(x0 - 0.3, Y + 0.04, Z(-44.6)), V(x0 - 0.3, Y + 0.04, Z(-57.4)), V(cx, Y + 0.1, Z(-57.4))]), 0.005);
  }
  // the station's own cable: along the floor to the room's east end, out and buried to the pole
  leadOut(s, id("fert"), [V(cx, Y + 0.05, ws), V(cx, Y + 0.05, Z(zRoom + 0.4)), V(room.x1 - 0.3, Y + 0.05, Z(zRoom + 0.4)), V(room.x1 + 0.6, groundAt(room.x1 + 0.6, Z(zRoom + 0.4)) - 0.05, Z(zRoom + 0.4))], pole, -0.18);
}
