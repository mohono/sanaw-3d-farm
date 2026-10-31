import { useLayoutEffect, useMemo, useRef } from "react";
import { Line } from "@react-three/drei";
import * as THREE from "three";
import { groundAt, heightAt } from "./terrain";
import { tracks, type Pt } from "./layout";
import { tex } from "./textures";

// ── high-voltage line: steel lattice pylons ────────────────────────────────────────────

/** Pylon positions along the line, in front of the shelter belt; three stand in the hero view. */
const pylonAt: Pt[] = Array.from({ length: 11 }, (_, i): Pt => {
  const x = -1270 + i * 265;
  return [x, -276 - x * 0.022];
});
/** Real towers of this type stand 50–60 m; ours is modelled at 41 m and scaled up. */
const TOWER_SCALE = 1.45;

type Seg = [THREE.Vector3, THREE.Vector3, number];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * One lattice tower in local space (the line runs along z, arms along x): four tapering
 * legs, horizontal rings and X-bracing on every face, two cross-arms and an earth-wire peak.
 * Returns its members and the five wire attachment points.
 */
function tower() {
  const segs: Seg[] = [];
  const legHalf = (y: number) => (y < 26 ? 4.2 - (y / 26) * 3.1 : 1.1 - ((y - 26) / 14) * 0.6);
  const levels = [0, 4.5, 8.5, 12, 15.5, 18.5, 21.5, 24, 26, 28.5, 31, 33.5, 36, 38.5];
  const corners = (y: number) => {
    const h = legHalf(y);
    return [V(-h, y, -h), V(h, y, -h), V(h, y, h), V(-h, y, h)];
  };
  for (let i = 0; i < levels.length - 1; i++) {
    const a = corners(levels[i]), b = corners(levels[i + 1]);
    for (let k = 0; k < 4; k++) {
      segs.push([a[k], b[k], 0.26 - i * 0.012]); // leg
      segs.push([b[k], b[(k + 1) % 4], 0.1]); // ring
      segs.push([a[k], b[(k + 1) % 4], 0.08]); // X bracing
      segs.push([a[(k + 1) % 4], b[k], 0.08]);
    }
  }
  // peak for the earth wire
  const top = corners(38.5);
  for (const c of top) segs.push([c, V(0, 41.5, 0), 0.12]);

  // cross-arms: a triangulated beam each side
  const arm = (y: number, reach: number) => {
    const h = legHalf(y);
    for (const s of [-1, 1]) {
      const root = [V(s * h, y, -h), V(s * h, y, h)];
      const tip = V(s * reach, y + 0.2, 0);
      const up = V(s * h, y + 2.4, 0);
      segs.push([root[0], tip, 0.12], [root[1], tip, 0.12], [up, tip, 0.1], [root[0], root[1], 0.08]);
      for (let t = 0.25; t < 1; t += 0.25) {
        const p = new THREE.Vector3().lerpVectors(V(s * h, y, 0), tip, t);
        const q = new THREE.Vector3().lerpVectors(up, tip, t);
        segs.push([p, q, 0.06]);
      }
    }
  };
  arm(24, 9.4);
  arm(31, 6.2);

  // insulator strings hang from the arm tips; conductors attach below them
  const attach: THREE.Vector3[] = [];
  const insulators: Seg[] = [];
  for (const [y, reach] of [
    [24, 9.1],
    [31, 6],
  ])
    for (const s of [-1, 1]) {
      insulators.push([V(s * reach, y, 0), V(s * reach, y - 2.6, 0), 0.22]);
      attach.push(V(s * reach, y - 2.7, 0));
    }
  attach.push(V(0, 41.5, 0));
  return { segs, insulators, attach };
}

function placeTower(i: number) {
  const [x, z] = pylonAt[i];
  const prev = pylonAt[Math.max(0, i - 1)], next = pylonAt[Math.min(pylonAt.length - 1, i + 1)];
  const along = Math.atan2(next[0] - prev[0], next[1] - prev[1]); // line heading
  return new THREE.Matrix4().compose(V(x, heightAt(x, z), z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), along), V(TOWER_SCALE, TOWER_SCALE, TOWER_SCALE));
}

function segMatrix(a: THREE.Vector3, b: THREE.Vector3, w: number, world: THREE.Matrix4) {
  const pa = a.clone().applyMatrix4(world), pb = b.clone().applyMatrix4(world);
  const dir = pb.clone().sub(pa);
  const len = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize());
  // members are drawn a little heavier than life so the lattice still reads from 500 m
  const t = Math.max(w * TOWER_SCALE * 1.6, 0.16);
  return new THREE.Matrix4().compose(pa.add(pb).multiplyScalar(0.5), q, V(t, len, t));
}

/** Points of a hanging wire between a and b (a catenary, close enough to a parabola at this sag). */
function sagging(a: THREE.Vector3, b: THREE.Vector3, sag: number, n = 24) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= sag * 4 * t * (1 - t);
    pts.push(p);
  }
  return pts;
}

