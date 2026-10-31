import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { building, hoop, ladder, latticeTower, rail, slabM, vcyl, walkway, type SP } from "./build";
import { airSeeder, cornHeaderOnTrailer, discHarrow, sprayer } from "./implementsModel";
import { yardLane, yardPlan } from "./layout";
import { box3, Parts, plain, tube, V } from "../kit/geo";
import { fleetMaterials, type Finish } from "../kit/livery";
import { siteMaterials, type SiteFinish } from "../kit/site";
import { groundAt } from "../land/terrain";
import { polePlaces, UtilityPoles } from "../land/PowerLine";
import { refreshShadows } from "../perf";
import type { Pt } from "./layout";

// The farm's grain yard, where the truck brings the wheat: over the weighbridge to the
// receiving pit under its drive-through shed; from the pit a bucket elevator leg lifts the
// grain 31 m and its distributor sends it down spouts to four corrugated steel bins (their
// aeration fans running), to the tower dryer (idle until the maize comes in) or to the
// overhead load-out bin that fills market trucks. Beyond: the workshop, the machinery shed
// with the spring and summer implements parked, the fuel station, yard lights, and the power
// line that feeds it all and runs on down the farm road to the pump station.

const { bins, binR, binEave, leg, dryer, loadout, scaleHouse, fuel, workshop, shed, headerTrailer } = yardPlan;
const ROOF_RISE = binR * Math.tan(THREE.MathUtils.degToRad(30)) - 0.4;
const y0 = (x: number, z: number) => groundAt(x, z);
/** Top of a bin's peak collar (where its fill spout comes in). */
const peakY = (b: { x: number; z: number }) => y0(b.x, b.z) + 0.35 + binEave + ROOF_RISE + 0.45;
/** Angles (round each bin) of its aeration fan and of its ladder: fans face the lane, ladders the west. */
const FAN_A = Math.PI / 2 - 0.5, LADDER_A = Math.PI;

function bin(p: SP, b: { x: number; z: number }, i: number) {
  const g = y0(b.x, b.z), base = g + 0.35, eave = base + binEave;
  const { x, z } = b;
  p.add("concrete", vcyl(x, z, g - 0.2, base, binR + 0.35, 36));
  p.add("binWall", vcyl(x, z, base, eave, binR, 48, binR, true));
  // vertical stiffeners and the eave angle
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2, c = V(x + Math.cos(a) * (binR + 0.03), 0, z + Math.sin(a) * (binR + 0.03));
    p.add("galvDark", tube(c.clone().setY(base), c.clone().setY(eave), 0.035, 4));
  }
  p.add("galv", hoop(x, z, eave + 0.05, binR + 0.06, 0.18, 48));
  // the roof: a 30° cone with radial ribs, the peak collar and its cap, roof vents
  p.add("galv", vcyl(x, z, eave, eave + ROOF_RISE, binR + 0.18, 48, 0.7));
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, d = V(Math.cos(a), 0, Math.sin(a));
    p.add("galvDark", tube(V(x, eave + 0.05, z).addScaledVector(d, binR + 0.12), V(x, eave + ROOF_RISE + 0.02, z).addScaledVector(d, 0.75), 0.03, 4));
  }
  p.add("galv", vcyl(x, z, eave + ROOF_RISE - 0.05, eave + ROOF_RISE + 0.4, 0.75, 16));
  p.add("galv", vcyl(x, z, eave + ROOF_RISE + 0.4, eave + ROOF_RISE + 0.65, 0.95, 16, 0.2));
  for (const a of [0.3, 2.4, 4.4]) {
    const r = binR * 0.55, h = eave + ROOF_RISE * (1 - r / binR);
    p.add("galvDark", box3(x + Math.cos(a) * r - 0.3, x + Math.cos(a) * r + 0.3, h, h + 0.35, z + Math.sin(a) * r - 0.3, z + Math.sin(a) * r + 0.3));
  }
  // the side ladder (caged) to the eave, the roof ladder with its rail up to the peak
  const la = LADDER_A + i * 0.15, out = V(Math.cos(la), 0, Math.sin(la)), across = V(-out.z, 0, out.x);
  const foot = V(x, base + 2.2, z).addScaledVector(out, binR + 0.25);
  ladder(p, foot, foot.clone().setY(eave + 1.0), across, out);
  const r0 = V(x, eave + 0.2, z).addScaledVector(out, binR - 0.2), r1 = V(x, eave + ROOF_RISE + 0.35, z).addScaledVector(out, 0.9);
  for (const s of [-1, 1]) p.add("galv", tube(r0.clone().addScaledVector(across, s * 0.25), r1.clone().addScaledVector(across, s * 0.25), 0.025, 5));
  rail(p, [r0.clone().addScaledVector(across, 0.45), r1.clone().addScaledVector(across, 0.45)], 0.9, "galv");
  // an access door at the foot and an inspection hatch half way up
  const da = FAN_A + 1.2, dd = V(Math.cos(da), 0, Math.sin(da));
  for (const [h, s] of [[base + 0.2, 0.9], [base + binEave * 0.55, 0.6]] as const) {
    const c = V(x, h + s / 2, z).addScaledVector(dd, binR + 0.05);
    p.add("galvDark", new THREE.BoxGeometry(s, s, 0.06).rotateY(-da + Math.PI / 2).translate(c.x, c.y, c.z));
  }
  // the aeration fan: transition duct from the wall, the centrifugal fan housing, its motor
  const fd = V(Math.cos(FAN_A), 0, Math.sin(FAN_A));
  const at = (r: number, y: number) => V(x, y, z).addScaledVector(fd, r);
  p.add("galvDark", tube(at(binR - 0.1, base + 0.55), at(binR + 0.9, base + 0.55), 0.38, 4));
  p.add("galv", tube(at(binR + 0.9, base + 0.55), at(binR + 1.9, base + 0.55), 0.55, 20));
  p.add("dark", tube(at(binR + 1.9, base + 0.55), at(binR + 2.35, base + 0.55), 0.2, 12));
  const fb = at(binR + 1.4, base);
  p.add("galvDark", box3(fb.x - 0.4, fb.x + 0.4, g + 0.3, base, fb.z - 0.4, fb.z + 0.4)); // the fan's stand
}

