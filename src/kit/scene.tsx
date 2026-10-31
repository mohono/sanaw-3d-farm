import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { plain } from "./geo";
import type { SP } from "./build";

// Small tools every zone on the estate shares: machine parts that turn in the vertex shader (so
// forty-six fans cost a few numbers per frame), instanced steel bars, status lamps, and a wrapper
// that only draws close-up detail when the camera has come near.

/** The static parts every system adds to: `p` casts shadow, `flat` lies on the ground and only receives it. */
export type Builders = { p: SP; flat: SP };

export type Rect = { x0: number; x1: number; z0: number; z1: number };

/** A geometry ready to merge with others that turn: every vertex knows what it turns about, and which number drives it. */
export function pivoted(geo: THREE.BufferGeometry, px: number, py: number, pz: number, group: number) {
  const g = plain(geo);
  const n = g.getAttribute("position").count;
  const pivot = new Float32Array(n * 3), grp = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pivot.set([px, py, pz], i * 3);
    grp[i] = group;
  }
  g.setAttribute("aPivot", new THREE.BufferAttribute(pivot, 3));
  g.setAttribute("aGroup", new THREE.BufferAttribute(grp, 1));
  return g;
}

/**
 * Turn each vertex about its aPivot, round the given axis, by angles[aGroup]. Chains onto the
 * material's own patch. The array is shared by reference, so updating it is all it takes.
 */
export function rotPatch<T extends THREE.Material>(m: T, axis: "x" | "y" | "z", angles: number[], name: string): T {
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey.call(m);
  const rot = {
    x: "vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z)",
    y: "vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z)",
    z: "vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z)",
  }[axis];
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.uRot = { value: angles };
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec3 aPivot;
        attribute float aGroup;
        uniform float uRot[${angles.length}];
        vec3 ghRot(vec3 v, float a) { float c = cos(a), s = sin(a); return ${rot}; }`,
      )
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal = ghRot(objectNormal, uRot[int(aGroup + 0.5)]);")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed = ghRot(transformed - aPivot, uRot[int(aGroup + 0.5)]) + aPivot;");
  };
  m.customProgramCacheKey = () => `${prevKey}|rot-${name}-${axis}-${angles.length}`;
  return m;
}

/** A unit open tube of four sides, along y: the cheapest steel member there is. */
export const tubeGeo = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4);

/** Many members drawn at once, from their matrices (see `bar` in kit/geo). */
export function Bars({ list, material, colors, castShadow = false, receiveShadow = false }: { list: THREE.Matrix4[]; material: THREE.Material; colors?: THREE.Color[]; castShadow?: boolean; receiveShadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!;
    list.forEach((mx, i) => m.setMatrixAt(i, mx));
    colors?.forEach((c, i) => m.setColorAt(i, c));
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [list, colors]);
  return <instancedMesh ref={ref} args={[tubeGeo, material, list.length]} castShadow={castShadow} receiveShadow={receiveShadow} />;
}

const FrameInverse = createContext<THREE.Matrix4 | null>(null);

/**
 * Draws a copy of something built in fixed world coordinates at another place (or mirrored): its
 * children stay exactly as written, and those that ask where the camera is (useLocalCamera, Near)
 * are told in their own coordinates, so close-up detail still appears on the copy the camera is at.
 */
export function Frame({ matrix, children }: { matrix: THREE.Matrix4; children: ReactNode }) {
  const inverse = useMemo(() => matrix.clone().invert(), [matrix]);
  return (
    <group matrix={matrix} matrixAutoUpdate={false}>
      <FrameInverse.Provider value={inverse}>{children}</FrameInverse.Provider>
    </group>
  );
}

/** A function giving the camera's position in the enclosing Frame's coordinates (don't keep the result: it is reused). */
export function useLocalCamera() {
  const camera = useThree((s) => s.camera);
  const inverse = useContext(FrameInverse);
  const v = useMemo(() => new THREE.Vector3(), []);
  return () => (inverse ? v.copy(camera.position).applyMatrix4(inverse) : camera.position);
}

/** Draws its children only while the camera is within r of the rectangle (they are built the first time it comes near). */
export function Near({ rect, r, children }: { rect: Rect; r: number; children: ReactNode }) {
  const localCamera = useLocalCamera();
  const [mounted, setMounted] = useState(false);
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const p = localCamera();
    const dx = Math.max(rect.x0 - p.x, 0, p.x - rect.x1), dz = Math.max(rect.z0 - p.z, 0, p.z - rect.z1);
    const d = Math.hypot(dx, dz, p.y);
    if (!mounted && d < r) setMounted(true);
    if (group.current) group.current.visible = d < (group.current.visible ? r * 1.12 : r);
  });
  return mounted ? <group ref={group}>{children}</group> : null;
}

/** The other side of Near: draws its children only while the camera is beyond r of the rectangle. */
export function Far({ rect, r, children }: { rect: Rect; r: number; children: ReactNode }) {
  const localCamera = useLocalCamera();
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const p = localCamera();
    const dx = Math.max(rect.x0 - p.x, 0, p.x - rect.x1), dz = Math.max(rect.z0 - p.z, 0, p.z - rect.z1);
    if (group.current) group.current.visible = Math.hypot(dx, dz, p.y) >= r;
  });
  return <group ref={group}>{children}</group>;
}

export type Lamp = { at: [number, number, number]; color: THREE.ColorRepresentation; on: () => boolean; size?: number };

/** Status lamps: one mesh, checked a few times a second. */
export function Lamps({ list }: { list: Lamp[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.SphereGeometry(1, 8, 6), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []);
  const lit = useMemo(() => list.map((l) => new THREE.Color(l.color).multiplyScalar(2.4)), [list]);
  const off = useMemo(() => list.map((l) => new THREE.Color(l.color).multiplyScalar(0.12)), [list]);
  const last = useRef(0);
  useLayoutEffect(() => {
    const m = ref.current!;
    const o = new THREE.Object3D();
    list.forEach((l, i) => {
      o.position.set(...l.at);
      o.scale.setScalar(l.size ?? 0.03);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, off[i]);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [list, off]);
  useFrame((s) => {
    if (s.clock.elapsedTime - last.current < 0.25) return;
    last.current = s.clock.elapsedTime;
    const m = ref.current;
    if (!m) return;
    list.forEach((l, i) => m.setColorAt(i, l.on() ? lit[i] : off[i]));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, list.length]} />;
}

/** A small repeating deterministic random number, for things that must not change when rebuilt. */
export const hash2 = (a: number, b: number) => {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
