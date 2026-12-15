import { expansion, dairy, passage } from "../animal/layout";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Pt } from "./layout";
import { pasture } from "./world";
import { groundAt, heightAt } from "./terrain";
import { tex } from "./textures";
import { rng } from "./Wheat";
import { wireMaterial, wireObject } from "../kit/wires";

// Post-and-wire farm fences: weathered wooden posts every few metres with three sagging wire
// strands around the grazing area.

const POST_EVERY = 3.6;
const POST_H = 1.35;
const STRANDS = [0.42, 0.78, 1.14];

/** A ring 2 m outside a rectangle-ish polygon, closed. */
function ring(pts: Pt[], out = 2): Pt[] {
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  return [...pts, pts[0]].map(([x, z]) => [x + Math.sign(x - cx) * out, z + Math.sign(z - cz) * out]);
}

/** The pasture's gateway, onto the dairy passage or the original southern verge. */
const pastureGate: Pt = expansion ? [passage, dairy.z0] : [-120, 472];

/** The fence runs, each a polyline; `gaps` cut gateways out of it. (The estate's own fences are in src/estate.) */
function runs(): { pts: Pt[]; gaps: { at: Pt; w: number }[] }[] {
  const gaps = [{ at: pastureGate, w: expansion ? 8 : 5 }];
  return [{ pts: ring(pasture), gaps }];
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
        const y = expansion ? groundAt(x, z) : heightAt(x, z);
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
  const { posts, wires: strands } = useMemo(postsAndWires, []);
  const wires = useMemo(() => wireObject(strands, wireMaterial({ color: "#4a4a48", width: 0.8, opacity: 0.75, near: 60, far: 400, min: 0.1 })), [strands]);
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
      <primitive object={wires} />
      {!expansion && <Gate at={[pastureGate[0] + 2.5, pastureGate[1]]} heading={Math.PI} open={0.3} />}
    </group>
  );
}
