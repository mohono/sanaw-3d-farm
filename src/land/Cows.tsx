import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { inPolygon } from "./layout";
import { heightAt } from "./terrain";
import { rng } from "./Wheat";
import { pasture } from "./world";

// A small herd in the pasture behind the camera: mostly grazing, heads down, shuffling a step
// now and then; sometimes one lifts its head or ambles to a fresh patch. Simple low-poly cattle
// in the usual coats (black-and-white, brown, red, cream).

const HERD = 15;

type Coat = { base: string; patch?: string };
const coats: Coat[] = [
  { base: "#efeee9", patch: "#1d1c1b" },
  { base: "#efeee9", patch: "#1d1c1b" },
  { base: "#6b4128" },
  { base: "#8c4f2f", patch: "#efe9df" },
  { base: "#1f1d1c" },
  { base: "#d8cab0" },
];

function paint(geo: THREE.BufferGeometry, color: string) {
  const g = (geo.index ? geo.toNonIndexed() : geo).deleteAttribute("uv");
  const c = new THREE.Color(color);
  const n = g.getAttribute("position").count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

/** Body, legs, tail and udder, facing +x, standing on y = 0. */
function bodyGeometry(coat: Coat, r: () => number) {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
  const parts = [box(1.9, 0.85, 0.72, 0, 1.12, 0, coat.base), box(0.5, 0.7, 0.62, 0.95, 1.18, 0, coat.base)];
  for (const [x, z] of [[0.68, 0.24], [0.68, -0.24], [-0.7, 0.24], [-0.7, -0.24]]) parts.push(box(0.17, 0.82, 0.17, x, 0.41, z, coat.base), box(0.19, 0.1, 0.19, x, 0.05, z, "#2a2522"));
  parts.push(box(0.06, 0.75, 0.06, -0.97, 0.98, 0, coat.base), box(0.1, 0.18, 0.1, -0.97, 0.56, 0, "#2a2522"));
  if (coat.patch)
    for (let k = 0; k < 3; k++) {
      const side = r() < 0.5 ? -1 : 1;
      parts.push(box(0.35 + r() * 0.45, 0.3 + r() * 0.35, 0.02, -0.6 + r() * 1.2, 1.0 + r() * 0.35, side * 0.37, coat.patch));
      if (r() < 0.6) parts.push(box(0.3 + r() * 0.4, 0.02, 0.3 + r() * 0.3, -0.6 + r() * 1.1, 1.555, (r() - 0.5) * 0.3, coat.patch));
    }
  return mergeGeometries(parts);
}

/** The head on its neck, pivoting at the shoulders (origin), pointing along +x. */
function headGeometry(coat: Coat) {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
  return mergeGeometries([
    box(0.75, 0.36, 0.34, 0.38, 0, 0, coat.base), // neck
    box(0.42, 0.46, 0.3, 0.86, -0.02, 0, coat.patch && coat.base !== "#efeee9" ? coat.patch : coat.base),
    box(0.16, 0.24, 0.27, 1.1, -0.12, 0, "#3a2c28"), // muzzle
    box(0.06, 0.1, 0.56, 0.76, 0.16, 0, "#2a2522"), // ears
  ]);
}

type Cow = { x: number; z: number; heading: number; target: [number, number] | null; graze: number; next: number; phase: number };

export function Cows() {
  const r = useMemo(() => rng(919), []);
  const herd = useMemo(() => {
    const xs = pasture.map((p) => p[0]), zs = pasture.map((p) => p[1]);
    const mid: [number, number] = [-140, 290];
    return Array.from({ length: HERD }, (_, i) => {
      // loosely bunched, as a herd grazes
      const x = THREE.MathUtils.clamp(mid[0] + (r() - 0.5) * 120, Math.min(...xs) + 6, Math.max(...xs) - 6);
      const z = THREE.MathUtils.clamp(mid[1] + (r() - 0.5) * 150, Math.min(...zs) + 6, Math.max(...zs) - 6);
      const coat = coats[i % coats.length];
      return { cow: { x, z, heading: r() * Math.PI * 2, target: null, graze: 1, next: r() * 8, phase: r() * 10 } as Cow, body: bodyGeometry(coat, r), head: headGeometry(coat), scale: 0.92 + r() * 0.16 };
    });
  }, [r]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const heads = useRef<(THREE.Group | null)[]>([]);

  useFrame((s, delta) => {
    const t = s.clock.elapsedTime, dt = Math.min(delta, 0.1);
    herd.forEach(({ cow }, i) => {
      if (t > cow.next) {
        // decide what's next: graze on, look up, take a step, or wander to a fresh patch
        const roll = Math.random();
        if (roll < 0.15) {
          const tx = cow.x + (Math.random() - 0.5) * 50, tz = cow.z + (Math.random() - 0.5) * 50;
          if (inPolygon(tx, tz, pasture)) cow.target = [tx, tz];
        } else if (roll < 0.45) cow.target = [cow.x + Math.cos(cow.heading) * 1.2, cow.z - Math.sin(cow.heading) * 1.2];
        cow.graze = roll > 0.85 ? 0 : 1;
        cow.next = t + 4 + Math.random() * 10;
      }
      let walking = false;
      if (cow.target) {
        const dx = cow.target[0] - cow.x, dz = cow.target[1] - cow.z, d = Math.hypot(dx, dz);
        if (d < 0.3) cow.target = null;
        else {
          walking = true;
          const want = Math.atan2(-dz, dx);
          let turn = want - cow.heading;
          turn = Math.atan2(Math.sin(turn), Math.cos(turn));
          cow.heading += THREE.MathUtils.clamp(turn, -0.8 * dt, 0.8 * dt);
          if (Math.abs(turn) < 0.6) {
            cow.x += Math.cos(cow.heading) * 0.7 * dt;
            cow.z -= Math.sin(cow.heading) * 0.7 * dt;
          }
        }
      }
      const g = groups.current[i], h = heads.current[i];
      if (!g || !h) return;
      g.position.set(cow.x, heightAt(cow.x, cow.z), cow.z);
      g.rotation.y = cow.heading;
      // head down to graze (with a little cropping nod), up while walking or looking about
      const down = walking ? 0.25 : cow.graze ? 1.15 + Math.sin(t * 2.2 + cow.phase) * 0.06 : 0.1 + Math.sin(t * 0.7 + cow.phase) * 0.08;
      h.rotation.z = THREE.MathUtils.lerp(h.rotation.z, -down, 1 - Math.exp(-dt * 2));
      h.rotation.y = cow.graze ? 0 : Math.sin(t * 0.4 + cow.phase) * 0.35;
      g.position.y += walking ? Math.abs(Math.sin(t * 5 + cow.phase)) * 0.03 : 0;
    });
  });

  return (
    <group>
      {herd.map(({ body, head, scale }, i) => (
        <group key={i} ref={(g) => void (groups.current[i] = g)} scale={scale}>
          <mesh geometry={body} material={material} receiveShadow />
          <group ref={(g) => void (heads.current[i] = g)} position={[0.95, 1.3, 0]}>
            <mesh geometry={head} material={material} receiveShadow />
          </group>
        </group>
      ))}
    </group>
  );
}
