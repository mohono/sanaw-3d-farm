import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { drum, tint, tube, V } from "../kit/geo";
import { peopleMaterial } from "../kit/people";
import { farmClock } from "../kit/clock";
import { oval } from "./Site";

export const steel = "#abbcc2",
  dark = "#213440",
  teal = "#168881",
  white = "#f7f1df",
  amber = "#ffac27",
  red = "#df462d",
  blue = "#338bc5";
export type XYZ = [number, number, number];
export const sides = [-1, 1];
export const cycle = (v: number) => v - Math.floor(v);
export const ramp = (v: number) => THREE.MathUtils.smoothstep(v, 0, 1);

// Work in metres about a station's origin. Each set of rigid parts shares one draw.
export class Model {
  parts: THREE.BufferGeometry[] = [];
  add(color: string, g: THREE.BufferGeometry) {
    this.parts.push(tint(g, color));
  }
  box(c: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.add(c, new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  }
  ball(c: string, x: number, y: number, z: number, w: number, h: number, d: number, n = 10) {
    this.add(c, oval(x, y, z, w, h, d, n));
  }
  pipe(c: string, a: XYZ, b: XYZ, r: number, r1 = r, n = 10) {
    this.add(c, tube(V(...a), V(...b), r, n, r1));
  }
  disc(c: string, x: number, y: number, z: number, r: number, d: number) {
    this.add(c, drum(x, y, z, r, d));
  }
  // Vented sensor enclosure with cable gland.
  probe(x: number, y: number, z: number, s: number, c = teal) {
    this.box(white, x, y, z, s, s * 1.35, s * 0.48);
    for (let i = 0; i < 5; i++) this.box(dark, x, y + (i * 0.16 - 0.2) * s, z + 0.245 * s, s * 0.75, 0.065 * s, 0.025 * s);
    this.box(c, x, y - 0.48 * s, z + 0.25 * s, s * 0.78, s * 0.15, s * 0.04);
    this.pipe(dark, [x, y - 0.68 * s, z], [x, y - 0.88 * s, z], s * 0.12);
  }
  mount(x: number, y: number, z: number, w: number) {
    this.pipe(steel, [x, 0, z - w * 0.1], [x, y, z - w * 0.1], w * 0.043);
    this.box(dark, x, y, z - w * 0.066, w * 0.86, w * 0.54, w * 0.11);
    this.box(teal, x, w * 0.017, z - w * 0.1, w * 0.26, w * 0.034, w * 0.25);
  }
  build() {
    return mergeGeometries(this.parts);
  }
}

export function Fixed({ make }: { make: () => Model }) {
  const geo = useMemo(() => make().build(), [make]);
  return <mesh geometry={geo} material={peopleMaterial()} receiveShadow castShadow />;
}

// Station-local instances share a visibility envelope. Their pose depends only on farm time.
export function Moving({
  make,
  pose,
  count = 1,
  material,
}: {
  make: () => Model | THREE.BufferGeometry;
  pose: (o: THREE.Object3D, i: number, t: number) => void;
  count?: number;
  material?: THREE.Material;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  // Covers the complete motion range, including the 8.6 m silo and mist nozzles.
  const bounds = useMemo(() => new THREE.Sphere(new THREE.Vector3(), 10), []);
  const [geo, o, world] = useMemo(() => {
    const part = make();
    return [part instanceof Model ? part.build() : part, new THREE.Object3D(), new THREE.Vector3()] as const;
  }, [make]);
  useFrame(({ camera }) => {
    const m = ref.current!;
    const distance = m.getWorldPosition(world).distanceToSquared(camera.position);
    m.visible = distance < 48 * 48;
    if (!m.visible) return;
    for (let i = 0; i < count; i++) {
      pose(o, i, farmClock.t);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, material ?? peopleMaterial(), count]} boundingSphere={bounds} receiveShadow />;
}
export function fanCase(m: Model, x: number, y: number, z: number, r: number) {
  m.box(steel, x, y, z - r * 0.18, 2.18 * r, 2.18 * r, 0.32 * r);
  m.disc(dark, x, y, z, r, 0.08 * r);
  m.add(white, new THREE.TorusGeometry(r, 0.037 * r, 6, 36).translate(x, y, z + 0.13 * r));
  for (const s of sides) for (const d of sides) m.disc(dark, x + s * r * 0.94, y + d * r * 0.94, z, 0.056 * r, 0.05 * r);
}
function fan() {
  const m = new Model();
  m.disc(amber, 0, 0, 0.18, 0.18, 0.18);
  for (let i = 0; i < 6; i++)
    m.add(
      steel,
      oval(0, 0.54, 0, 0.156, 0.41, 0.054)
        .rotateY(0.48)
        .translate(0, 0, 0.14)
        .rotateZ((i * Math.PI) / 3),
    );
  return m;
}
export function Fan({ at, r, angle }: { at: XYZ; r: number; angle: (t: number) => number }) {
  return (
    <Moving
      make={fan}
      pose={(o, _, t) => {
        o.position.set(...at);
        o.scale.setScalar(r);
        o.rotation.z = angle(t);
      }}
    />
  );
}
