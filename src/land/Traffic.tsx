import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { road, roadPath, type Pt } from "./layout";
import { roadSurfaceAt } from "./terrain";

// Light traffic on the country road: a car now and then, a pickup, a van, a delivery truck,
// a grain truck, and once in a while a tractor that holds everyone up. Vehicles are built
// from extruded side profiles and boxes; each one drives its own lane, keeps its distance
// from the one ahead, and leaves the road beyond the haze at either end.

type Part = { geo: THREE.BufferGeometry; color: THREE.ColorRepresentation | "paint" };
type Wheel = { x: number; z: number; r: number; w: number };
type Kind = {
  name: string;
  parts: Part[];
  wheels: Wheel[];
  length: number;
  width: number;
  /** cruising speed range, m/s */
  speed: [number, number];
  paints: string[];
  weight: number;
};

const GLASS = "#1d2428";
const DARK = "#1c1d1f";
const TRIM = "#3a3c3f";
const LAMP = "#ece9dc";
const TAIL = "#7a1712";

/** A side profile (x forward, y up) extruded across the vehicle's width. */
function prism(profile: [number, number][], width: number) {
  const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 1 });
  return g.translate(0, 0, -width / 2);
}
/** Box spanning x0–x1, y0–y1, centred across the width (z), optionally shifted by cz. */
function box(x0: number, x1: number, y0: number, y1: number, width: number, cz = 0) {
  return new THREE.BoxGeometry(x1 - x0, y1 - y0, width).translate((x0 + x1) / 2, (y0 + y1) / 2, cz);
}
const pair = (geo: () => THREE.BufferGeometry, z: number) => [geo().translate(0, 0, z), geo().translate(0, 0, -z)];

/** The parts that sit at both ends of every road vehicle: lamps and bumpers. */
function lamps(front: number, rear: number, y: number, half: number): Part[] {
  return [
    ...pair(() => box(front - 0.04, front + 0.03, y - 0.07, y + 0.07, 0.28), half - 0.2).map((geo) => ({ geo, color: LAMP })),
    ...pair(() => box(rear - 0.03, rear + 0.04, y - 0.06, y + 0.08, 0.24), half - 0.18).map((geo) => ({ geo, color: TAIL })),
  ];
}

