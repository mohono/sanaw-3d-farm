import * as THREE from "three";
import { realize } from "../real/realize";
import { beam, box3, drum, Parts, tube, V } from "../kit/geo";
import { lugTyre } from "../kit/running";
import type { Finish } from "../kit/livery";
import { ploughLand } from "./layout";
import { rowTractor } from "./tractorModel";

// A four-furrow fully mounted reversible plough on the row tractor's three-point hitch. Its beam
// runs back diagonally from the headstock, with a set of bodies below it and a mirrored set above:
// at each end of the field the tractor lifts it and turns the beam over on its long axis, so the
// other set throws the soil the same way across the field on the way back. Local frame: x forward,
// y up, z across (left is −z); the origin is on the turnover axis at the headstock.

const { furrows, furrowW } = ploughLand;
const STEP = 0.8; // along the beam, from one body to the next
const FIRST = 0.95; // the first body behind the headstock
const DEPTH = 1.0; // from the axis down to the share

export const ploughParts = {
  /** the headstock behind the tractor's rear axle (x), and the axis's height at work: the shares run 28 cm down */
  x: rowTractor.hitchX - 0.35,
  y: DEPTH - 0.28,
  /** how far the hitch raises it at the headland */
  lift: 0.62,
  gauge: { x: -3.75, z: 0.75, r: 0.33 },
};

/** How far behind the tractor's rear axle the first and the last body turn the soil. */
export const ploughReach = {
  first: -ploughParts.x + FIRST,
  last: -ploughParts.x + FIRST + STEP * (furrows - 1),
};

/** Where body i works, on the beam: x along the plough, z across its strip (the first on the right, the side the soil is thrown to). */
const bodyAt = (i: number) => ({ x: -FIRST - STEP * i, z: ((furrows - 1) / 2 - i) * furrowW });

/** A curved plate seen from both sides. */
function plate(p: Parts<Finish>, key: Finish, at: (u: number, v: number) => THREE.Vector3, nu = 4, nv = 3) {
  const pos: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const q = at(i / nu, j / nv);
      pos.push(q.x, q.y, q.z);
    }
  const front: number[] = [], back: number[] = [];
  const n = nu + 1;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      front.push(a, b, d, a, d, c);
      back.push(a, d, b, a, c, d);
    }
  for (const idx of [front, back]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    p.add(key, g);
  }
}

/** One plough body hung from the beam, below it (s = −1) or above it (s = 1): the leg, the share, the mouldboard twisting back over the furrow, the disc coulter ahead. */
function body(p: Parts<Finish>, i: number, s: number) {
  const { x, z } = bodyAt(i);
  p.add("chassis", beam(V(x - 0.02, 0, z), V(x - 0.14, s * (DEPTH - 0.14), z), 0.1, 0.06));
  p.add("steel", beam(V(x + 0.26, s * DEPTH, z - 0.18), V(x - 0.24, s * DEPTH, z + 0.14), 0.2, 0.035));
  plate(p, "steel", (u, v) => V(x + 0.12 - 0.92 * u * (1 - 0.25 * v), s * (DEPTH - 0.03 - 0.5 * v), z - 0.14 + 0.46 * u * u * (0.55 + 0.75 * v) + 0.1 * v));
  p.add("steel", drum(x + 0.5, s * (DEPTH - 0.28), z - 0.19, 0.25, 0.02, 14));
  p.add("chassis", beam(V(x + 0.5, s * (DEPTH - 0.28), z - 0.19), V(x + 0.2, 0, z), 0.05));
}

export function buildPlough() {
  return realize("plough", buildPloughBuilt());
}

function buildPloughBuilt() {
  // the part fixed to the hitch: the headstock, with the turnover ram on it and the top link forward to the tractor
  const fixed = new Parts<Finish>();
  fixed.add("chassis", box3(-0.1, 0.28, -0.42, 0.52, -0.3, 0.3));
  fixed.add("steel", tube(V(0.1, 0.52, 0.2), V(0.1, 0.1, -0.34), 0.05, 8));
  fixed.add("chassis", tube(V(0.28, 0.48, 0), V(0.42, 0.56, 0), 0.05, 8));

  // the part that turns over: the beam, its braces back to the axle, both sets of bodies
  const turning = new Parts<Finish>();
  const zOn = (x: number) => ((furrows - 1) / 2) * furrowW + ((x + FIRST) / STEP) * furrowW;
  const front = -0.3, rear = -FIRST - STEP * (furrows - 1) - 0.42;
  turning.add("paint", beam(V(front, 0, zOn(front)), V(rear, 0, zOn(rear)), 0.17, 0.2));
  turning.add("chassis", tube(V(-0.1, 0, 0), V(0.05, 0, 0), 0.13, 12));
  turning.add("paint", beam(V(-0.05, 0, 0), V(front, 0, zOn(front)), 0.11, 0.16));
  turning.add("paint", beam(V(-0.05, 0, 0), V(-1.5, 0, zOn(-1.5)), 0.11, 0.16));
  turning.add("accent", box3(rear - 0.03, rear + 0.32, -0.1, 0.1, zOn(rear) - 0.11, zOn(rear) + 0.25));
  for (let i = 0; i < furrows; i++) for (const s of [-1, 1]) body(turning, i, s);

  // the soil rolling off each mouldboard while it works, in the plough's frame at ground level
  const soil = new Parts<"soil">();
  for (let i = 0; i < furrows; i++) {
    const { x, z } = bodyAt(i);
    soil.add("soil", new THREE.SphereGeometry(1, 10, 6).scale(0.72, 0.17, 0.24).rotateY(0.3).translate(x - 0.36, 0.02, z + 0.2));
  }

  const { r } = ploughParts.gauge;
  return { fixed: fixed.build(), turning: turning.build(), gauge: lugTyre(r, 0.22, 14, 0.5), soil: soil.build().get("soil")! };
}