function Pylons() {
  const steel = useRef<THREE.InstancedMesh>(null);
  const glass = useRef<THREE.InstancedMesh>(null);
  const { members, strings, wires } = useMemo(() => {
    const t = tower();
    const members: THREE.Matrix4[] = [];
    const strings: THREE.Matrix4[] = [];
    const ends: THREE.Vector3[][] = [];
    pylonAt.forEach((_, i) => {
      const w = placeTower(i);
      t.segs.forEach(([a, b, s]) => members.push(segMatrix(a, b, s, w)));
      t.insulators.forEach(([a, b, s]) => strings.push(segMatrix(a, b, s, w)));
      ends.push(t.attach.map((p) => p.clone().applyMatrix4(w)));
    });
    const wires: THREE.Vector3[][] = [];
    for (let i = 0; i < ends.length - 1; i++)
      for (let k = 0; k < ends[i].length; k++) wires.push(sagging(ends[i][k], ends[i + 1][k], k === 4 ? 8 : 12));
    return { members, strings, wires };
  }, []);

  useLayoutEffect(() => {
    for (const [ref, list] of [
      [steel, members],
      [glass, strings],
    ] as const) {
      const m = ref.current!;
      list.forEach((mx, i) => m.setMatrixAt(i, mx));
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [members, strings]);

  return (
    <group>
      <instancedMesh ref={steel} args={[undefined, undefined, members.length]} castShadow>
        <boxGeometry />
        <meshStandardMaterial color="#5f656b" metalness={0.5} roughness={0.55} />
      </instancedMesh>
      <instancedMesh ref={glass} args={[undefined, undefined, strings.length]}>
        <cylinderGeometry args={[0.5, 0.5, 1, 8]} />
        <meshStandardMaterial color="#5d6a70" roughness={0.3} metalness={0.2} />
      </instancedMesh>
      {wires.map((pts, i) => (
        <Line key={i} points={pts} color="#33373a" lineWidth={1.3} transparent opacity={0.9} />
      ))}
    </group>
  );
}

// ── local supply: wooden utility poles along the main road to the greenhouse ──────────

/** The supply to the greenhouse: along the main road's west verge, from behind the camera to its service house. */
const mainSupply: Pt[] = [
  [tracks.main[0][0] - 4.5, tracks.main[0][1]],
  [tracks.main[0][0] - 4.5, -34],
  [65, -40],
];

/** Where the poles stand along a line, about `every` metres apart (each turned along the line). */
export function polePlaces(line: Pt[], every = 44) {
  const out: { p: THREE.Vector3; heading: number }[] = [];
  let carry = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const heading = Math.atan2(bx - ax, bz - az);
    for (let d = carry; d < len; d += every) {
      const x = ax + ((bx - ax) * d) / len, z = az + ((bz - az) * d) / len;
      out.push({ p: V(x, groundAt(x, z), z), heading });
      carry = d + every - len;
    }
  }
  // always a pole at the very end, where the line is taken off
  const [ex, ez] = line[line.length - 1];
  if (Math.hypot(out[out.length - 1].p.x - ex, out[out.length - 1].p.z - ez) > 4) out.push({ p: V(ex, groundAt(ex, ez), ez), heading: out[out.length - 1].heading });
  return out;
}

/**
 * Wooden poles carrying three wires along a line; the poles listed in `transformers` (indices,
 * negative from the end) carry a pole-mounted transformer.
 */
export function UtilityPoles({ line = mainSupply, every = 44, transformers = [-1], skipFirst = false }: { line?: Pt[]; every?: number; transformers?: number[]; /** the line's first pole is someone else's (it only takes the wires from it) */ skipFirst?: boolean }) {
  const places = useMemo(() => polePlaces(line, every), [line, every]);
  const withTx = new Set(transformers.map((i) => (i < 0 ? places.length + i : i)));
  const wood = useMemo(() => {
    const map = tex("bark_brown_02", "diff").clone();
    map.repeat.set(1, 6);
    map.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map, normalMap: tex("bark_brown_02", "nor_gl"), color: "#a39a8c", roughness: 0.95 });
  }, []);
  const H = 9.5;
  const wires = useMemo(() => {
    const tips = places.map(({ p, heading }) => [-0.95, 0, 0.95].map((o) => V(p.x + Math.cos(heading) * o, p.y + H - 0.35, p.z - Math.sin(heading) * o)));
    const out: THREE.Vector3[][] = [];
    for (let i = 0; i < tips.length - 1; i++) for (let k = 0; k < 3; k++) out.push(sagging(tips[i][k], tips[i + 1][k], 0.7, 12));
    return out;
  }, [places]);

  return (
    <group>
      {places.map(({ p, heading }, i) => (
        <group key={i} position={p} rotation-y={heading} visible={!(skipFirst && i === 0)}>
          <mesh position-y={H / 2} material={wood} castShadow>
            <cylinderGeometry args={[0.12, 0.16, H, 10]} />
          </mesh>
          {/* cross-arm across the line, with three insulators */}
          <mesh position={[0, H - 0.55, 0]} material={wood} castShadow>
            <boxGeometry args={[2.3, 0.12, 0.11]} />
          </mesh>
          {[-0.95, 0, 0.95].map((x) => (
            <mesh key={x} position={[x, H - 0.42, 0]}>
              <cylinderGeometry args={[0.05, 0.07, 0.16, 8]} />
              <meshStandardMaterial color="#d9d6cc" roughness={0.3} />
            </mesh>
          ))}
          {/* the pole where the line is taken off carries the transformer */}
          {withTx.has(i) && (
            <mesh position={[0, H - 3, 0.42]} castShadow>
              <cylinderGeometry args={[0.36, 0.36, 1.1, 14]} />
              <meshStandardMaterial color="#7d858a" metalness={0.4} roughness={0.55} />
            </mesh>
          )}
        </group>
      ))}
      {wires.map((pts, i) => (
        <Line key={i} points={pts} color="#2f3134" lineWidth={1} transparent opacity={0.8} />
      ))}
    </group>
  );
}

export function PowerLine() {
  return (
    <group>
      <Pylons />
      <UtilityPoles />
    </group>
  );
}
