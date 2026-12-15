import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Parts, plain, tint, V } from "../kit/geo";
import { siteMaterials, type SiteFinish } from "../kit/site";
import { fenceMaterials, fenceStrips, securityFence } from "../kit/fence";
import { gate } from "../kit/build";
import { figureGeometry, NECK, peopleMaterial, STAFF } from "../kit/people";
import { signBoard } from "../kit/signs";
import { groundAt } from "../land/terrain";
import { refreshShadows } from "../perf";
import { farmClock } from "../kit/clock";
import type { Rect } from "../estate/layout";

export const oval = (x: number, y: number, z: number, rx: number, ry: number, rz: number, n = 10) =>
  new THREE.SphereGeometry(1, n, Math.ceil(n * 0.65)).scale(rx, ry, rz).translate(x, y, z);

export class Site {
  p = new Parts<SiteFinish>();
  strips = fenceStrips();
  boards: ReturnType<typeof signBoard>[] = [];
  color: THREE.BufferGeometry[] = [];
  paint(c: string, ...gs: THREE.BufferGeometry[]) {
    for (const g of gs) this.color.push(tint(plain(g), c));
  }
  yard(r: Rect, entry: number, sharesPasture = false) {
    const { x0, x1, z0, z1 } = r;
    // The pasture fence closes the dairy's north side.
    const line: [number, number][] = [
      [x1, z0],
      [x1, z1],
      [x0, z1],
      [x0, z0],
    ];
    if (!sharesPasture) line.push([x1, z0]);
    securityFence(this.p, this.strips, line, [[[x0, entry], 10]]);
    for (const s of [-1, 1]) gate(this.p, V(x0, groundAt(x0, entry + s * 5), entry + s * 5), 4.8, s * 0.15, 1.8);
  }
  finish() {
    return {
      parts: this.p.build(),
      boards: this.boards,
      mesh: this.color.length ? mergeGeometries(this.color) : null,
      wire: this.strips.chain.length ? mergeGeometries(this.strips.chain) : null,
    };
  }
}
export function Structure({ build }: { build: () => ReturnType<Site["finish"]> }) {
  const { parts, boards, mesh, wire } = useMemo(build, [build]),
    m = siteMaterials();
  useEffect(() => refreshShadows(), []);
  return (
    <>
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={m[k]} castShadow receiveShadow />
      ))}
      {wire && <mesh geometry={wire} material={fenceMaterials().chain} receiveShadow />}
      {mesh && <mesh geometry={mesh} material={peopleMaterial()} castShadow receiveShadow />}
      {boards.map(({ geo, tex }, i) => (
        <mesh key={i} geometry={geo}>
          <meshStandardMaterial map={tex} />
        </mesh>
      ))}
    </>
  );
}

export function Worker({ x, z, keeper = false }: { x: number; z: number; keeper?: boolean }) {
  const head = useRef<THREE.Group>(null);
  const person = useMemo(
    () =>
      figureGeometry(
        keeper ? "tablet" : "hips",
        keeper ? { ...STAFF.tech, shirt: "#fffbec", trousers: "#ede8d5", vest: "#f8f6e1", skin: "#e5b854" } : STAFF.hand,
      ),
    [keeper],
  );
  useFrame(() => {
    if (head.current) head.current.rotation.set(0, 0.25 * Math.sin(farmClock.t * 0.68), -0.25 + 0.07 * Math.sin(farmClock.t * 1.6));
  });
  return (
    <group position={[x, groundAt(x, z), z]}>
      <mesh geometry={person.body} material={peopleMaterial()} castShadow />
      <group ref={head} position-y={NECK}>
        <mesh geometry={person.head} material={peopleMaterial()} />
        {keeper && (
          <>
            <mesh position-y={0.29}>
              <cylinderGeometry args={[0.23, 0.23, 0.026, 18]} />
              <meshStandardMaterial color="#fff4dd" />
            </mesh>
            <mesh position-y={0.115}>
              <cylinderGeometry args={[0.23, 0.19, 0.34, 18]} />
              <meshStandardMaterial transparent opacity={0.66} color="#2a2a27" />
            </mesh>
          </>
        )}
      </group>
    </group>
  );
}

// One draw per moving part across the entire flock or herd.
export function Instances({
  geo,
  count,
  pose,
  material,
  range,
  bounds,
  minRange = 0,
}: {
  geo: THREE.BufferGeometry;
  count: number;
  pose: (o: THREE.Object3D, i: number, t: number) => void;
  material?: THREE.Material;
  range?: number;
  bounds: THREE.Sphere;
  minRange?: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null),
    obj = useMemo(() => new THREE.Object3D(), []);
  const frustum = useMemo(() => new THREE.Frustum(), []);
  const projection = useMemo(() => new THREE.Matrix4(), []);
  useFrame(({ camera }) => {
    const m = ref.current!;
    // A fixed envelope covers the full cycle, even while the instance buffer is idle.
    const d2 = camera.position.distanceToSquared(bounds.center);
    m.visible =
      d2 >= minRange * minRange &&
      (!range || d2 < range * range) &&
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsSphere(bounds);
    if (!m.visible) return;
    for (let i = 0; i < count; i++) {
      pose(obj, i, farmClock.t);
      obj.updateMatrix();
      m.setMatrixAt(i, obj.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, material ?? peopleMaterial(), count]} receiveShadow boundingSphere={bounds} />;
}