const kinds: Kind[] = [
  {
    name: "car",
    length: 4.4,
    width: 1.8,
    speed: [19, 24],
    weight: 0.42,
    paints: ["#e6e6e3", "#a5a9ad", "#4b4f53", "#1e2023", "#253650", "#6b2124", "#b5a88e", "#3c5878"],
    parts: [
      { geo: prism([[-2.2, 0.3], [2.2, 0.3], [2.24, 0.62], [2.12, 0.8], [1.0, 0.95], [-2.05, 1.0], [-2.24, 0.85]], 1.72), color: "paint" },
      { geo: prism([[1.0, 0.94], [0.25, 1.4], [-1.3, 1.42], [-2.03, 0.99]], 1.56), color: GLASS },
      { geo: box(-1.28, 0.24, 1.4, 1.47, 1.56), color: "paint" },
      ...pair(() => box(-0.5, -0.4, 0.95, 1.42, 0.05), 0.79).map((geo): Part => ({ geo, color: "paint" })),
      { geo: box(2.05, 2.28, 0.3, 0.46, 1.74), color: TRIM },
      { geo: box(-2.28, -2.05, 0.3, 0.46, 1.74), color: TRIM },
      ...lamps(2.22, -2.24, 0.68, 0.86),
    ],
    wheels: [
      { x: 1.33, z: 0.76, r: 0.32, w: 0.22 },
      { x: -1.33, z: 0.76, r: 0.32, w: 0.22 },
    ],
  },
  {
    name: "pickup",
    length: 5.4,
    width: 1.9,
    speed: [18, 22],
    weight: 0.18,
    paints: ["#e6e6e3", "#a5a9ad", "#1e2023", "#35452f", "#77261f", "#6d6455"],
    parts: [
      { geo: prism([[-2.65, 0.45], [2.65, 0.45], [2.7, 0.85], [2.55, 1.12], [1.3, 1.18], [-2.65, 1.2], [-2.7, 0.85]], 1.82), color: "paint" },
      { geo: prism([[1.3, 1.17], [0.72, 1.82], [-0.62, 1.84], [-0.62, 1.18]], 1.7), color: GLASS },
      { geo: box(-0.64, 0.7, 1.82, 1.9, 1.7), color: "paint" },
      { geo: box(-2.55, -0.75, 1.15, 1.215, 1.62), color: DARK }, // bed floor
      { geo: box(2.6, 2.78, 0.45, 0.62, 1.86), color: TRIM },
      { geo: box(-2.8, -2.62, 0.45, 0.62, 1.86), color: TRIM },
      ...lamps(2.68, -2.72, 0.98, 0.9),
    ],
    wheels: [
      { x: 1.65, z: 0.82, r: 0.39, w: 0.27 },
      { x: -1.62, z: 0.82, r: 0.39, w: 0.27 },
    ],
  },
  {
    name: "van",
    length: 5.1,
    width: 1.95,
    speed: [17, 21],
    weight: 0.12,
    paints: ["#ecebe7", "#ecebe7", "#a5a9ad", "#2c3f5c"],
    parts: [
      { geo: prism([[-2.5, 0.38], [2.5, 0.38], [2.56, 0.9], [2.35, 1.1], [1.55, 1.2], [-2.5, 1.2]], 1.9), color: "paint" },
      { geo: prism([[1.56, 1.19], [0.95, 1.98], [0.4, 2.0], [0.4, 1.19]], 1.82), color: GLASS },
      { geo: prism([[0.42, 1.19], [0.42, 2.02], [-2.5, 2.08], [-2.5, 1.19]], 1.9), color: "paint" },
      { geo: box(0.38, 1.0, 1.98, 2.04, 1.84), color: "paint" },
      { geo: box(2.42, 2.62, 0.38, 0.56, 1.94), color: TRIM },
      { geo: box(-2.62, -2.45, 0.38, 0.56, 1.94), color: TRIM },
      ...lamps(2.5, -2.55, 0.95, 0.94),
    ],
    wheels: [
      { x: 1.75, z: 0.84, r: 0.35, w: 0.24 },
      { x: -1.6, z: 0.84, r: 0.35, w: 0.24 },
    ],
  },
  {
    name: "box truck",
    length: 7.4,
    width: 2.45,
    speed: [15, 18],
    weight: 0.1,
    paints: ["#e9e8e3", "#8a2a22", "#2d4b78"],
    parts: [
      { geo: box(-3.5, 3.4, 0.5, 0.82, 1.9), color: DARK },
      { geo: box(2.2, 3.62, 0.7, 1.78, 2.3), color: "paint" },
      { geo: box(2.25, 3.64, 1.78, 2.42, 2.22), color: GLASS },
      { geo: box(2.2, 3.62, 2.42, 2.78, 2.3), color: "paint" },
      { geo: box(-3.65, 2.1, 0.88, 3.5, 2.45), color: "#d9d8d2" },
      { geo: box(3.55, 3.75, 0.55, 0.8, 2.36), color: TRIM },
      ...lamps(3.64, -3.67, 0.95, 1.2),
    ],
    wheels: [
      { x: 2.85, z: 0.98, r: 0.48, w: 0.3 },
      { x: -2.1, z: 0.92, r: 0.48, w: 0.5 },
    ],
  },
  {
    name: "grain truck",
    length: 8.6,
    width: 2.5,
    speed: [14, 17],
    weight: 0.1,
    paints: ["#8a2a22", "#e9e8e3", "#2d4b78", "#a5612a"],
    parts: [
      { geo: box(-4.2, 4.2, 0.55, 0.88, 1.9), color: DARK },
      { geo: box(2.9, 4.32, 0.75, 1.82, 2.3), color: "paint" },
      { geo: box(2.95, 4.34, 1.82, 2.46, 2.22), color: GLASS },
      { geo: box(2.9, 4.32, 2.46, 2.82, 2.3), color: "paint" },
      { geo: prism([[-4.25, 1.0], [2.6, 1.0], [2.75, 2.9], [-4.35, 2.9]], 2.45), color: "#7b7a74" },
      { geo: box(-4.0, 2.4, 2.86, 2.92, 2.3), color: "#3b3a35" }, // the load of grain under its tarp
      ...[-3.2, -1.8, -0.4, 1.0].map((x): Part => ({ geo: box(x - 0.06, x + 0.06, 1.0, 2.9, 2.52), color: "#5f5e59" })),
      { geo: box(4.25, 4.45, 0.6, 0.85, 2.36), color: TRIM },
      ...lamps(4.34, -4.37, 0.98, 1.22),
    ],
    wheels: [
      { x: 3.6, z: 1.0, r: 0.5, w: 0.32 },
      { x: -2.2, z: 0.94, r: 0.5, w: 0.5 },
      { x: -3.45, z: 0.94, r: 0.5, w: 0.5 },
    ],
  },
  {
    name: "tractor",
    length: 4.4,
    width: 2.3,
    speed: [6.5, 8],
    weight: 0.08,
    paints: ["#3c6a2c", "#9c2a1d", "#2c5088"],
    parts: [
      { geo: box(-0.6, 2.3, 0.55, 0.95, 0.8), color: DARK },
      { geo: prism([[0.25, 0.9], [2.2, 0.9], [2.28, 1.55], [2.0, 1.72], [0.25, 1.78]], 0.95), color: "paint" },
      { geo: box(-1.15, 0.3, 1.25, 2.85, 1.38), color: GLASS },
      { geo: box(-1.22, 0.42, 2.85, 2.98, 1.6), color: "paint" },
      ...pair(() => box(-1.55, -0.05, 1.62, 1.72, 0.56), 0.95).map((geo): Part => ({ geo, color: "paint" })),
      { geo: box(1.55, 1.63, 1.7, 2.65, 0.08, 0.3), color: DARK }, // exhaust stack
      { geo: box(2.22, 2.3, 1.25, 1.45, 0.5), color: LAMP },
    ],
    wheels: [
      { x: -0.75, z: 0.95, r: 0.85, w: 0.5 },
      { x: 1.75, z: 0.86, r: 0.5, w: 0.34 },
    ],
  },
];

