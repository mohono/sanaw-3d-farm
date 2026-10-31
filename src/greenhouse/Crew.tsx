import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box3, tint, tube, V } from "../kit/geo";
import { shadowPatch, softDisc } from "../kit/glow";
import { figureGeometry, HIVIS, NECK, peopleMaterial, type Look, type Pose } from "../kit/people";
import { gh } from "./climate";
import { hash2, Near } from "./kit";
import { doorHeight, fanWallSlots, hall, house, rows, rowSpacing, rowZ } from "./layout";

// The people and what they push. In the rows: scissor-lift pipe-rail trolleys riding the heating
// pipes, a picker or leaf-lowerer standing on each, working slowly down the row and coming back.
// Along the cross aisle and across the yard: little electric tugs pulling harvest carts from the
// roller doors to the packing hall's dock, and back empty. Round the plant: a fitter at the well,
// a technician at the dosing unit, packers at the table. None of them casts into the sun's
// shadow maps (the moving-shadow map must stay fitted to the combine, far off); each has a soft
// contact shadow that moves with it. Roller doors lift as a tug comes up to them.

const Y = house.y;
const { doors } = fanWallSlots();

const looks: Record<string, Look> = {
  picker: { shirt: "#3d4f63", trousers: "#30343a", vest: HIVIS.yellow, skin: "#b98a68", hat: "cap", hatColor: "#2c2f33" },
  picker2: { shirt: "#e7e3d6", trousers: "#3b3f46", vest: HIVIS.orange, skin: "#a87a58", hat: "cap", hatColor: "#e7e3d6" },
  driver: { shirt: "#5a4a35", trousers: "#2e3135", vest: HIVIS.orange, skin: "#9c6d4c", hat: "cap", hatColor: "#c9c3b4" },
  tech: { shirt: "#dcd8cc", trousers: "#30343a", vest: HIVIS.yellow, skin: "#c39474", hat: "hard", hatColor: "#f2f0ea" },
};

/** A person as one geometry (head fixed on the neck), origin on the floor, facing +x. */
function person(pose: Pose, look: Look) {
  const { body, head } = figureGeometry(pose, look);
  return mergeGeometries([body, head.clone().translate(0, NECK, 0)]);
}

/** A rail trolley: a frame on four flanged wheels and a scissor lift (platform drawn at floor level, lifted apart). */
function trolleyBase() {
  const parts: THREE.BufferGeometry[] = [];
  const g = "#c7ccce", d = "#1c1e20", o = "#e0661a";
  parts.push(tint(box3(-0.75, 0.75, 0.2, 0.3, -0.26, 0.26), o));
  parts.push(tint(box3(-0.72, -0.3, 0.3, 0.72, -0.2, 0.2), d)); // battery
  for (const x of [-0.6, 0.6]) for (const s of [-1, 1]) parts.push(tint(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 10).rotateX(Math.PI / 2).translate(x, 0.21, s * 0.23), g));
  return mergeGeometries(parts);
}

function trolleyLift() {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(tint(box3(-0.7, 0.7, -0.05, 0, -0.26, 0.26), "#9aa0a3"));
  for (const s of [-1, 1]) {
    parts.push(tint(tube(V(-0.65, 0, s * 0.26), V(-0.65, 1.05, s * 0.26), 0.012, 4), "#e3b21f"));
    parts.push(tint(tube(V(0.65, 0, s * 0.26), V(0.65, 1.05, s * 0.26), 0.012, 4), "#e3b21f"));
    parts.push(tint(tube(V(-0.65, 1.05, s * 0.26), V(0.65, 1.05, s * 0.26), 0.014, 4), "#e3b21f"));
  }
  return mergeGeometries(parts);
}

/** The scissor between trolley and platform, drawn as one crossed pair stretched to the height. */
function scissor() {
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    parts.push(tint(tube(V(-0.4, 0, s * 0.18), V(0.4, 1, s * 0.18), 0.018, 4), "#6c7276"));
    parts.push(tint(tube(V(0.4, 0, s * 0.18), V(-0.4, 1, s * 0.18), 0.018, 4), "#6c7276"));
  }
  return mergeGeometries(parts);
}