/** Where each bin's fan inlet is, and which way it faces (for the spinning inlet cones). */
export const fanSpots = bins.map((b) => {
  const base = y0(b.x, b.z) + 0.35, fd = V(Math.cos(FAN_A), 0, Math.sin(FAN_A));
  return { p: V(b.x, base + 0.55, b.z).addScaledVector(fd, binR + 1.88), d: fd };
});

function elevatorLeg(p: SP) {
  const g = y0(leg.x, leg.z), top = g + leg.h;
  // the two trunks (up-leg and down-leg) side by side
  for (const dz of [-0.3, 0.3]) p.add("galv", box3(leg.x - 0.21, leg.x + 0.21, g - 0.5, top, leg.z + dz - 0.21, leg.z + dz + 0.21));
  for (let y = g + 2; y < top; y += 2.4) p.add("galvDark", box3(leg.x - 0.25, leg.x + 0.25, y, y + 0.08, leg.z - 0.55, leg.z + 0.55));
  // the head: hood, drive and motor on a railed platform
  p.add("galv", box3(leg.x - 0.6, leg.x + 0.6, top - 0.3, top + 1.1, leg.z - 0.85, leg.z + 0.85));
  p.add("galv", new THREE.CylinderGeometry(0.85, 0.85, 1.2, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(leg.x, top + 1.1, leg.z));
  p.add("blue", tube(V(leg.x + 0.7, top + 0.2, leg.z + 0.6), V(leg.x + 1.5, top + 0.2, leg.z + 0.6), 0.25, 14));
  p.add("dark", box3(leg.x + 0.6, leg.x + 0.95, top - 0.2, top + 0.5, leg.z + 0.2, leg.z + 0.9));
  p.add("grate", box3(leg.x - 1.2, leg.x + 2.2, top - 0.42, top - 0.36, leg.z - 1.2, leg.z + 1.2));
  rail(p, [V(leg.x - 1.2, top - 0.36, leg.z - 1.2), V(leg.x + 2.2, top - 0.36, leg.z - 1.2), V(leg.x + 2.2, top - 0.36, leg.z + 1.2), V(leg.x - 1.2, top - 0.36, leg.z + 1.2)], 1.05);
  // the support tower beside it, with landings and a caged ladder
  const tx = leg.x + 2.0;
  latticeTower(p, tx, leg.z, g, top - 0.4, 1.0, 3.2);
  for (const h of [g + 9.6, g + 15, g + 22.4]) {
    p.add("grate", box3(tx - 1.6, tx + 1.6, h - 0.06, h, leg.z - 1.6, leg.z + 1.6));
    rail(p, [V(tx + 1.6, h, leg.z - 1.6), V(tx + 1.6, h, leg.z + 1.6), V(tx - 1.6, h, leg.z + 1.6)], 1.05);
  }
  ladder(p, V(tx + 1.15, g + 0.3, leg.z + 1.05), V(tx + 1.15, top - 0.4, leg.z + 1.05), V(1, 0, 0), V(0, 0, 1));
  // the distributor below the head, its spouts to every bin, the dryer and the load-out
  const dy = top - 3.8;
  p.add("galv", vcyl(leg.x - 1.0, leg.z, dy - 0.6, dy + 0.6, 0.6, 16));
  p.add("galv", tube(V(leg.x, top - 0.2, leg.z), V(leg.x - 1.0, dy + 0.6, leg.z), 0.15, 8));
  const spout = (to: THREE.Vector3) => {
    const from = V(leg.x - 1.0, dy - 0.5, leg.z);
    p.add("galv", tube(from, to, 0.13, 8));
    // a cable from the head holds each long spout up
    p.add("dark", tube(V(leg.x, top + 0.8, leg.z), from.clone().lerp(to, 0.6).setY(from.clone().lerp(to, 0.6).y + 0.15), 0.01, 3));
  };
  for (const b of bins) spout(V(b.x, peakY(b), b.z));
  spout(V(dryer.x, y0(dryer.x, dryer.z) + 20.4, dryer.z));
  spout(V(loadout.x, y0(loadout.x, loadout.z) + 11.3, loadout.z));
  // guy wires to three anchors
  for (const [ax, az] of [[leg.x, -197], [leg.x - 20, -167], [leg.x + 26, -167]] as Pt[]) {
    p.add("dark", tube(V(leg.x, top - 1, leg.z), V(ax, y0(ax, az) + 0.3, az), 0.012, 3));
    p.add("concrete", box3(ax - 0.4, ax + 0.4, y0(ax, az) - 0.2, y0(ax, az) + 0.3, az - 0.4, az + 0.4));
  }
  // catwalks across the bin tops: leg tower to the middle two bins, and on to the outer ones
  const cw = g + 15;
  const peakAt = (b: { x: number; z: number }) => V(b.x, cw, b.z);
  walkway(p, V(tx - 1.6, cw, leg.z), V(bins[1].x + 1.2, cw, bins[1].z));
  walkway(p, V(tx + 1.6, cw, leg.z), V(bins[2].x - 1.2, cw, bins[2].z));
  walkway(p, peakAt(bins[0]).add(V(1.2, 0, 0)), peakAt(bins[1]).add(V(-1.2, 0, 0)));
  walkway(p, peakAt(bins[2]).add(V(1.2, 0, 0)), peakAt(bins[3]).add(V(-1.2, 0, 0)));
}

/** The receiving pit under its drive-through shed, the drag conveyor's cover to the leg's boot. */
function pitShed(p: SP) {
  const x = yardLane.pitX, z = yardLane.z, g = y0(x, z);
  p.add("concrete", slabM(x - 9, x + 9, g - 0.2, g + 0.06, z - 5.5, z + 5.5));
  p.add("grate", box3(x - 4.5, x + 4.5, g + 0.06, g + 0.1, z - 1.6, z + 1.6));
  for (let k = -4.4; k <= 4.4; k += 0.25) p.add("dark", box3(x + k - 0.02, x + k + 0.02, g + 0.1, g + 0.12, z - 1.6, z + 1.6));
  for (const dx of [-6.5, 0, 6.5]) for (const dz of [-4.6, 4.6]) p.add("frame", box3(x + dx - 0.15, x + dx + 0.15, g, g + 5.6, z + dz - 0.15, z + dz + 0.15));
  for (const dz of [-4.6, 4.6]) p.add("frame", box3(x - 6.8, x + 6.8, g + 5.4, g + 5.7, z + dz - 0.15, z + dz + 0.15));
  // the roof, pitched across the lane, overhanging both sides
  for (const s of [-1, 1]) {
    const plane = new THREE.BoxGeometry(15, 0.06, 5.6).rotateX(s * 0.22).translate(x, g + 6.25, z + s * 2.75);
    p.add("roof", plane);
  }
  p.add("galv", box3(x - 1.0, x + 1.0, g + 0.06, g + 0.5, z - 5.5, leg.z + 0.6)); // the conveyor cover to the boot
  p.add("yellow", box3(x - 9, x - 8.7, g, g + 1.0, z - 5.4, z - 5.1));
  p.add("yellow", box3(x - 9, x - 8.7, g, g + 1.0, z + 5.1, z + 5.4));
}

/** The weighbridge: concrete ramps, the steel deck, guide rails; the scale house, its display and the ticket post. */
function weighbridge(p: SP) {
  const x = yardLane.scaleX, z = yardLane.z, g = y0(x, z);
  p.add("concrete", slabM(x - 12.6, x + 12.6, g - 0.3, g + 0.05, z - 2.4, z + 2.4));
  p.add("galvDark", slabM(x - 10.65, x + 10.65, g + 0.05, g + 0.32, z - 1.7, z + 1.7));
  for (let k = -10; k <= 10; k += 2.5) p.add("dark", box3(x + k - 0.02, x + k + 0.02, g + 0.32, g + 0.34, z - 1.7, z + 1.7));
  for (const s of [-1, 1]) {
    for (const end of [-1, 1]) {
      const ramp = new THREE.BoxGeometry(2.2, 0.08, 3.4).rotateZ(end * 0.12).translate(x + end * 11.7, g + 0.17, z);
      p.add("concrete", ramp);
    }
    p.add("yellow", tube(V(x - 10, g + 0.6, z + s * 1.85), V(x + 10, g + 0.6, z + s * 1.85), 0.06, 8));
    for (let k = -10; k <= 10; k += 4) p.add("yellow", tube(V(x + k, g + 0.05, z + s * 1.85), V(x + k, g + 0.6, z + s * 1.85), 0.05, 8));
  }
  // the scale house: a small office facing the deck, its window, door and a little roof
  const hx = scaleHouse.x, hz = scaleHouse.z, hg = y0(hx, hz);
  p.add("concrete", slabM(hx - 2.6, hx + 2.6, hg - 0.2, hg + 0.15, hz - 2.0, hz + 2.0));
  p.add("white", slabM(hx - 2.2, hx + 2.2, hg + 0.15, hg + 2.8, hz - 1.6, hz + 1.6));
  p.add("roof", slabM(hx - 2.5, hx + 2.5, hg + 2.8, hg + 2.95, hz - 1.9, hz + 1.9));
  p.add("glass", box3(hx - 1.6, hx + 0.6, hg + 1.1, hg + 2.2, hz - 1.62, hz - 1.58));
  p.add("dark", box3(hx + 1.0, hx + 1.9, hg + 0.15, hg + 2.2, hz - 1.62, hz - 1.58));
  p.add("galvDark", box3(hx + 2.2, hx + 2.9, hg + 0.6, hg + 1.4, hz - 0.5, hz + 0.5)); // air conditioner
  // the big display for the driver, and the ticket post at cab height
  p.add("galvDark", tube(V(x + 12, g, z + 3.2), V(x + 12, g + 3.4, z + 3.2), 0.06, 8));
  p.add("dark", box3(x + 11.2, x + 12.8, g + 3.4, g + 4.2, z + 3.1, z + 3.3));
  p.add("yellow", tube(V(x + 6, g, z + 2.8), V(x + 6, g + 2.2, z + 2.8), 0.08, 8));
  p.add("dark", box3(x + 5.75, x + 6.25, g + 2.0, g + 2.6, z + 2.6, z + 2.95));
}

/** The mixed-flow tower dryer: wet-holding tank on top, screened column, burner and fan housings at the foot, catwalks. */
function towerDryer(p: SP) {
  const { x, z } = dryer, g = y0(x, z);
  p.add("concrete", vcyl(x, z, g - 0.2, g + 0.3, 3.4, 24));
  p.add("galvDark", vcyl(x, z, g + 0.3, g + 2.0, 1.8, 20, 1.6)); // the discharge cone and plenum base
  p.add("screen", vcyl(x, z, g + 2.0, g + 17.0, 1.6, 28));
  for (let y = g + 2; y < g + 17.5; y += 1.5) p.add("galv", hoop(x, z, y, 1.63, 0.08, 28));
  p.add("galv", vcyl(x, z, g + 17.0, g + 19.2, 1.8, 24));
  p.add("galv", vcyl(x, z, g + 19.2, g + 20.4, 1.85, 24, 0.4));
  for (const h of [g + 9.5, g + 17.2]) {
    p.add("grate", new THREE.RingGeometry(1.7, 2.4, 28).rotateX(-Math.PI / 2).translate(x, h, z));
    const pts = Array.from({ length: 29 }, (_, k) => V(x + Math.cos((k / 28) * Math.PI * 2) * 2.4, h, z + Math.sin((k / 28) * Math.PI * 2) * 2.4));
    rail(p, pts, 1.05, "galv");
  }
  ladder(p, V(x - 2.0, g + 0.3, z), V(x - 2.0, g + 17.2, z), V(0, 0, 1), V(-1, 0, 0));
  // burner and fan housings on two sides at the foot, the gas train beside them
  for (const s of [-1, 1]) {
    p.add("galv", box3(x - 1.1, x + 1.1, g + 0.3, g + 2.4, z + s * 1.8, z + s * 3.6));
    p.add("galv", tube(V(x, g + 1.35, z + s * 3.6), V(x, g + 1.35, z + s * 4.3), 0.75, 18));
    p.add("dark", tube(V(x, g + 1.35, z + s * 4.3), V(x, g + 1.35, z + s * 4.36), 0.7, 18));
  }
  p.add("yellow", tube(V(x + 1.2, g + 0.6, z + 2.0), V(x + 1.2, g + 0.6, z + 4.5), 0.04, 6));
  // the takeaway auger back toward the pit
  p.add("galv", tube(V(x - 1.5, g + 0.9, z + 0.5), V(yardLane.pitX + 2, g + 0.3, leg.z + 1.5), 0.15, 8));
}

/** The overhead load-out bin straddling the truck lane, on four legs, its telescopic spout above the lane. */
function loadOut(p: SP) {
  const { x, z } = loadout, g = y0(x, z);
  for (const dx of [-2.6, 2.6]) for (const dz of [-4.2, 4.2]) {
    p.add("galvDark", box3(x + dx - 0.15, x + dx + 0.15, g, g + 7.4, z + dz - 0.15, z + dz + 0.15));
    p.add("concrete", box3(x + dx - 0.45, x + dx + 0.45, g - 0.1, g + 0.3, z + dz - 0.45, z + dz + 0.45));
  }
  for (const dz of [-4.2, 4.2]) p.add("galvDark", box3(x - 2.8, x + 2.8, g + 7.0, g + 7.4, z + dz - 0.15, z + dz + 0.15));
  for (const dx of [-2.6, 2.6]) p.add("galvDark", box3(x + dx - 0.15, x + dx + 0.15, g + 7.0, g + 7.4, z - 4.3, z + 4.3));
  p.add("galv", vcyl(x, z, g + 6.2, g + 7.6, 0.35, 16, 2.4)); // the hopper cone
  p.add("galv", vcyl(x, z, g + 7.6, g + 10.8, 2.4, 28));
  p.add("galv", vcyl(x, z, g + 10.8, g + 11.4, 2.45, 28, 0.4));
  p.add("galvDark", vcyl(x, z, g + 5.0, g + 6.2, 0.22, 12, 0.3)); // telescopic spout
  ladder(p, V(x + 2.6, g + 0.3, z - 4.5), V(x + 2.6, g + 11.2, z - 4.5), V(1, 0, 0), V(0, 0, -1));
}

function workshopAndShed(p: SP) {
  // the workshop: clad walls, the roller door, a door and windows, its concrete apron
  const w = workshop, wg = y0((w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2);
  p.add("concrete", slabM(w.x0 - 1, w.x1 + 1, wg - 0.2, wg + 0.08, w.z0 - 1, w.z1 + 7));
  building(p, w.x0, w.x1, w.z0, w.z1, wg + 0.08, 6.0, 2.2);
  p.add("galvDark", box3(w.x0 + 3, w.x0 + 9, wg + 0.08, wg + 5.2, w.z1 + 0.01, w.z1 + 0.06));
  for (let y = wg + 0.3; y < wg + 5.2; y += 0.22) p.add("dark", box3(w.x0 + 3, w.x0 + 9, y, y + 0.03, w.z1 + 0.06, w.z1 + 0.08));
  p.add("dark", box3(w.x0 + 11, w.x0 + 12.1, wg + 0.08, wg + 2.2, w.z1 + 0.01, w.z1 + 0.06));
  for (const wx of [w.x0 + 13.5, w.x0 + 16.5]) p.add("glass", box3(wx, wx + 2.2, wg + 2.0, wg + 3.2, w.z1 + 0.01, w.z1 + 0.05));
  p.add("galvDark", box3(w.x1 + 0.2, w.x1 + 1.4, wg + 0.08, wg + 1.4, w.z1 - 4, w.z1 - 2.6)); // compressor
  for (let k = 0; k < 4; k++) p.add(k % 2 ? "blue" : "red", vcyl(w.x1 + 0.6 + (k % 2) * 0.65, w.z1 - 1.6 - Math.floor(k / 2) * 0.65, wg + 0.08, wg + 0.95, 0.29, 14));
  // the machinery shed: a long open-fronted portal frame on a concrete floor
  const s = shed, sg = y0((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2);
  p.add("concrete", slabM(s.x0, s.x1, sg - 0.2, sg + 0.08, s.z0, s.z1 + 4));
  building(p, s.x0, s.x1, s.z0, s.z1, sg + 0.08, 6.5, 1.6, true);
  for (let x = s.x0 + 7.5; x < s.x1 - 1; x += 7.5) {
    p.add("frame", box3(x - 0.18, x + 0.18, sg + 0.08, sg + 6.5, s.z1 - 0.4, s.z1));
    p.add("frame", box3(x - 0.15, x + 0.15, sg + 6.2, sg + 6.5, s.z0, s.z1));
  }
  p.add("frame", box3(s.x0, s.x1, sg + 6.2, sg + 6.55, s.z1 - 0.4, s.z1)); // the eave beam over the open front
  // skylights in the roof
  for (let x = s.x0 + 4; x < s.x1 - 4; x += 7.5) {
    const sky = new THREE.BoxGeometry(1.2, 0.07, 5).rotateX(-0.145).translate(x, sg + 6.5 + 1.6 * 0.55 + 0.05, s.z1 - 3.4);
    p.add("poly", sky);
  }
}

/** The fuel station: a bunded double-walled diesel tank on saddles, the dispenser and its hose reel, bollards. */
function fuelStation(p: SP) {
  const { x, z } = fuel, g = y0(x, z);
  p.add("concrete", slabM(x - 4.6, x + 4.6, g - 0.2, g + 0.1, z - 2.4, z + 2.4));
  for (const dz of [-2.4, 2.25]) p.add("concrete", slabM(x - 4.6, x + 4.6, g + 0.1, g + 0.6, z + dz, z + dz + 0.15));
  for (const dx of [-4.6, 4.45]) p.add("concrete", slabM(x + dx, x + dx + 0.15, g + 0.1, g + 0.6, z - 2.4, z + 2.4));
  for (const dx of [-1.8, 1.8]) p.add("galvDark", box3(x + dx - 0.2, x + dx + 0.2, g + 0.1, g + 0.7, z - 0.9, z + 0.9));
  p.add("green", tube(V(x - 3.1, g + 1.85, z), V(x + 3.1, g + 1.85, z), 1.25, 24));
  for (const dx of [-3.1, 3.1]) p.add("green", new THREE.SphereGeometry(1.25, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.3, 1, 1).rotateZ(-Math.sign(dx) * Math.PI / 2).translate(x + dx, g + 1.85, z));
  p.add("yellow", box3(x - 3.0, x + 3.0, g + 1.75, g + 1.95, z - 1.27, z - 1.24)); // a band of hazard paint
  p.add("galvDark", tube(V(x - 1, g + 3.1, z), V(x - 1, g + 3.6, z), 0.08, 8)); // vent
  ladder(p, V(x + 2.4, g + 0.1, z + 1.35), V(x + 2.4, g + 3.2, z + 1.35), V(1, 0, 0), null);
  // the dispenser on its island, with the hose reel
  p.add("concrete", slabM(x + 5.2, x + 6.6, g - 0.1, g + 0.2, z - 0.8, z + 0.8));
  p.add("white", box3(x + 5.55, x + 6.25, g + 0.2, g + 1.9, z - 0.35, z + 0.35));
  p.add("red", box3(x + 5.54, x + 6.26, g + 1.5, g + 1.9, z - 0.36, z + 0.36));
  p.add("dark", new THREE.TorusGeometry(0.28, 0.05, 6, 16).translate(x + 5.9, g + 1.0, z + 0.4));
  for (const [dx, dz] of [[5.0, -1.1], [6.8, -1.1], [5.0, 1.1], [6.8, 1.1]]) p.add("yellow", vcyl(x + dx, z + dz, g, g + 1.1, 0.1, 10));
}

/** Tall yard lights: galvanised poles with LED flood heads aimed into the yard. */
function yardLights(p: SP) {
  for (const [x, z, aim] of yardPlan.lights) {
    const g = y0(x, z);
    p.add("galv", vcyl(x, z, g, g + 12, 0.14, 10, 0.09));
    p.add("concrete", vcyl(x, z, g - 0.2, g + 0.5, 0.4, 12));
    for (const dx of [-0.5, 0.5]) {
      p.add("galvDark", box3(x + dx - 0.3, x + dx + 0.3, g + 11.6, g + 12.0, z + aim * 0.1 - 0.25, z + aim * 0.1 + 0.25));
      p.add("lamp", box3(x + dx - 0.27, x + dx + 0.27, g + 11.58, g + 11.62, z + aim * 0.1 - 0.22, z + aim * 0.1 + 0.22));
    }
  }
}

/** The power: from the greenhouse's transformer pole along the east track, along the yard's south side, and down the farm road to the pump station. */
export const supply: Pt[] = [
  [65, -40],
  [90.5, -47],
  [90.5, -143],
  [330, -143],
  [347, -134],
  [347, 102],
  [351, 107],
];

/**
 * Getting the grain back out: each bin's unload auger runs from its centre sump out through the
 * wall into the collector, a closed drag conveyor along the bins' south side, which carries it
 * to the boot of the leg (to go up again to the load-out or another bin).
 */
function unloadSystem(p: SP) {
  const cz = yardPlan.collectorZ, g = y0(leg.x, cz);
  const xa = bins[0].x - 1.5, xb = bins[3].x + 1.5;
  // the drag conveyor on its low stands, the lid's lip, the drive and its motor at the east end
  p.add("galv", box3(xa, xb, g + 0.18, g + 0.58, cz - 0.27, cz + 0.27));
  p.add("galvDark", box3(xa, xb, g + 0.58, g + 0.62, cz - 0.3, cz + 0.3));
  for (let x = xa + 0.8; x < xb; x += 2.6) p.add("galvDark", box3(x - 0.05, x + 0.05, g, g + 0.18, cz - 0.32, cz + 0.32));
  p.add("dark", box3(xb, xb + 0.35, g + 0.12, g + 0.72, cz - 0.38, cz + 0.38));
  p.add("blue", tube(V(xb + 0.35, g + 0.45, cz - 0.15), V(xb + 1.05, g + 0.45, cz - 0.15), 0.19, 14));
  p.add("galvDark", box3(xa - 0.3, xa, g + 0.12, g + 0.68, cz - 0.34, cz + 0.34)); // tail end
  // its discharge: a chute down into the boot at the leg's foot
  p.add("galv", box3(leg.x - 0.32, leg.x + 0.32, g + 0.1, g + 0.5, cz + 0.27, leg.z - 0.62));
  p.add("galvDark", box3(leg.x - 0.62, leg.x + 0.62, g - 0.05, g + 1.05, leg.z - 0.92, leg.z + 0.62));
  // each bin's unload: the sump door's flange on the wall, the auger out to the trough, its power head beside the drop
  for (const b of bins) {
    const bg = y0(b.x, b.z), w = b.z + binR;
    p.add("galvDark", box3(b.x - 0.3, b.x + 0.3, bg + 0.3, bg + 0.9, w - 0.05, w + 0.1));
    p.add("galv", tube(V(b.x, bg + 0.6, w), V(b.x, g + 0.82, cz - 0.05), 0.14, 10));
    p.add("galvDark", box3(b.x - 0.24, b.x + 0.24, g + 0.6, g + 1.0, cz - 0.3, cz + 0.12));
    p.add("dark", box3(b.x + 0.24, b.x + 0.56, g + 0.62, g + 0.98, cz - 0.42, cz - 0.08));
    p.add("blue", tube(V(b.x + 0.56, g + 0.8, cz - 0.25), V(b.x + 1.15, g + 0.8, cz - 0.25), 0.15, 12));
    p.add("galvDark", box3(b.x - 0.08, b.x + 0.08, bg, bg + 0.48, w + 1.0, w + 1.16)); // a stand under the auger
  }
}

/** The pit's dust cyclone: aspiration duct down a shed post from the pit's hood, the cyclone on its legs, the fan, the dust bin under the airlock. */
function dustCyclone(p: SP) {
  const { x, z } = yardPlan.cyclone, g = y0(x, z);
  p.add("concrete", slabM(x - 1.6, x + 1.6, g - 0.2, g + 0.15, z - 1.6, z + 1.6));
  for (const dx of [-0.75, 0.75]) for (const dz of [-0.75, 0.75]) p.add("galvDark", box3(x + dx - 0.07, x + dx + 0.07, g + 0.15, g + 4.6, z + dz - 0.07, z + dz + 0.07));
  for (const y of [g + 1.9, g + 4.4]) for (const s of [-1, 1]) {
    p.add("galvDark", box3(x - 0.8, x + 0.8, y, y + 0.08, z + s * 0.75 - 0.05, z + s * 0.75 + 0.05));
    p.add("galvDark", box3(x + s * 0.75 - 0.05, x + s * 0.75 + 0.05, y, y + 0.08, z - 0.8, z + 0.8));
  }
  p.add("galv", vcyl(x, z, g + 2.3, g + 4.4, 0.16, 24, 0.82)); // the cone
  p.add("galv", vcyl(x, z, g + 4.4, g + 6.3, 0.82, 24));
  p.add("galv", vcyl(x, z, g + 6.3, g + 6.5, 0.84, 24, 0.36));
  p.add("dark", box3(x - 0.22, x + 0.22, g + 1.8, g + 2.3, z - 0.22, z + 0.22)); // rotary airlock
  p.add("blue", tube(V(x + 0.22, g + 2.05, z), V(x + 0.62, g + 2.05, z), 0.1, 10));
  p.add("dark", vcyl(x, z, g + 0.15, g + 1.55, 0.42, 16)); // the dust bin
  p.add("galv", tube(V(x, g + 1.55, z), V(x, g + 1.8, z), 0.12, 10));
  // the fan on top, its motor, the short exhaust stack
  p.add("galv", tube(V(x, g + 6.5, z), V(x, g + 7.0, z), 0.32, 14));
  p.add("galv", tube(V(x - 0.45, g + 7.35, z), V(x + 0.45, g + 7.35, z), 0.48, 20));
  p.add("blue", tube(V(x + 0.45, g + 7.35, z), V(x + 1.05, g + 7.35, z), 0.22, 14));
  p.add("galv", tube(V(x - 0.1, g + 7.8, z), V(x - 0.1, g + 9.2, z), 0.26, 14));
  // the aspiration duct: tangential inlet, across to the shed, down its post to the pit
  const px = yardLane.pitX + 6.5 + 0.35, pz = yardLane.z + 4.6 + 0.05;
  // (under the shed roof's low edge)
  p.add("galv", box3(x - 1.3, x - 0.72, g + 4.95, g + 5.45, z + 0.3, z + 0.82));
  const duct = [V(x - 1.3, g + 5.2, z + 0.56), V(px, g + 5.2, z + 0.56), V(px, g + 5.2, pz), V(px, g + 0.2, pz)];
  for (let i = 0; i < duct.length - 1; i++) p.add("galv", tube(duct[i], duct[i + 1], 0.2, 12));
  for (const q of duct.slice(1, 3)) p.add("galv", new THREE.SphereGeometry(0.2, 12, 8).translate(q.x, q.y, q.z));
  p.add("galvDark", box3(px - 0.08, px + 0.08, g, g + 5.0, z + 0.3, z + 0.42)); // the duct's support post
}

/** The farm office: a clad single-storey building facing the yard, its windows and canopied door, air conditioners, the rooftop water tank on its stand. */
function farmOffice(p: SP) {
  const { x0, x1, z0, z1 } = yardPlan.office, g = y0((x0 + x1) / 2, (z0 + z1) / 2), f = g + 0.25;
  p.add("concrete", slabM(x0 - 0.5, x1 + 0.5, g - 0.2, f, z0 - 0.5, z1 + 1.8));
  building(p, x0, x1, z0, z1, f, 3.1, 1.2);
  // the front: four windows with white frames and sills, the door under its canopy, two steps
  for (const wx of [x0 + 1.0, x0 + 3.4, x0 + 8.4, x0 + 10.6]) {
    p.add("white", box3(wx - 0.08, wx + 1.68, f + 0.95, f + 2.25, z1, z1 + 0.04));
    p.add("glass", box3(wx, wx + 1.6, f + 1.02, f + 2.18, z1 + 0.04, z1 + 0.07));
    p.add("white", box3(wx - 0.12, wx + 1.72, f + 0.9, f + 0.96, z1, z1 + 0.16));
    p.add("dark", box3(wx + 0.78, wx + 0.82, f + 1.02, f + 2.18, z1 + 0.07, z1 + 0.09));
  }
  const dx = x0 + 6.0;
  p.add("white", box3(dx - 0.1, dx + 1.2, f, f + 2.35, z1, z1 + 0.04));
  p.add("dark", box3(dx, dx + 1.1, f, f + 2.25, z1 + 0.04, z1 + 0.07));
  p.add("galv", box3(dx + 0.9, dx + 1.02, f + 1.0, f + 1.06, z1 + 0.07, z1 + 0.12));
  p.add("roof", slabM(dx - 0.7, dx + 1.8, f + 2.6, f + 2.7, z1, z1 + 1.5));
  for (const cx of [dx - 0.6, dx + 1.7]) p.add("galvDark", vcyl(cx, z1 + 1.4, f, f + 2.6, 0.05, 8));
  for (const [y, d] of [[g + 0.08, 2.1], [g + 0.16, 1.9]] as const) p.add("concrete", slabM(dx - 0.4, dx + 1.5, g - 0.1, y, z1 + 1.8, z1 + d + 0.3));
  // air conditioners on the west wall, their pipes; the water tank on its stand by the east end
  for (const az of [z0 + 2, z0 + 5.5]) {
    p.add("white", box3(x0 - 0.75, x0 - 0.05, f + 0.4, f + 1.15, az - 0.45, az + 0.45));
    p.add("galvDark", tube(V(x0 - 0.75, f + 0.78, az), V(x0 - 0.79, f + 0.78, az), 0.27, 16));
    p.add("dark", tube(V(x0 - 0.1, f + 1.1, az), V(x0 - 0.1, f + 2.6, az), 0.025, 6));
  }
  const tx = x1 + 1.6, tz = z0 + 2.2;
  for (const sx of [-0.55, 0.55]) for (const sz of [-0.55, 0.55]) p.add("galvDark", box3(tx + sx - 0.05, tx + sx + 0.05, f, f + 3.0, tz + sz - 0.05, tz + sz + 0.05));
  p.add("galvDark", box3(tx - 0.65, tx + 0.65, f + 3.0, f + 3.08, tz - 0.65, tz + 0.65));
  p.add("white", vcyl(tx, tz, f + 3.08, f + 4.4, 0.6, 20));
  p.add("white", vcyl(tx, tz, f + 4.4, f + 4.55, 0.6, 20, 0.25));
  p.add("dark", tube(V(tx, f + 3.08, tz), V(tx, f + 0.3, tz), 0.03, 6));
  // the parking: concrete wheel stops at the head of each bay
  const k = yardPlan.parking, pg = y0((k.x0 + k.x1) / 2, (k.z0 + k.z1) / 2);
  for (const bx of [k.x0 + 2.2, k.x0 + 5.8, k.x0 + 9.4]) p.add("concrete", slabM(bx - 0.9, bx + 0.9, pg - 0.05, pg + 0.13, k.z0 + 0.8, k.z0 + 1.05));
}

function buildStatic() {
  const p = new Parts<SiteFinish>();
  bins.forEach((b, i) => bin(p, b, i));
  elevatorLeg(p);
  pitShed(p);
  weighbridge(p);
  towerDryer(p);
  loadOut(p);
  workshopAndShed(p);
  fuelStation(p);
  yardLights(p);
  unloadSystem(p);
  dustCyclone(p);
  farmOffice(p);
  // the implements, parked: the sprayer, the air seeder and the harrow in the shed's bays, the corn header by it
  const f = new Parts<Finish>();
  const place = (q: Parts<Finish>, x: number, z: number, yaw: number) => {
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y0(x, z) + 0.08, z);
    f.with(m, (sub) => {
      for (const [k, g] of q.build()) sub.add(k, g);
    });
  };
  place(sprayer(), shed.x0 + 6, shed.z0 + 11, -Math.PI / 2);
  place(airSeeder(), shed.x0 + 22, shed.z0 + 10, -Math.PI / 2);
  place(discHarrow(), shed.x0 + 41, shed.z0 + 11, -Math.PI / 2);
  place(cornHeaderOnTrailer(), headerTrailer.x, headerTrailer.z, 0);
  return { site: p.build(), fleet: f.build() };
}

/** Which pole on the supply line carries the yard's transformer (the one nearest the leg). */
const yardTx = (() => {
  const places = polePlaces(supply);
  let best = 0;
  places.forEach((q, i) => Math.hypot(q.p.x - leg.x, q.p.z - (-143)) < Math.hypot(places[best].p.x - leg.x, places[best].p.z + 143) && (best = i));
  return best;
})();

export function GrainYard() {
  const { site, fleet } = useMemo(buildStatic, []);
  const sm = siteMaterials();
  const fm = fleetMaterials();
  const fan = useMemo(() => {
    const parts = [plain(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 20).rotateX(Math.PI / 2))];
    for (let k = 0; k < 6; k++) parts.push(plain(new THREE.BoxGeometry(0.08, 0.38, 0.05).translate(0, 0.19, 0.03).rotateZ((k / 6) * Math.PI * 2)));
    parts.push(plain(new THREE.ConeGeometry(0.12, 0.18, 12).rotateX(Math.PI / 2).translate(0, 0, 0.1)));
    return mergeGeometries(parts);
  }, []);
  const fans = useRef<(THREE.Mesh | null)[]>([]);
  useLayoutEffect(() => refreshShadows(), []);
  useFrame((_, delta) => fans.current.forEach((m, i) => m && (m.rotation.z += Math.min(delta, 0.1) * (11 + i))));

  return (
    <group name="grain-yard">
      {[...site].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} castShadow receiveShadow />
      ))}
      {[...fleet].map(([k, g]) => (
        <mesh key={"f" + k} geometry={g} material={fm[k]} castShadow receiveShadow />
      ))}
      {fanSpots.map((f, i) => (
        <mesh key={i} ref={(m) => void (fans.current[i] = m)} geometry={fan} material={sm.galvDark} position={f.p} rotation={[0, -Math.atan2(f.d.z, f.d.x) + Math.PI / 2, 0, "YXZ"]} />
      ))}
      <UtilityPoles line={supply} transformers={[yardTx, -1]} skipFirst />
    </group>
  );
}
