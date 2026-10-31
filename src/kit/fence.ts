import * as THREE from "three";
import { posts, strainer, stripGeometry, vcyl, type SP } from "./build";
import { box3, tube, type Pt } from "./geo";
import { chainLinkTexture, wovenWireTexture } from "./site";

// The estate's two fences, one family everywhere it fences something:
//   field fence     the boundary: woven wire on green steel posts every 4 m, timber strainer
//                   assemblies at the ends, the corners and every hundred metres, a barbed strand on top
//   security fence  round what must be locked (the greenhouse, the grain yard, the solar plant):
//                   2.1 m chain-link on galvanised posts every 3 m with a top rail
// Posts, rails and strainers go into the caller's merged parts; the mesh panels come back as
// strips to draw with fenceMaterials().

/** A fence's mesh panels, to be drawn with the matching material. */
export type FenceStrips = { woven: THREE.BufferGeometry[]; chain: THREE.BufferGeometry[] };
export const fenceStrips = (): FenceStrips => ({ woven: [], chain: [] });

/** The boundary fence along `line`, open at `gaps` (centre, width). */
export function fieldFence(p: SP, strips: FenceStrips, line: Pt[], gaps: [Pt, number][] = []) {
  for (const run of posts(line, 4, gaps)) {
    const dir = (i: number, j: number) => run[j].clone().sub(run[i]).setY(0).normalize();
    run.forEach((q, i) => {
      const last = i === run.length - 1;
      // strainers at both ends, at every corner and every 25th post; plain posts between
      const corner = i > 0 && !last && dir(i - 1, i).dot(dir(i, i + 1)) < 0.95;
      if (i === 0) strainer(p, q, dir(0, 1));
      else if (last) strainer(p, q, dir(i, i - 1));
      else if (corner) {
        strainer(p, q, dir(i, i - 1));
        strainer(p, q, dir(i, i + 1));
      } else if (i % 25 === 0) strainer(p, q, dir(i, i + 1));
      else p.add("green", box3(q.x - 0.03, q.x + 0.03, q.y - 0.4, q.y + 1.35, q.z - 0.025, q.z + 0.025));
    });
    strips.woven.push(stripGeometry({ pts: run, h: 1.15 }));
    for (let i = 0; i < run.length - 1; i++) p.add("dark", tube(run[i].clone().setY(run[i].y + 1.32), run[i + 1].clone().setY(run[i + 1].y + 1.32), 0.005, 3));
  }
}

/** A security fence along `line`, open at `gaps`; returns its runs (the post positions), for gates. */
export function securityFence(p: SP, strips: FenceStrips, line: Pt[], gaps: [Pt, number][] = [], every = 3) {
  const runs = posts(line, every, gaps);
  for (const run of runs) {
    run.forEach((q, i) => p.add("galv", vcyl(q.x, q.z, q.y - 0.4, q.y + 2.15, i === 0 || i === run.length - 1 ? 0.06 : 0.04, 8)));
    for (let i = 0; i < run.length - 1; i++) p.add("galv", tube(run[i].clone().setY(run[i].y + 2.1), run[i + 1].clone().setY(run[i + 1].y + 2.1), 0.025, 6));
    strips.chain.push(stripGeometry({ pts: run, h: 2.05 }));
  }
  return runs;
}

let mats: { woven: THREE.MeshStandardMaterial; chain: THREE.MeshStandardMaterial } | null = null;
/** The two mesh materials, shared by every fence on the estate. */
export function fenceMaterials() {
  if (mats) return mats;
  const woven = wovenWireTexture();
  mats = {
    woven: new THREE.MeshStandardMaterial({ map: woven, alphaMap: woven, alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.55, color: "#c3c6c2" }),
    chain: new THREE.MeshStandardMaterial({ map: chainLinkTexture(), alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5, color: "#c9cdd0" }),
  };
  return mats;
}