/** One kind's body as a single geometry; colours per vertex, the paint marked for recolouring. */
function bodyGeometry(kind: Kind) {
  const geos = kind.parts.map(({ geo, color }) => {
    const g = (geo.index ? geo.toNonIndexed() : geo).deleteAttribute("uv");
    const n = g.getAttribute("position").count;
    const c = new THREE.Color(color === "paint" ? "#ffffff" : color);
    const col = new Float32Array(n * 3), paint = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      col.set([c.r, c.g, c.b], i * 3);
      paint[i] = color === "paint" ? 1 : 0;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("paint", new THREE.BufferAttribute(paint, 1));
    return g;
  });
  return mergeGeometries(geos);
}

/** A wheel of radius 1 and width 1, axle along z: tyre, rim and hub cap. */
function wheelGeometry() {
  const tyre = new THREE.CylinderGeometry(1, 1, 1, 18).rotateX(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(0.62, 0.62, 1.04, 12).rotateX(Math.PI / 2);
  const parts = [
    [tyre, "#1b1b1c"],
    [rim, "#8d9194"],
  ] as const;
  return mergeGeometries(
    parts.map(([g, color]) => {
      const ng = g.toNonIndexed().deleteAttribute("uv");
      const c = new THREE.Color(color);
      const n = ng.getAttribute("position").count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      ng.setAttribute("color", new THREE.BufferAttribute(col, 3));
      return ng;
    }),
  );
}

/** A soft dark oval under each vehicle, so it sits on the road (moving things can't use the static shadow map). */
function blobTexture() {
  const S = 64;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2);
  grad.addColorStop(0, "rgba(0,0,0,0.75)");
  grad.addColorStop(0.6, "rgba(0,0,0,0.45)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(c);
}

const SLOTS = 7;
const MAX_WHEELS = 6;
const LANE = 1.75;
/** Vehicles enter and leave the road this far out to the sides, deep in the haze. */
const ENDS_X = 1500;

type Car = {
  kind: number;
  /** +1 drives with the road's direction (left to right), −1 against it */
  dir: 1 | -1;
  /** distance travelled since entering, metres */
  d: number;
  v: number;
  vmax: number;
  spin: number;
  phase: number;
  /** lane: 1 in its own lane, −1 out in the oncoming lane overtaking (eased in between) */
  lane: number;
  passing: Car | null;
};

/** Light traffic on one road; `lead` puts a car near the farm from the start. */
export function Traffic({ line = road, lead = false }: { line?: Pt[]; lead?: boolean }) {
  const { pts, step } = roadPath(line);
  const span = useMemo(() => {
    const i0 = pts.findIndex((p) => p.x > -ENDS_X), i1 = pts.findIndex((p) => p.x > ENDS_X);
    return { s0: i0 * step, s1: i1 * step };
  }, [pts, step]);
  const bodies = useMemo(() => kinds.map(bodyGeometry), []);
  const wheelGeo = useMemo(wheelGeometry, []);
  const blobGeo = useMemo(() => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), []);
  const mats = useMemo(
    () => ({
      body: Array.from({ length: SLOTS }, () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25 })),
      wheel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
      blob: new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    }),
    [],
  );

  const slots = useRef<(Car | null)[]>(Array(SLOTS).fill(null));
  const groups = useRef<(THREE.Group | null)[]>([]);
  const bodyMeshes = useRef<(THREE.Mesh | null)[]>([]);
  const wheelMeshes = useRef<(THREE.Mesh | null)[][]>(Array.from({ length: SLOTS }, () => []));
  const blobs = useRef<(THREE.Mesh | null)[]>([]);
  const clock = useRef({ nextSpawn: 2 });

  /** World position at road distance s, `off` metres to the right of the road's direction. */
  const at = (s: number, off: number) => {
    const f = Math.min(pts.length - 1.001, Math.max(0, s / step));
    const i = Math.floor(f), t = f - i;
    const a = pts[i], b = pts[i + 1];
    const tx = a.tx + (b.tx - a.tx) * t, tz = a.tz + (b.tz - a.tz) * t;
    const x = a.x + (b.x - a.x) * t - tz * off, z = a.z + (b.z - a.z) * t + tx * off;
    return { x, z, tx, tz };
  };

  const dress = (slot: number, car: Car) => {
    const kind = kinds[car.kind];
    const mesh = bodyMeshes.current[slot]!;
    // recolour the paint for this vehicle
    const g = bodies[car.kind].clone();
    const paint = new THREE.Color(kind.paints[Math.floor(Math.random() * kind.paints.length)]);
    const col = g.getAttribute("color") as THREE.BufferAttribute, mask = g.getAttribute("paint");
    for (let i = 0; i < col.count; i++) if (mask.getX(i) > 0.5) col.setXYZ(i, paint.r, paint.g, paint.b);
    if (!bodies.includes(mesh.geometry)) mesh.geometry.dispose();
    mesh.geometry = g;
    const wheels = kind.wheels.flatMap((w) => [w, { ...w, z: -w.z }]);
    wheelMeshes.current[slot].forEach((m, k) => {
      if (!m) return;
      const w = wheels[k];
      m.visible = !!w;
      if (w) {
        m.position.set(w.x, w.r, w.z);
        m.scale.set(w.r, w.r, w.w);
      }
    });
    blobs.current[slot]!.scale.set(kind.length + 0.6, 1, kind.width + 0.5);
  };

  const spawn = (slot: number, d = 0, dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1) => {
    // the lane's entrance must be clear
    for (const o of slots.current) if (o && o.dir === dir && o.d - d < 70 && o.d >= d - 10) return false;
    let pick = Math.random(), kind = 0;
    for (let k = 0; k < kinds.length; k++) if ((pick -= kinds[k].weight) <= 0 || k === kinds.length - 1) { kind = k; break; }
    const [lo, hi] = kinds[kind].speed;
    const vmax = lo + Math.random() * (hi - lo);
    slots.current[slot] = { kind, dir, d, v: vmax, vmax, spin: 0, phase: Math.random() * 10, lane: 1, passing: null };
    dress(slot, slots.current[slot]!);
    return true;
  };

  const advance = (dt: number, time: number) => {
    const length = span.s1 - span.s0;
    const list = slots.current;
    /** road position (distance along the road from its left end) */
    const sOf = (c: Car) => (c.dir > 0 ? c.d : length - c.d);
    list.forEach((car, i) => {
      if (!car) return;
      const len = kinds[car.kind].length;
      // finish an overtake once well clear of the vehicle passed, then pull back in
      if (car.passing && (!list.includes(car.passing) || car.d > car.passing.d + (len + kinds[car.passing.kind].length) / 2 + 14)) car.passing = null;
      car.lane += THREE.MathUtils.clamp((car.passing ? -1 : 1) - car.lane, -0.6 * dt, 0.6 * dt);
      // the vehicle ahead in the same lane
      let gap = Infinity, lead: Car | null = null;
      for (const o of list) if (o && o !== car && o !== car.passing && o.dir === car.dir && o.d > car.d && o.d - car.d < gap) (gap = o.d - car.d), (lead = o);
      const room = gap - (len + (lead ? kinds[lead.kind].length : 0)) / 2;
      // stuck behind something slow: overtake when the oncoming lane is clear for long enough
      if (lead && !car.passing && car.lane > 0.99 && room < 45 && car.vmax > lead.vmax + 3) {
        const need = 450, s = sOf(car);
        const clear = list.every((o) => !o || o.dir === car.dir || (car.dir > 0 ? sOf(o) < s - 10 || sOf(o) > s + need : sOf(o) > s + 10 || sOf(o) < s - need));
        if (clear) (car.passing = lead), (lead = null);
      }
      const target = car.passing ? car.vmax + 3 : lead && room < 70 ? Math.max(0, Math.min(car.vmax, lead.v + (room - 18) * 0.25)) : car.vmax;
      car.v += THREE.MathUtils.clamp(target - car.v, -6 * dt, 2.2 * dt);
      car.d += car.v * dt;
      if (car.d > length) list[i] = null;
    });
    if (time > clock.current.nextSpawn) {
      const free = list.findIndex((c) => !c);
      if (free >= 0 && spawn(free)) clock.current.nextSpawn = time + 5 + Math.random() * 12;
      else clock.current.nextSpawn = time + 1;
    }
  };

  // start mid-stream: a minute and a half of traffic already on the road, plus one car nearing the farm
  useEffect(() => {
    let t = 0;
    for (; t < 90; t += 0.25) advance(0.25, t);
    const free = slots.current.findIndex((c) => !c);
    const toFarm = -span.s0 + pts.findIndex((p) => p.x > -380) * step;
    if (lead && free >= 0) spawn(free, toFarm, 1);
    clock.current.nextSpawn -= t;
    // dev hook for scripted views: where each vehicle is now
    if (import.meta.env.DEV && lead)
      Object.assign(window, {
        __vf_traffic: () => groups.current.flatMap((g, i) => (g?.visible ? [{ kind: kinds[slots.current[i]!.kind].name, x: g.position.x, y: g.position.y, z: g.position.z }] : [])),
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((s, delta) => {
    const dt = Math.min(delta, 0.1);
    advance(dt, s.clock.elapsedTime);
    slots.current.forEach((car, i) => {
      const group = groups.current[i];
      if (!group) return;
      group.visible = !!car;
      if (!car) return;
      const kind = kinds[car.kind];
      const s0 = car.dir > 0 ? span.s0 + car.d : span.s1 - car.d;
      const p = at(s0, car.dir * LANE * car.lane);
      const fx = p.tx * car.dir, fz = p.tz * car.dir;
      const half = kind.length * 0.32;
      const hf = roadSurfaceAt(p.x + fx * half, p.z + fz * half), hb = roadSurfaceAt(p.x - fx * half, p.z - fz * half);
      group.position.set(p.x, (hf + hb) / 2 + 0.05, p.z);
      group.rotation.set(0, Math.atan2(-fz, fx), Math.atan2(hf - hb, half * 2), "YZX");
      car.spin -= (car.v * dt);
      wheelMeshes.current[i].forEach((m, k) => {
        if (m?.visible) m.rotation.z = car.spin / kind.wheels[Math.floor(k / 2)].r;
      });
      // a hint of suspension
      bodyMeshes.current[i]!.position.y = Math.sin(s.clock.elapsedTime * 7.3 + car.phase) * 0.012 + Math.sin(s.clock.elapsedTime * 2.1 + car.phase) * 0.008;
    });
  });

  return (
    <group>
      {Array.from({ length: SLOTS }, (_, i) => (
        <group key={i} ref={(g) => void (groups.current[i] = g)} visible={false}>
          <mesh ref={(m) => void (bodyMeshes.current[i] = m)} geometry={bodies[0]} material={mats.body[i]} receiveShadow />
          {Array.from({ length: MAX_WHEELS }, (_, k) => (
            <mesh key={k} ref={(m) => void (wheelMeshes.current[i][k] = m)} geometry={wheelGeo} material={mats.wheel} visible={false} />
          ))}
          <mesh ref={(m) => void (blobs.current[i] = m)} geometry={blobGeo} material={mats.blob} position-y={0.04} renderOrder={1} />
        </group>
      ))}
    </group>
  );
}
