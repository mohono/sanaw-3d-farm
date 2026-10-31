import { useLayoutEffect, useMemo, useRef } from "react";
import { Line } from "@react-three/drei";
import * as THREE from "three";
import { fieldFront, greenhouseLot, orchard, tracks, type Pt } from "./layout";
import { pasture } from "./world";
import { heightAt } from "./terrain";
import { tex } from "./textures";
import { rng } from "./Wheat";

// Post-and-wire farm fences: weathered wooden posts every few metres with three
// sagging wire strands, enclosing the orchard, the greenhouse lot, the pasture and the foreground.

const POST_EVERY = 3.6;
const POST_H = 1.35;
const STRANDS = [0.42, 0.78, 1.14];

/** A ring 2 m outside a rectangle-ish polygon, closed. */
function ring(pts: Pt[], out = 2): Pt[] {
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  return [...pts, pts[0]].map(([x, z]) => [x + Math.sign(x - cx) * out, z + Math.sign(z - cz) * out]);
}

/** Gate openings, shared by the fence runs and the gates drawn in them. */
export const gates = {
  front: [tracks.main[2][0] + ((tracks.main[3][0] - tracks.main[2][0]) * (tracks.main[2][1] - (fieldFront + 4))) / (tracks.main[2][1] - tracks.main[3][1]), fieldFront + 4] as Pt,
  greenhouse: [2, -28] as Pt,
  orchard: [-128, -28] as Pt,
};

/** The fence runs, each a polyline; `gaps` cut gateways (and track crossings) out of it. */
function runs(): { pts: Pt[]; gaps: { at: Pt; w: number }[] }[] {
  const back = -198;
  return [
    // across the foreground, between the pasture strip and the land (and on along the front of the farm), with a gate on the main track
    { pts: [[-560, fieldFront + 4], [720, fieldFront + 4]], gaps: [{ at: gates.front, w: 9 }] },
    // around the orchard, gate onto the cross track
    { pts: ring(orchard), gaps: [{ at: gates.orchard, w: 6 }] },
    // around the greenhouse lot, gate where the main track arrives
    { pts: ring(greenhouseLot), gaps: [{ at: gates.greenhouse, w: 9 }] },
    // the cattle pasture behind the camera, its gate onto the main track
    { pts: ring(pasture), gaps: [{ at: [-10, 300], w: 5 }] },
    // the pasture behind the zones, then behind the farm's grain yard and pivot field, with openings where the tracks run out to the road
    {
      pts: [[-470, back + 10], [-250, back], [100, back - 4], [346, back - 4], [470, back + 15], [720, back + 15]],
      gaps: [
        { at: [tracks.west[1][0], back], w: 8 },
        { at: [tracks.east[1][0], back - 3], w: 8 },
        { at: [tracks.farm[0][0], back - 4], w: 8 },
      ],
    },
  ];
}

function postsAndWires() {
  const r = rng(61);
  const posts: THREE.Matrix4[] = [];
  const wires: THREE.Vector3[][] = [];
  for (const run of runs()) {
    // walk the run, dropping posts and collecting each continuous stretch of wire
    let stretch: { x: number; z: number; y: number }[] = [];
    const flush = () => {
      if (stretch.length > 1)
        for (const h of STRANDS) {
          const line: THREE.Vector3[] = [];
          stretch.forEach((p, i) => {
            line.push(new THREE.Vector3(p.x, p.y + h, p.z));
            const q = stretch[i + 1];
            if (q) line.push(new THREE.Vector3((p.x + q.x) / 2, (p.y + q.y) / 2 + h - 0.05, (p.z + q.z) / 2)); // sag
          });
          wires.push(line);
        }
      stretch = [];
    };
    for (let i = 0; i < run.pts.length - 1; i++) {
      const [ax, az] = run.pts[i], [bx, bz] = run.pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      for (let d = 0; d <= len; d += POST_EVERY) {
        const x = ax + ((bx - ax) * d) / len, z = az + ((bz - az) * d) / len;
        if (run.gaps.some((g) => Math.hypot(x - g.at[0], z - g.at[1]) < g.w / 2)) {
          flush();
          continue;
        }
        const y = heightAt(x, z);
        stretch.push({ x, z, y });
        const lean = new THREE.Euler((r() - 0.5) * 0.08, r() * Math.PI, (r() - 0.5) * 0.08);
        posts.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + POST_H / 2 - 0.05, z), new THREE.Quaternion().setFromEuler(lean), new THREE.Vector3(1, 0.92 + r() * 0.16, 1)));
      }
    }
    flush();
  }
  return { posts, wires };
}

/** A galvanised field gate, standing open at a gateway. */
function Gate({ at, heading, open }: { at: Pt; heading: number; open: number }) {
  const y = heightAt(at[0], at[1]);
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: "#9aa0a4", metalness: 0.6, roughness: 0.45 }), []);
  return (
    <group position={[at[0], y, at[1]]} rotation-y={heading}>
      <mesh position={[0, 0.7, 0]} material={steel} castShadow>
        <cylinderGeometry args={[0.07, 0.07, 1.4, 10]} />
      </mesh>
      <group rotation-y={open}>
        {[0.2, 0.5, 0.8, 1.1].map((h) => (
          <mesh key={h} position={[2, h, 0]} rotation-z={Math.PI / 2} material={steel} castShadow>
            <cylinderGeometry args={[0.025, 0.025, 4, 6]} />
          </mesh>
        ))}
        {[0.05, 2, 3.95].map((x) => (
          <mesh key={x} position={[x, 0.65, 0]} material={steel}>
            <cylinderGeometry args={[0.025, 0.025, 1.05, 6]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function Fences() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const { posts, wires } = useMemo(postsAndWires, []);
  const wood = useMemo(() => {
    const map = tex("bark_brown_02", "diff").clone();
    map.repeat.set(0.5, 1);
    map.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map, color: "#b3a896", roughness: 0.95 });
  }, []);
  useLayoutEffect(() => {
    const m = ref.current!;
    posts.forEach((mx, i) => m.setMatrixAt(i, mx));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [posts]);

  return (
    <group>
      <instancedMesh ref={ref} args={[undefined, undefined, posts.length]} material={wood} castShadow receiveShadow>
        <cylinderGeometry args={[0.065, 0.08, POST_H, 7]} />
      </instancedMesh>
      {wires.map((pts, i) => (
        <Line key={i} points={pts} color="#4a4a48" lineWidth={0.8} transparent opacity={0.75} />
      ))}
      <Gate at={[gates.greenhouse[0] + 4.5, gates.greenhouse[1]]} heading={Math.PI} open={-1.2} />
      <Gate at={[gates.front[0] + 4.5, gates.front[1]]} heading={Math.PI} open={0.9} />
      <Gate at={[gates.orchard[0] + 3, gates.orchard[1]]} heading={Math.PI} open={0.4} />
    </group>
  );
}
