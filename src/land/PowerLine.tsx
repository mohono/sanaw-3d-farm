import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { refreshShadows } from "../perf";
import * as THREE from "three";
import { groundAt, heightAt } from "./terrain";
import type { Pt } from "./layout";
import { tex } from "./textures";
import { wireMaterial, wireObject } from "../kit/wires";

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
    return { members, strings, wires: wireObject(wires, wireMaterial({ color: "#33373a", width: 1.3, opacity: 0.9, near: 220, far: 1300, min: 0.22 })) };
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
      <primitive object={wires} />
    </group>
  );
}

// ── wooden utility poles: the estate's own network (see src/estate/Power.tsx) ──────────

/**
 * Where the poles stand along a line: one at every corner and at the end, and evenly between,
 * about `every` metres apart. Each is turned across the line (at a corner, across the bisector,
 * so the three wires don't cross).
 */
export function polePlaces(line: Pt[], every = 44) {
  const out: { p: THREE.Vector3; heading: number }[] = [];
  const dirAt = (i: number) => {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], l = Math.hypot(bx - ax, bz - az);
    return [(bx - ax) / l, (bz - az) / l];
  };
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / every));
    const [dx, dz] = dirAt(i);
    for (let k = 0; k < n; k++) {
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
      let [hx, hz] = [dx, dz];
      if (k === 0 && i > 0) {
        const [px, pz] = dirAt(i - 1);
        [hx, hz] = [px + dx, pz + dz];
      }
      out.push({ p: V(x, groundAt(x, z), z), heading: Math.atan2(hx, hz) });
    }
  }
  const [ex, ez] = line[line.length - 1], [dx, dz] = dirAt(line.length - 2);
  out.push({ p: V(ex, groundAt(ex, ez), ez), heading: Math.atan2(dx, dz) });
  return out;
}

/** One pole line: its points, which poles carry a transformer (the pole nearest each given point), and whether its first pole belongs to the line it is taken off. */
export type PoleLine = { line: Pt[]; transformers?: Pt[]; skipFirst?: boolean };

const POLE_H = 9.5;

/**
 * Wooden poles carrying three wires along every given line, all of them merged: the poles and
 * cross-arms are one mesh, the insulators another, the pole-mounted transformers a third, and all
 * the wires one line object.
 */
export function PoleLines({ lines, every = 44 }: { lines: PoleLine[]; every?: number }) {
  const { wood, insulators, tanks, wires } = useMemo(() => {
    const w: THREE.BufferGeometry[] = [], ins: THREE.BufferGeometry[] = [], tx: THREE.BufferGeometry[] = [];
    const spans: THREE.Vector3[][] = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), one = V(1, 1, 1);
    const put = (list: THREE.BufferGeometry[], g: THREE.BufferGeometry) => list.push(g.applyMatrix4(m));
    for (const { line, transformers = [], skipFirst = false } of lines) {
      const places = polePlaces(line, every);
      const withTx = new Set(transformers.map(([x, z]) => places.reduce((b, pl, i) => (Math.hypot(pl.p.x - x, pl.p.z - z) < Math.hypot(places[b].p.x - x, places[b].p.z - z) ? i : b), 0)));
      places.forEach(({ p, heading }, i) => {
        if (skipFirst && i === 0) return;
        m.compose(p, q.setFromAxisAngle(up, heading), one);
        put(w, new THREE.CylinderGeometry(0.12, 0.16, POLE_H, 10).translate(0, POLE_H / 2, 0));
        put(w, new THREE.BoxGeometry(2.3, 0.12, 0.11).translate(0, POLE_H - 0.55, 0)); // the cross-arm, across the line
        for (const x of [-0.95, 0, 0.95]) put(ins, new THREE.CylinderGeometry(0.05, 0.07, 0.16, 8).translate(x, POLE_H - 0.42, 0));
        if (withTx.has(i)) put(tx, new THREE.CylinderGeometry(0.36, 0.36, 1.1, 14).translate(0, POLE_H - 3, 0.42));
      });
      const tips = places.map(({ p, heading }) => [-0.95, 0, 0.95].map((o) => V(p.x + Math.cos(heading) * o, p.y + POLE_H - 0.35, p.z - Math.sin(heading) * o)));
      for (let i = 0; i < tips.length - 1; i++) for (let k = 0; k < 3; k++) spans.push(sagging(tips[i][k], tips[i + 1][k], 0.7, 12));
    }
    const merge = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => (g.deleteAttribute("uv"), g)));
    return {
      wood: mergeGeometries(w.map((g) => g.toNonIndexed())),
      insulators: merge(ins),
      tanks: tx.length ? merge(tx) : null,
      wires: wireObject(spans, wireMaterial({ color: "#2f3134", width: 1, opacity: 0.8 })),
    };
  }, [lines, every]);
  const mats = useMemo(() => {
    const map = tex("bark_brown_02", "diff").clone();
    map.repeat.set(1, 6);
    map.needsUpdate = true;
    return {
      wood: new THREE.MeshStandardMaterial({ map, normalMap: tex("bark_brown_02", "nor_gl"), color: "#a39a8c", roughness: 0.95 }),
      porcelain: new THREE.MeshStandardMaterial({ color: "#d9d6cc", roughness: 0.3 }),
      tank: new THREE.MeshStandardMaterial({ color: "#7d858a", metalness: 0.4, roughness: 0.55 }),
    };
  }, []);
  useEffect(() => refreshShadows(), []);
  return (
    <group name="pole-lines">
      <mesh geometry={wood} material={mats.wood} castShadow />
      <mesh geometry={insulators} material={mats.porcelain} />
      {tanks && <mesh geometry={tanks} material={mats.tank} castShadow />}
      <primitive object={wires} />
    </group>
  );
}

export function PowerLine() {
  return (
    <group>
      <Pylons />
    </group>
  );
}
