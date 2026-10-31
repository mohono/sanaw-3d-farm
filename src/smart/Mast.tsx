import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { gate, ladder, rail, slabM, vcyl, type SP } from "../kit/build";
import { farmClock } from "../kit/clock";
import { fenceMaterials, fenceStrips, securityFence } from "../kit/fence";
import { beam, box3, Parts, tube, V, type Pt } from "../kit/geo";
import { Lamps, type Lamp } from "../kit/scene";
import { siteMaterials, type SiteFinish } from "../kit/site";
import { groundAt } from "../land/terrain";
import { refreshShadows } from "../perf";
import { hq } from "../estate/layout";
import { mast } from "./layout";

// The estate's communications mast, on the HQ pad between the office and the garden: a 30 m tapering steel
// lattice in its own fenced compound, with a work platform, sector antennas, a link drum, a
// lightning rod and an aviation lamp. It carries no name and no sign on purpose: it is farm
// infrastructure, and says nothing about what SANAW's own devices use to talk.

const FOOT = 0.35;
/** The tower's half-width at y metres above the ground. */
const hwAt = (y: number) => mast.hwFoot + ((mast.hwTop - mast.hwFoot) * (y - FOOT)) / (mast.h - FOOT);

/** The tapering lattice: four legs, a ring and X bracing every bay, the steel drawn heavy enough to still read from the hero view. */
function tower(p: SP, x: number, z: number, g: number) {
  const bay = 2.5, n = Math.round((mast.h - FOOT) / bay);
  const corner = (y: number, i: number) => {
    const w = hwAt(y);
    return V(x + [-1, 1, 1, -1][i] * w, g + y, z + [-1, -1, 1, 1][i] * w);
  };
  for (let k = 0; k < n; k++) {
    const y0 = FOOT + k * bay, y1 = FOOT + (k + 1) * bay, leg = 0.26 - (0.12 * k) / n;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      p.add("galvDark", beam(corner(y0, i), corner(y1, i), leg));
      p.add("galvDark", beam(corner(y1, i), corner(y1, j), 0.11));
      p.add("galvDark", beam(corner(y0, i), corner(y1, j), 0.08), beam(corner(y0, j), corner(y1, i), 0.08));
    }
  }
}

function build() {
  const p = new Parts<SiteFinish>();
  const strips = fenceStrips();
  const { x, z, h, compound: Y } = mast;
  const g = groundAt(x, z), foot = hwAt(FOOT);

  // the pad, a concrete foot under each leg, and the path from the car park to the gate
  p.add("concrete", slabM(x - Y + 0.3, x + Y - 0.3, g - 0.3, g + 0.06, z - Y + 0.3, z + Y - 0.3));
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.add("concrete", slabM(x + dx * foot - 0.4, x + dx * foot + 0.4, g, g + 0.4, z + dz * foot - 0.4, z + dz * foot + 0.4));
  p.add("concrete", slabM(x - Y - 1.3, x - Y, g - 0.2, g + 0.04, z - 1.6, hq.parking.z0));

  tower(p, x, z, g);
  const py = g + h - 3.2, ph = hwAt(h - 3.2);
  // the ladder climbs inside the tower, through the platform's opening
  ladder(p, V(x - 0.25, g + 0.1, z), V(x - 0.25, py + 1, z), V(0, 0, 1), null);

  // the work platform
  const a = ph + 0.8;
  p.add("grate", box3(x - a, x + a, py - 0.05, py + 0.03, z - a, z - ph), box3(x - a, x + a, py - 0.05, py + 0.03, z + ph, z + a));
  p.add("grate", box3(x - a, x - ph, py - 0.05, py + 0.03, z - ph, z + ph), box3(x + ph, x + a, py - 0.05, py + 0.03, z - ph, z + ph));
  rail(p, [V(x - a, py, z - a), V(x + a, py, z - a), V(x + a, py, z + a), V(x - a, py, z + a), V(x - a, py, z - a)], 1.05, "galv");

  // three sector antennas above it, on short arms
  const ay = py + 1.9, aw = hwAt(ay - g);
  for (const [dx, dz] of [[1, 0], [0, 1], [0, -1]] as const) {
    const ax = x + dx * (aw + 0.55), az = z + dz * (aw + 0.55);
    for (const k of [-0.65, 0.65]) p.add("galvDark", tube(V(x + dx * aw, ay + k, z + dz * aw), V(ax, ay + k, az), 0.03, 6));
    const tx = dx ? 0.07 : 0.17, tz = dz ? 0.07 : 0.17;
    p.add("white", box3(ax - tx, ax + tx, ay - 1.1, ay + 1.1, az - tz, az + tz));
  }

  // a link drum lower down, its face a darker grey
  const dy = g + h - 8, dw = hwAt(h - 8);
  p.add("galvDark", tube(V(x + dw, dy, z), V(x + dw + 0.45, dy, z), 0.04, 6));
  p.add("white", new THREE.CylinderGeometry(0.42, 0.42, 0.34, 20).rotateZ(Math.PI / 2).translate(x + dw + 0.62, dy, z));
  p.add("galvDark", new THREE.CylinderGeometry(0.38, 0.38, 0.02, 20).rotateZ(Math.PI / 2).translate(x + dw + 0.8, dy, z));

  // the lightning rod
  p.add("galv", vcyl(x, z, g + h, g + h + 1.8, 0.012, 6, 0.03));

  // the plant cabinet at the foot, and the cable tray up the middle of the tower
  const cx = x + 3.1, cz = z + 3.1;
  p.add("white", box3(cx - 0.6, cx + 0.6, g + 0.06, g + 1.85, cz - 0.35, cz + 0.35));
  p.add("dark", box3(cx - 0.015, cx + 0.015, g + 0.12, g + 1.8, cz + 0.35, cz + 0.36));
  p.add("galv", new THREE.BoxGeometry(1.5, 0.04, 1).rotateX(0.14).translate(cx, g + 2, cz));
  p.add("dark", tube(V(cx - 0.3, g + 1.85, cz), V(x + 0.25, g + 2.6, z + 0.25), 0.03, 5));
  p.add("dark", tube(V(x + 0.25, g + 2.6, z + 0.25), V(x + 0.25, py, z + 0.25), 0.03, 5));

  // the compound's chain-link, with its gate on the west side, toward the office
  const loop: Pt[] = [[x - Y, z], [x - Y, z + Y], [x + Y, z + Y], [x + Y, z - Y], [x - Y, z - Y], [x - Y, z]];
  securityFence(p, strips, loop, [[[x - Y, z], 3.2]]);
  gate(p, V(x - Y, groundAt(x - Y, z), z - 1.6), 1.55, 0.1, 1.8);
  gate(p, V(x - Y, groundAt(x - Y, z), z + 1.6), 1.55, -0.1, 1.8);

  const lamp: Lamp = { at: [x, g + h + 0.15, z], color: "#ff2a18", size: 0.4, on: () => Math.floor(farmClock.t / 1.5) % 2 === 0 };
  return { parts: p.build(), strips, lamps: [lamp] };
}

export function Mast() {
  const { parts, strips, lamps } = useMemo(build, []);
  const sm = siteMaterials();
  const fm = fenceMaterials();
  useEffect(() => refreshShadows(), []);
  return (
    <group name="smart-mast">
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} castShadow receiveShadow />
      ))}
      {strips.chain.map((g, i) => (
        <mesh key={i} geometry={g} material={fm.chain} />
      ))}
      <Lamps list={lamps} />
    </group>
  );
}
