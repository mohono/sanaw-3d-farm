import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { distToLine, road, roadPath, type Pt, type RoadPath } from "./layout";
import { groundAt } from "./terrain";
import { rng } from "./Wheat";
import { railway, road2, siding } from "./world";

// The railway to the west: a single line on a low ballast embankment, with a siding at the
// grain elevator and level crossings where the two roads cross it. Now and then a freight
// train (a diesel and a rake of covered grain hoppers) rumbles through, north or south.

const BED = 4.6; // ballast shoulder to shoulder
const GAUGE = 1.435;
/** Metres of track per repeat of the ballast-and-sleeper texture. */
const REPEAT = 6;

/** Height of the track bed: a low embankment, sinking flush with the road at level crossings. */
function bedAt(x: number, z: number) {
  const d = Math.min(distToLine(x, z, road), distToLine(x, z, road2));
  const t = Math.min(1, Math.max(0, (d - 7) / 22));
  return groundAt(x, z) + 0.05 + 0.55 * t * t * (3 - 2 * t);
}

function ballastTexture() {
  const W = 128, H = 168; // BED across, REPEAT along
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = rng(404);
  const m = W / BED;
  g.fillStyle = "#7b736a";
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 6000; i++) {
    const l = 80 + r() * 80;
    g.fillStyle = `rgba(${l},${l - 6},${l - 12},0.6)`;
    g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
  }
  // concrete sleepers every 0.6 m, 2.6 m long
  for (let k = 0; k < REPEAT / 0.6; k++) {
    g.fillStyle = "#a29e95";
    g.fillRect((BED / 2 - 1.3) * m, (k * 0.6 + 0.1) * (H / REPEAT), 2.6 * m, 0.26 * (H / REPEAT));
  }
  // the rails, for when the 3D ones are too thin to see
  g.fillStyle = "#4b4844";
  for (const s of [-1, 1]) g.fillRect((BED / 2 + (s * GAUGE) / 2 - 0.04) * m, 0, 0.09 * m, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Ballast embankment (top plus side slopes) and the two rails along one line. */
function trackGeometry(path: RoadPath) {
  const { pts, step } = path;
  const bed = { pos: [] as number[], uv: [] as number[], idx: [] as number[] };
  const rails = { pos: [] as number[], idx: [] as number[] };
  const across = [-BED / 2 - 1.6, -BED / 2, -BED / 4, 0, BED / 4, BED / 2, BED / 2 + 1.6];
  pts.forEach((p, i) => {
    const y = bedAt(p.x, p.z);
    across.forEach((o) => {
      const x = p.x - p.tz * o, z = p.z + p.tx * o;
      const side = Math.abs(o) > BED / 2;
      bed.pos.push(x, side ? groundAt(x, z) - 0.1 : y, z);
      bed.uv.push(Math.min(1, Math.max(0, (o + BED / 2) / BED)), (i * step) / REPEAT);
    });
    for (const s of [-1, 1])
      for (const o of [-0.04, 0.04]) {
        const off = (s * GAUGE) / 2 + o;
        rails.pos.push(p.x - p.tz * off, y + 0.2, p.z + p.tx * off);
      }
    if (i > 0) {
      const n = across.length;
      for (let k = 0; k < n - 1; k++) {
        const a = (i - 1) * n + k, b = i * n + k;
        bed.idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
      for (const r of [0, 2]) {
        const a = (i - 1) * 4 + r, b = i * 4 + r;
        rails.idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(bed.pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(bed.uv, 2));
  g.setIndex(bed.idx);
  g.computeVertexNormals();
  const rg = new THREE.BufferGeometry();
  rg.setAttribute("position", new THREE.Float32BufferAttribute(rails.pos, 3));
  rg.setIndex(rails.idx);
  rg.computeVertexNormals();
  return { bed: g, rails: rg };
}

/** Where a road crosses the line: a warning cross on a post at each corner of the crossing. */
function crossingSigns() {
  const { pts } = roadPath(railway);
  const parts: THREE.BufferGeometry[] = [];
  for (const line of [road, road2]) {
    let best = { d: Infinity, i: 0 };
    pts.forEach((p, i) => {
      const d = distToLine(p.x, p.z, line);
      if (d < best.d) best = { d, i };
    });
    const p = pts[best.i];
    for (const along of [-9, 9])
      for (const across of [-5.5, 5.5]) {
        if (Math.sign(along) !== Math.sign(across)) continue; // one on each approach, on the right
        const x = p.x + p.tx * along - p.tz * across, z = p.z + p.tz * along + p.tx * across;
        const y = groundAt(x, z);
        const yaw = Math.atan2(p.tx, p.tz);
        parts.push(new THREE.CylinderGeometry(0.06, 0.06, 3, 6).translate(x, y + 1.5, z));
        for (const a of [Math.PI / 4, -Math.PI / 4])
          parts.push(new THREE.BoxGeometry(1.2, 0.18, 0.03).rotateZ(a).rotateY(yaw).translate(x, y + 2.7, z));
      }
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

// ── the train ────────────────────────────────────────────────────────────────────────

type Car = { geo: THREE.BufferGeometry; length: number };

function colored(geo: THREE.BufferGeometry, color: string) {
  const g = (geo.index ? geo.toNonIndexed() : geo).deleteAttribute("uv");
  const c = new THREE.Color(color);
  const n = g.getAttribute("position").count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

/** Bogies and frame shared by every car (x along the car, origin at rail height, centre). */
function running(length: number) {
  const out: THREE.BufferGeometry[] = [colored(new THREE.BoxGeometry(length, 0.35, 2.7).translate(0, 1.05, 0), "#2a2a2a")];
  for (const x of [-length / 2 + 2.6, length / 2 - 2.6]) out.push(colored(new THREE.BoxGeometry(2.8, 0.75, 2.3).translate(x, 0.5, 0), "#1d1d1d"));
  return out;
}

function locomotive(): Car {
  const L = 21;
  const parts = [
    ...running(L),
    colored(new THREE.BoxGeometry(L - 6, 2.7, 2.7).translate(-1.2, 2.55, 0), "#9c3a28"), // long hood
    colored(new THREE.BoxGeometry(3.4, 3.4, 3.0).translate(L / 2 - 3.6, 2.9, 0), "#9c3a28"), // cab
    colored(new THREE.BoxGeometry(0.05, 0.9, 2.4).translate(L / 2 - 1.88, 3.6, 0), "#1c2226"), // windscreen
    colored(new THREE.BoxGeometry(L, 0.28, 3.02).translate(0, 1.4, 0), "#d3b13a"), // the yellow stripe along the frame
    colored(new THREE.BoxGeometry(1.4, 0.4, 1.0).translate(-3, 4.05, 0), "#4a4a4a"), // exhaust and radiator roof
  ];
  return { geo: mergeGeometries(parts), length: L };
}

function hopper(color: string): Car {
  const L = 15;
  const shape = new THREE.Shape(
    ([[-7.3, 4.3], [-7.0, 1.8], [-4.6, 1.15], [-2.4, 1.8], [2.4, 1.8], [4.6, 1.15], [7.0, 1.8], [7.3, 4.3]] as Pt[]).map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const body = new THREE.ExtrudeGeometry(shape, { depth: 3.0, bevelEnabled: false }).translate(0, 0, -1.5);
  const roof = new THREE.CylinderGeometry(1.5, 1.5, 14.4, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.3, 1).translate(0, 4.3, 0);
  return { geo: mergeGeometries([...running(L), colored(body, color), colored(roof, color)]), length: L };
}

const WAGONS = 16;
const GAP = 1.2;
/** Train speed, m/s (about 70 km/h). */
const SPEED = 19;

function Train() {
  const path = roadPath(railway);
  const cars = useMemo(() => {
    const r = rng(808);
    const hues = ["#a39f96", "#b2a78e", "#9b8f80", "#8f8b84", "#a8a29a"];
    return [locomotive(), ...Array.from({ length: WAGONS }, () => hopper(hues[Math.floor(r() * hues.length)]))];
  }, []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.15 }), []);
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const total = (path.pts.length - 1) * path.step;
  const length = cars.reduce((a, c) => a + c.length + GAP, 0);
  // a pass takes the train from one end of the line to the other; then a quiet spell
  const run = useRef({ dir: 1 as 1 | -1, head: total * 0.42, wait: 0 });

  const at = (s: number) => {
    const f = Math.min(path.pts.length - 1.001, Math.max(0, s / path.step));
    const i = Math.floor(f), t = f - i, a = path.pts[i], b = path.pts[i + 1];
    const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
    return new THREE.Vector3(x, bedAt(x, z) + 0.2, z);
  };

  // dev hook for scripted views: where the locomotive is
  if (import.meta.env.DEV) Object.assign(window, { __vf_train: () => refs.current[0] && { visible: refs.current[0].visible, ...refs.current[0].position } });

  useFrame((_, delta) => {
    const st = run.current;
    const dt = Math.min(delta, 0.1);
    if (st.wait > 0) {
      st.wait -= dt;
      if (st.wait <= 0) {
        st.dir = st.dir > 0 ? -1 : 1;
        st.head = st.dir > 0 ? 0 : total;
      }
      refs.current.forEach((m) => m && (m.visible = false));
      return;
    }
    st.head += st.dir * SPEED * dt;
    const tail = st.head - st.dir * length;
    if (tail > total || tail < 0) st.wait = 40 + Math.random() * 50;
    // each car rides on its two bogies, so it follows the curve and the grade
    let off = 0;
    cars.forEach((car, k) => {
      const m = refs.current[k];
      if (!m) return;
      const s = st.head - st.dir * (off + car.length / 2);
      off += car.length + GAP;
      const front = at(s + st.dir * car.length * 0.33), back = at(s - st.dir * car.length * 0.33);
      m.visible = s > 0 && s < total;
      m.position.copy(front).add(back).multiplyScalar(0.5);
      const dx = front.x - back.x, dz = front.z - back.z;
      m.rotation.set(0, Math.atan2(-dz, dx), Math.atan2(front.y - back.y, Math.hypot(dx, dz)), "YZX");
    });
  });

  return (
    <group>
      {cars.map((c, k) => (
        <mesh key={k} ref={(m) => void (refs.current[k] = m)} geometry={c.geo} material={material} receiveShadow />
      ))}
    </group>
  );
}

export function Railway() {
  const main = useMemo(() => trackGeometry(roadPath(railway)), []);
  const side = useMemo(() => trackGeometry(roadPath(siding)), []);
  const signs = useMemo(crossingSigns, []);
  const mats = useMemo(
    () => ({
      bed: new THREE.MeshStandardMaterial({ map: ballastTexture(), roughness: 0.95 }),
      rail: new THREE.MeshStandardMaterial({ color: "#8d8a86", metalness: 0.85, roughness: 0.35 }),
      sign: new THREE.MeshStandardMaterial({ color: "#e8e4dc", roughness: 0.6 }),
    }),
    [],
  );
  return (
    <group>
      {[main, side].map((t, i) => (
        <group key={i}>
          <mesh geometry={t.bed} material={mats.bed} receiveShadow />
          <mesh geometry={t.rails} material={mats.rail} />
        </group>
      ))}
      <mesh geometry={signs} material={mats.sign} />
      <Train />
    </group>
  );
}