/** A tug: a low cab and a driver's seat. A cart: a flat bed with crates of fruit. Both on four wheels; origin centred on the ground, facing +x. */
function tugGeo() {
  const p: THREE.BufferGeometry[] = [];
  p.push(tint(box3(-0.7, 0.7, 0.22, 0.65, -0.48, 0.48), "#e3b21f"));
  p.push(tint(box3(-0.6, -0.15, 0.65, 0.95, -0.36, 0.36), "#25282a"));
  p.push(tint(box3(0.2, 0.6, 0.65, 1.2, -0.4, 0.4), "#e3b21f"));
  for (const x of [-0.5, 0.5]) for (const s of [-1, 1]) p.push(tint(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 12).rotateX(Math.PI / 2).translate(x, 0.2, s * 0.5), "#17191a"));
  return mergeGeometries(p);
}
function cartGeo() {
  const p: THREE.BufferGeometry[] = [];
  p.push(tint(box3(-1.1, 1.1, 0.32, 0.42, -0.55, 0.55), "#7f868a"));
  for (let i = 0; i < 6; i++) {
    const x = -0.75 + (i % 3) * 0.75, z = i < 3 ? -0.26 : 0.26;
    p.push(tint(box3(x - 0.33, x + 0.33, 0.42, 0.72, z - 0.24, z + 0.24), "#c98a2c"));
    p.push(tint(box3(x - 0.28, x + 0.28, 0.72, 0.8, z - 0.2, z + 0.2), hash2(i, 2) > 0.45 ? "#c8301c" : "#2f6b34"));
  }
  for (const x of [-0.8, 0.8]) for (const s of [-1, 1]) p.push(tint(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 10).rotateX(Math.PI / 2).translate(x, 0.16, s * 0.55), "#17191a"));
  return mergeGeometries(p);
}

/** A closed loop as straight legs with pauses at some points: position and heading at any distance. */
class Loop {
  private segs: { a: THREE.Vector2; b: THREE.Vector2; len: number; from: number }[] = [];
  total = 0;
  constructor(pts: [number, number][]) {
    for (let i = 0; i < pts.length; i++) {
      const a = new THREE.Vector2(...pts[i]), b = new THREE.Vector2(...pts[(i + 1) % pts.length]);
      const len = a.distanceTo(b);
      this.segs.push({ a, b, len, from: this.total });
      this.total += len;
    }
  }
  at(d: number, out: { x: number; z: number; h: number }) {
    const s = ((d % this.total) + this.total) % this.total;
    let seg = this.segs[0];
    for (const q of this.segs) if (s >= q.from) seg = q;
    const k = (s - seg.from) / seg.len;
    out.x = seg.a.x + (seg.b.x - seg.a.x) * k;
    out.z = seg.a.y + (seg.b.y - seg.a.y) * k;
    out.h = Math.atan2(seg.b.y - seg.a.y, seg.b.x - seg.a.x);
  }
}

/** The tugs' two rounds: from each door, across the yard to the dock and back. */
const DOCK: [number, number] = [hall.x1 + 11, hall.dockZ + 7];
const ROUNDS = doors.map((x, i) => new Loop([[x, -84 + 2 * i], [x, -70 - 3 * i], [DOCK[0] + 8 * i, DOCK[1] - 4], [DOCK[0] + 8 * i, DOCK[1] + 4], [hall.x1 + 4, DOCK[1] + 4], [hall.x1 + 4, DOCK[1] - 2], [x - 5, -68 - 2 * i], [x, -70 - 3 * i]]));
const TUG_SPEED = 2.2;

type Walker = { pose: Pose; look: string; at: [number, number]; to?: [number, number]; f: number; y?: number };
/** People on foot: some stand at their work, some walk a beat there and back. */
const FOLK: Walker[] = [
  // along the aisle and in the yard
  { pose: "down", look: "picker2", at: [-40, -80], to: [-14, -80], f: 0 },
  { pose: "tablet", look: "tech", at: [26, -80], to: [50, -80], f: 0 },
  { pose: "tablet", look: "tech", at: [-6, -66], f: 0.5 },
  { pose: "point", look: "driver", at: [hall.x1 + 2.4, hall.dockZ + 4], f: -0.2 },
  // on the loading dock
  { pose: "down", look: "picker2", at: [hall.x1 - 3, hall.dockZ - 1], to: [hall.x1 - 3, hall.dockZ + 1.5], f: 0 },
  // at the packing table
  ...[0, 1, 2, 3, 4].map((k): Walker => ({ pose: "tablet", look: k % 2 ? "picker" : "picker2", at: [hall.x0 + 17 + k * 4.2, hall.z0 + 15], f: -Math.PI / 2 })),
  // at the grader and in the fertigation room, the well, the boiler, the pad sump
  { pose: "hips", look: "tech", at: [hall.x1 - 14, hall.z0 + 8.8], f: -Math.PI / 2 },
  { pose: "tablet", look: "tech", at: [53, -56], f: -Math.PI / 2 },
  { pose: "hips", look: "driver", at: [50, -36], f: 0.3 },
  { pose: "cross", look: "picker", at: [63, -155], f: 0 },
  { pose: "down", look: "driver", at: [2, -152], f: -Math.PI / 2 },
];

/** The rows the trolleys work in: west and east, spread out. */
const TROLLEYS = [18, 30, 41, 52, 63, 76, 89].map((ri, i) => ({ x: rows[ri].x + rowSpacing / 2, comp: rows[ri].comp, phase: i * 53.1, look: i % 2 ? "picker" : "picker2", lift: 0.55 + hash2(i, 5) * 1.0 }));
const TROLLEY_SPEED = 0.14;

