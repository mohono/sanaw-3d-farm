import * as THREE from "three";
import { groundAt } from "../land/terrain";
import { vcyl, type SP } from "./build";
import { box3, tube, V, type Pt } from "./geo";

// Small things every yard on the estate shares.

/** The estate's yard lamp, on at this hour: a 7 m galvanised post, a short arm, the lit head. `aim` is the way the arm reaches along z. */
export function lampPost(p: SP, x: number, z: number, y: number, aim = 1) {
  p.add("galv", vcyl(x, z, y, y + 7, 0.07, 8, 0.05));
  p.add("galv", tube(V(x, y + 7, z), V(x, y + 7, z + aim * 0.6), 0.03, 6));
  p.add("lamp", box3(x - 0.14, x + 0.14, y + 6.9, y + 7, z + (aim > 0 ? 0.35 : -0.75), z + (aim > 0 ? 0.75 : -0.35)));
}

/**
 * A soil-moisture station: a logger on a post with its small panel, and two probes in the root zone,
 * at 30 and 60 cm. They lie beside the post, or at `probesAt` with the cable run along the ground to it.
 */
export function soilStation(p: SP, x: number, z: number, probesAt?: Pt) {
  const g = groundAt(x, z);
  p.add("galv", vcyl(x, z, g, g + 1.8, 0.03, 6));
  p.add("white", box3(x - 0.14, x + 0.14, g + 1.05, g + 1.45, z - 0.06, z + 0.06));
  p.add("blue", new THREE.BoxGeometry(0.44, 0.02, 0.32).rotateX(-0.6).translate(x, g + 1.75, z + 0.08));
  p.add("dark", vcyl(x + 0.1, z + 0.02, g + 1.45, g + 1.85, 0.006, 4));
  const [px, pz] = probesAt ?? [x - 0.8, z], pg = groundAt(px, pz);
  p.add("white", vcyl(px, pz, pg - 0.1, pg + 0.1, 0.03, 8), vcyl(px, pz + 0.25, pg - 0.1, pg + 0.1, 0.03, 8));
  p.add("yellow", vcyl(px, pz, pg + 0.1, pg + 0.13, 0.035, 8), vcyl(px, pz + 0.25, pg + 0.1, pg + 0.13, 0.035, 8));
  if (probesAt) p.add("dark", tube(V(px, pg + 0.03, pz), V(x, g + 0.03, z), 0.008, 3), tube(V(x, g + 0.03, z), V(x, g + 1.05, z), 0.008, 3));
  else p.add("dark", tube(V(px, pg + 0.08, pz), V(x, g + 1.05, z), 0.005, 3), tube(V(px, pg + 0.08, pz + 0.25), V(x, g + 1.05, z), 0.005, 3));
}
