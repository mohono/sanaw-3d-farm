import { hoop, slabM, vcyl } from "../kit/build";
import { box3, tube, V } from "../kit/geo";
import * as THREE from "three";
import type { Builders } from "../kit/scene";
import { groundAt } from "../land/terrain";
import { frostFan } from "./layout";
import type { SignText } from "../kit/signs";
import { signBoard } from "../kit/signs";

// One frost fan, for late spring: on a still, cold night it pulls the warmer air down from the
// inversion over the block, with the sensor on its panel starting it. It has no work in July, so it
// stands by, blades parked, its one amber lamp on the panel showing it is armed and waiting.

const SIGN: SignText = { fa: "فن ضد یخ‌زدگی", en: "FROST FAN", faLines: ["در حالت آماده‌باش", "خطر: روشن شدن خودکار"], enLines: ["On standby", "Danger: starts automatically"] };

export function buildFrostFan({ p }: Builders, F = frostFan) {
  const { x, z, h, r } = F;
  const g = groundAt(x, z);
  p.add("concrete", slabM(x - 1.4, x + 1.4, g - 0.2, g + 0.2, z - 1.4, z + 1.4));
  // the tower, tapering, with climbing pegs and its diesel at the foot
  p.add("galv", vcyl(x, z, g + 0.2, g + h - 0.4, 0.16, 12, 0.1));
  for (let y = 1.8; y < h - 1; y += 0.42) p.add("galvDark", tube(V(x - 0.2, g + y, z), V(x + 0.2, g + y, z), 0.012, 4));
  p.add("green", box3(x + 0.3, x + 1.2, g + 0.2, g + 1.2, z - 0.55, z + 0.55));
  p.add("dark", box3(x + 0.4, x + 1.1, g + 1.2, g + 1.3, z - 0.45, z + 0.45));
  p.add("galv", tube(V(x + 0.7, g + 1.3, z - 0.3), V(x + 0.7, g + 2.2, z - 0.3), 0.04, 6));
  p.add("galvDark", tube(V(x + 0.3, g + 0.6, z), V(x, g + 0.6, z), 0.05, 6));
  p.add("green", new THREE.CylinderGeometry(0.34, 0.34, 1.1, 12).rotateX(Math.PI / 2).translate(x - 0.9, g + 0.6, z));
  // the gear head, and the two-blade rotor parked level, pitched slightly down
  const hy = g + h - 0.25;
  p.add("galvDark", new THREE.CylinderGeometry(0.22, 0.2, 0.5, 10).translate(x, hy - 0.15, z));
  p.add("galvDark", new THREE.CylinderGeometry(0.13, 0.17, 0.75, 10).rotateZ(Math.PI / 2 - 0.1).translate(x - 0.42, hy, z));
  const hub = V(x - 0.8, hy + 0.04, z);
  p.add("galv", vcyl(hub.x, hub.z, hub.y - 0.16, hub.y + 0.16, 0.1, 10));
  // blades run across z: wide at the root, tapering, parked level
  for (const s of [-1, 1]) {
    const blade = new THREE.CylinderGeometry(0.1, 0.22, r, 4, 1).scale(0.22, 1, 1).rotateX(s * (Math.PI / 2)).rotateZ(-0.1).translate(hub.x, hub.y, z + (s * r) / 2);
    p.add("white", blade);
  }
  p.add("galv", hoop(x, z, g + h - 0.9, 0.18, 0.08, 10));
  // the control panel on its own post
  p.add("galv", vcyl(x - 1.1, z + 1.1, g, g + 1.7, 0.04, 6));
  p.add("white", box3(x - 1.35, x - 0.85, g + 1, g + 1.6, z + 1.14, z + 1.3));
  return signBoard(p, x + 1.6, z + 1.6, Math.PI / 2, SIGN, 1.5, 1.1, 0.7);
}
export const FAN_LAMP = (F = frostFan): [number, number, number] => [F.x - 1.1, groundAt(F.x, F.z) + 1.45, F.z + 1.33];