export function Crew() {
  const pm = peopleMaterial();
  const vehMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1 }), []);
  const blob = useMemo(() => shadowPatch(0.42), []);
  const blobGeo = useMemo(() => softDisc(), []);
  const geos = useMemo(
    () => ({
      trolley: trolleyBase(),
      lift: trolleyLift(),
      scissor: scissor(),
      tug: tugGeo(),
      cart: cartGeo(),
      people: {
        picker: person("point", looks.picker),
        picker2: person("point", looks.picker2),
        driver: person("down", looks.driver),
      },
    }),
    [],
  );
  // standing people, one instanced mesh per pose + look actually used
  const folk = useMemo(() => {
    const m = new Map<string, { geo: THREE.BufferGeometry; items: { w: Walker; i: number }[] }>();
    FOLK.forEach((w, i) => {
      const key = `${w.pose}-${w.look}`;
      if (!m.has(key)) m.set(key, { geo: person(w.pose, looks[w.look]), items: [] });
      m.get(key)!.items.push({ w, i });
    });
    return [...m.values()];
  }, []);
  const refs = {
    trolley: useRef<THREE.InstancedMesh>(null),
    lift: useRef<THREE.InstancedMesh>(null),
    scissor: useRef<THREE.InstancedMesh>(null),
    tug: useRef<THREE.InstancedMesh>(null),
    cart: useRef<THREE.InstancedMesh>(null),
    pick0: useRef<THREE.InstancedMesh>(null),
    pick1: useRef<THREE.InstancedMesh>(null),
    drive: useRef<THREE.InstancedMesh>(null),
    blob: useRef<THREE.InstancedMesh>(null),
  };
  const folkRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const doorRefs = useRef<(THREE.Mesh | null)[]>([]);
  const doorGeo = useMemo(() => new THREE.BoxGeometry(3, doorHeight, 0.08).translate(0, -doorHeight / 2, 0), []);
  const doorMat = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 8;
    c.height = 64;
    const g = c.getContext("2d")!;
    g.fillStyle = "#dcdbd3";
    g.fillRect(0, 0, 8, 64);
    g.fillStyle = "#aeb0ab";
    for (let y = 0; y < 64; y += 16) g.fillRect(0, y, 8, 3);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 6);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
  }, []);

  const o = useMemo(() => new THREE.Object3D(), []);
  const st = useMemo(() => ({ x: 0, z: 0, h: 0 }), []);
  const blobs = TROLLEYS.length + ROUNDS.length * 3 + FOLK.length;

  useFrame(() => {
    const t = gh.t;
    let b = 0;
    const blobAt = (x: number, z: number, w: number, l: number, h: number, y = Y + 0.09) => {
      o.position.set(x, y, z);
      o.rotation.set(0, -h, 0);
      o.scale.set(l, 1, w);
      o.updateMatrix();
      refs.blob.current?.setMatrixAt(b++, o.matrix);
    };
    const place = (m: THREE.InstancedMesh | null, i: number, x: number, y: number, z: number, h: number, sy = 1) => {
      if (!m) return;
      o.position.set(x, y, z);
      o.rotation.set(0, -h, 0);
      o.scale.set(1, sy, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    };

    // the trolleys creep up a row and back; the lift rises and falls as they work
    const span = rowZ.z1 - rowZ.z0 - 3;
    TROLLEYS.forEach((tr, i) => {
      const wave = Math.abs(((((t + tr.phase) * TROLLEY_SPEED) / span) % 2) - 1);
      const z = rowZ.z0 + 1.5 + wave * span;
      const lift = tr.lift + Math.sin(t * 0.17 + i * 2.3) * 0.35 + 0.35;
      place(refs.trolley.current, i, tr.x, Y + 0.04, z, Math.PI / 2);
      place(refs.scissor.current, i, tr.x, Y + 0.34, z, Math.PI / 2, lift);
      place(refs.lift.current, i, tr.x, Y + 0.34 + lift, z, Math.PI / 2);
      const side = Math.sin(t * 0.1 + i) > 0 ? 0 : Math.PI;
      place((i % 2 ? refs.pick0 : refs.pick1).current, Math.floor(i / 2), tr.x, Y + 0.34 + lift, z, side + Math.sin(t * 0.8 + i) * 0.15);
      blobAt(tr.x, z, 0.9, 1.9, Math.PI / 2);
    });

    // tugs and carts
    let doorWant = [0, 0];
    ROUNDS.forEach((loop, i) => {
      const d = t * TUG_SPEED + i * loop.total * 0.5;
      loop.at(d, st);
      place(refs.tug.current, i, st.x, Y + 0.05, st.z, st.h);
      place(refs.drive.current, i, st.x - Math.cos(st.h) * 0.35, Y + 0.3, st.z - Math.sin(st.h) * 0.35, st.h);
      blobAt(st.x, st.z, 1.5, 2.2, st.h);
      for (let k = 0; k < 2; k++) {
        loop.at(d - 2.2 - k * 2.5, st);
        place(refs.cart.current, i * 2 + k, st.x, Y + 0.05, st.z, st.h);
        blobAt(st.x, st.z, 1.5, 2.8, st.h);
        if (Math.abs(st.x - doors[i]) < 3 && Math.abs(st.z - house.z1) < 7) doorWant[i] = 1;
      }
      loop.at(d, st);
      if (Math.abs(st.x - doors[i]) < 3 && Math.abs(st.z - house.z1) < 8) doorWant[i] = 1;
    });
    doorWant = doorWant.map((w, i) => {
      gh.door[i] += Math.sign(w - gh.door[i]) * Math.min(Math.abs(w - gh.door[i]), 0.016);
      return gh.door[i];
    });
    doorRefs.current.forEach((m, i) => {
      if (m) m.scale.y = 1 - doorWant[i] * 0.93;
    });

    // folk: standing, or pacing slowly with a small bob
    folk.forEach((f, fi) => {
      const m = folkRefs.current[fi];
      f.items.forEach(({ w, i }, k) => {
        let x = w.at[0], z = w.at[1], h = w.f;
        let y = Y + 0.09;
        if (w.to) {
          const len = Math.hypot(w.to[0] - w.at[0], w.to[1] - w.at[1]), v = Math.abs((((t * 0.9 + i * 17) / len) % 2) - 1);
          x = w.at[0] + (w.to[0] - w.at[0]) * v;
          z = w.at[1] + (w.to[1] - w.at[1]) * v;
          const going = ((t * 0.9 + i * 17) / len) % 2 < 1;
          h = Math.atan2(w.to[1] - w.at[1], w.to[0] - w.at[0]) + (going ? Math.PI : 0);
          y += Math.abs(Math.sin(t * 5 + i)) * 0.025;
        } else h += Math.sin(t * 0.35 + i * 2) * 0.12;
        place(m ?? null, k, x, y, z, h);
        blobAt(x, z, 0.7, 0.8, h);
      });
    });
    for (const m of [refs.trolley, refs.lift, refs.scissor, refs.tug, refs.cart, refs.pick0, refs.pick1, refs.drive, refs.blob]) if (m.current) m.current.instanceMatrix.needsUpdate = true;
    for (const m of folkRefs.current) if (m) m.instanceMatrix.needsUpdate = true;
  });

  const pick0 = Math.floor(TROLLEYS.length / 2), pick1 = Math.ceil(TROLLEYS.length / 2);
  return (
    <group name="gh-crew">
      {/* out in the yard: what reads from the hero view */}
      <instancedMesh ref={refs.tug} args={[geos.tug, vehMat, ROUNDS.length]} frustumCulled={false} />
      <instancedMesh ref={refs.cart} args={[geos.cart, vehMat, ROUNDS.length * 2]} frustumCulled={false} />
      <instancedMesh ref={refs.drive} args={[geos.people.driver, pm, ROUNDS.length]} frustumCulled={false} />
      <instancedMesh ref={refs.blob} args={[blobGeo, blob, blobs]} renderOrder={1} frustumCulled={false} />
      {/* in the rows and at their posts: only a few pixels from afar, so drawn only as you come near */}
      <Near rect={{ x0: -82, x1: 86, z0: -190, z1: -30 }} r={170}>
        <instancedMesh ref={refs.trolley} args={[geos.trolley, vehMat, TROLLEYS.length]} frustumCulled={false} />
        <instancedMesh ref={refs.scissor} args={[geos.scissor, vehMat, TROLLEYS.length]} frustumCulled={false} />
        <instancedMesh ref={refs.lift} args={[geos.lift, vehMat, TROLLEYS.length]} frustumCulled={false} />
        <instancedMesh ref={refs.pick0} args={[geos.people.picker, pm, pick0]} frustumCulled={false} />
        <instancedMesh ref={refs.pick1} args={[geos.people.picker2, pm, pick1]} frustumCulled={false} />
        {folk.map((f, i) => (
          <instancedMesh key={i} ref={(m) => void (folkRefs.current[i] = m)} args={[f.geo, pm, f.items.length]} frustumCulled={false} />
        ))}
      </Near>
      {/* the roller doors */}
      {doors.map((x, i) => (
        <group key={i}>
          <mesh ref={(m) => void (doorRefs.current[i] = m)} position={[x, Y + doorHeight, house.z1]} geometry={doorGeo} material={doorMat} />
        </group>
      ))}
    </group>
  );
}
