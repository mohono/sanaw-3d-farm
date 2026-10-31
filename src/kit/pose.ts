import { groundAt } from "../land/terrain";

/**
 * How a machine sits on the ground: its height, nose-up pitch and roll, from the drawn ground
 * under its four contact points (front pair `front` metres ahead of the origin, rear pair `rear`
 * metres behind, `half` metres either side). Heading is the direction of travel in world xz.
 */
export function groundPose(x: number, z: number, fx: number, fz: number, front: number, rear: number, half: number) {
  const lx = fz, lz = -fx; // left of travel
  const at = (a: number, s: number) => groundAt(x + fx * a + lx * s, z + fz * a + lz * s);
  const fl = at(front, half), fr = at(front, -half), rl = at(-rear, half), rr = at(-rear, -half);
  const y = (fl + fr + rl + rr) / 4;
  return {
    y,
    yaw: Math.atan2(-fz, fx),
    pitch: Math.atan2((fl + fr) / 2 - (rl + rr) / 2, front + rear),
    // the local frame's +z is the machine's right: positive roll lowers it
    roll: Math.atan2((fl + rl) / 2 - (fr + rr) / 2, half * 2),
  };
}
