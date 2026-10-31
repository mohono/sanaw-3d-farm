import { vcyl, type SP } from "./build";
import { box3, tube, V } from "./geo";

// Small things every yard on the estate shares.

/** The estate's yard lamp, on at this hour: a 7 m galvanised post, a short arm, the lit head. `aim` is the way the arm reaches along z. */
export function lampPost(p: SP, x: number, z: number, y: number, aim = 1) {
  p.add("galv", vcyl(x, z, y, y + 7, 0.07, 8, 0.05));
  p.add("galv", tube(V(x, y + 7, z), V(x, y + 7, z + aim * 0.6), 0.03, 6));
  p.add("lamp", box3(x - 0.14, x + 0.14, y + 6.9, y + 7, z + (aim > 0 ? 0.35 : -0.75), z + (aim > 0 ? 0.75 : -0.35)));
}
