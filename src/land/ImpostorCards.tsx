import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { heightAt } from "./terrain";
import { rng } from "./Wheat";
import { wind, windGLSL } from "./wind";
import { refreshShadows } from "../perf";
import { cardGLSL, type Impostor } from "./impostor";
import { sunDirection } from "./SkyDome";

export type CardSpot = { x: number; z: number; /** world height of the object */ h: number };


/** The rotation each copy is drawn at: shared by the cards and their near 3D meshes, so the switch doesn't pop. */
export function spotRotations(spots: CardSpot[], seed: number) {
  const r = rng(seed + 7);
  return Float32Array.from(spots, () => r() * Math.PI * 2);
}

/** Turn the vertex/fragment stages of a material into an impostor card facing `eye`. */
function asCard(m: THREE.Material, eye: string, sway: number, nearHide: { value: number }) {
  m.customProgramCacheKey = () => `card-${eye}-${sway}`;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.uniforms.uTime;
    sh.uniforms.uNearHide = nearHide;
    sh.uniforms.uSun = { value: sunDirection() };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nuniform float uTime;\nuniform float uNearHide;\nuniform vec3 uSun;\n${windGLSL}\n${cardGLSL}`)
      .replace(
        "#include <project_vertex>",
        `vec3 cardCenter = instanceMatrix[3].xyz;
        float cardSize = length(instanceMatrix[0].xyz);
        vec3 wp = cardPosition(cardCenter, cardSize, ${eye}, position.xy);
        float h = position.y + 0.5;
        wp.x += gustAt(cardCenter.xz, uTime) * h * h * cardSize * ${sway.toFixed(3)};
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        // close to the camera the real 3D object is drawn instead
        if (distance(cameraPosition, cardCenter) < uNearHide) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vUvA;\nvarying vec2 vUvB;\nvarying float vBlend;")
      .replace(
        "#include <map_fragment>",
        // blend the two nearest baked views only in a narrow band; elsewhere one fetch is enough
        `float wB = smoothstep(0.35, 0.65, vBlend);
        vec4 texel = wB < 0.01 ? texture2D(map, vUvA) : wB > 0.99 ? texture2D(map, vUvB) : mix(texture2D(map, vUvA), texture2D(map, vUvB), wB);
        diffuseColor *= texel;`,
      );
  };
  return m;
}

/**
 * Many copies of one impostor: one instanced card each. Each card faces the camera and shows
 * the baked view nearest the camera's direction, so orbiting all the way round and looking
 * down from above both look right. Cards sway in the shared wind and cast cut-out shadows
 * (the shadow pass turns them toward the sun).
 */
export function ImpostorCards({
  imp,
  objectHeight,
  spots,
  seed,
  sway = 0.02,
  brightness = 1,
  nearRadius = 40,
}: {
  imp: Impostor;
  objectHeight: number;
  spots: CardSpot[];
  seed: number;
  sway?: number;
  /** overall tint, to sit the baked cards in the scene light */
  brightness?: number;
  /** within this distance of the camera the real 3D object replaces the card */
  nearRadius?: number;
}) {
  const nearHide = useMemo(() => ({ value: nearRadius }), [nearRadius]);
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.setAttribute("aRot", new THREE.InstancedBufferAttribute(spotRotations(spots, seed), 1));
    return g;
  }, [spots, seed]);
  const material = useMemo(() => asCard(new THREE.MeshBasicMaterial({ map: imp.atlas, alphaTest: 0.4, side: THREE.DoubleSide }), "cameraPosition", sway, nearHide), [imp, sway, nearHide]);
  const depth = useMemo(
    () => asCard(new THREE.MeshDepthMaterial({ map: imp.atlas, alphaTest: 0.4, depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), "cardCenter + uSun * 1000.0", sway, nearHide),
    [imp, sway, nearHide],
  );

  useLayoutEffect(() => {
    const mesh = ref.current!;
    const r = rng(seed);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), tint = new THREE.Color();
    spots.forEach((s, i) => {
      const k = s.h / objectHeight;
      const size = imp.radius * 2 * k;
      m.compose(new THREE.Vector3(s.x, heightAt(s.x, s.z) - 0.2 + imp.centerY * k, s.z), q, new THREE.Vector3(size, size, size));
      mesh.setMatrixAt(i, m);
      const l = (0.86 + r() * 0.28) * brightness;
      mesh.setColorAt(i, tint.setRGB(l, l * (0.97 + r() * 0.06), l * (0.9 + r() * 0.1)));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    refreshShadows();
  }, [imp, objectHeight, spots, seed, brightness]);

  return (
    <group>
      <instancedMesh ref={ref} args={[geometry, material, spots.length]} castShadow customDepthMaterial={depth} />
      <NearMeshes imp={imp} objectHeight={objectHeight} spots={spots} seed={seed} radius={nearRadius} />
    </group>
  );
}

/**
 * The real 3D objects for the copies near the camera. A spatial grid finds the copies within
 * reach every few frames; their matrices are written into capped instanced meshes (one per part).
 * They don't cast into the (static) shadow map: the cards already cast those shadows.
 */
function NearMeshes({ imp, objectHeight, spots, seed, radius }: { imp: Impostor; objectHeight: number; spots: CardSpot[]; seed: number; radius: number }) {
  const CELL = 20;
  const reach = radius + 3; // a little overlap with the cards, so there is never a gap
  const data = useMemo(() => {
    const rot = spotRotations(spots, seed);
    const mats: THREE.Matrix4[] = [];
    const centers: THREE.Vector3[] = [];
    const grid = new Map<string, number[]>();
    spots.forEach((s, i) => {
      const k = s.h / objectHeight;
      const y = heightAt(s.x, s.z) - 0.2;
      mats.push(new THREE.Matrix4().compose(new THREE.Vector3(s.x, y, s.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot[i]), new THREE.Vector3(k, k, k)));
      centers.push(new THREE.Vector3(s.x, y + imp.centerY * k, s.z));
      const key = `${Math.floor(s.x / CELL)},${Math.floor(s.z / CELL)}`;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key)!.push(i);
    });
    // most copies that can ever be within reach at once (dense rows: ~1 per 14 m²)
    const capacity = Math.min(spots.length, 700);
    return { mats, centers, grid, capacity };
  }, [imp, objectHeight, spots, seed, reach]);

  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const last = useRef(new THREE.Vector3(1e9, 0, 0));
  const frame = useRef(0);

  useFrame(({ camera }) => {
    if (frame.current++ % 4 !== 0 || camera.position.distanceTo(last.current) < 1.5) return;
    last.current.copy(camera.position);
    const { x, z } = camera.position;
    const picked: number[] = [];
    const c0 = Math.floor((x - reach) / CELL), c1 = Math.floor((x + reach) / CELL);
    const r0 = Math.floor((z - reach) / CELL), r1 = Math.floor((z + reach) / CELL);
    for (let i = c0; i <= c1; i++)
      for (let j = r0; j <= r1; j++)
        for (const idx of data.grid.get(`${i},${j}`) ?? []) {
          if (picked.length >= data.capacity) break;
          if (data.centers[idx].distanceTo(camera.position) < reach) picked.push(idx);
        }
    for (const mesh of refs.current) {
      if (!mesh) continue;
      picked.forEach((idx, n) => mesh.setMatrixAt(n, data.mats[idx]));
      mesh.count = picked.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {imp.parts.map((p, i) => (
        <instancedMesh
          key={i}
          ref={(m) => void (refs.current[i] = m)}
          args={[p.geometry, p.material, data.capacity]}
          count={0}
          frustumCulled={false}
          receiveShadow
        />
      ))}
    </group>
  );
}
