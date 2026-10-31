import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { yardPlan } from "./layout";
import { beamGeometry, beamMaterial, glareGeometry, glareMaterial, lightPool, noMovingShadow, softDisc, type GlareSpot } from "../kit/glow";
import { groundAt } from "../land/terrain";

// Golden hour on the farm: the sun is six degrees up and going, the machines have their work
// lights on and the yard floods have come on. What shows of it: soft beams ahead of the
// machines that the dust drifts through, and under each yard light a faint cone and a warm
// pool on the concrete.

let machineMat: THREE.ShaderMaterial | null = null;
let floodMat: THREE.ShaderMaterial | null = null;
const WARM = "#ffe2b8";

/**
 * A work lamp's beam on a machine (in the machine's own frame): from the lamp at `at`, aimed
 * forward (+x) and turned by `yaw`, dipped `pitch` radians below level.
 */
export function MachineBeam({ at, pitch, len, r0, r1, yaw = 0 }: { at: [number, number, number]; pitch: number; len: number; r0: number; r1: number; yaw?: number }) {
  machineMat ??= beamMaterial(WARM, 0.085);
  const mat = machineMat;
  const geo = useMemo(() => beamGeometry(len, r0, r1), [len, r0, r1]);
  return (
    <mesh ref={(m) => void (m && noMovingShadow(m))} geometry={geo} material={mat} position={at} rotation={[0, yaw, -pitch, "YZX"]} renderOrder={2} frustumCulled={false} />
  );
}

let glareMat: THREE.ShaderMaterial | null = null;
/** Glare round a set of lit lamps (in the frame of whatever group holds it). */
export function Glare({ spots }: { spots: GlareSpot[] }) {
  glareMat ??= glareMaterial("#fff1d8", 1.25);
  const geo = useMemo(() => glareGeometry(spots), [spots]);
  return <points ref={(m) => void (m && noMovingShadow(m))} geometry={geo} material={glareMat} renderOrder={3} frustumCulled={false} />;
}

/** Keeps the glare's size in metres whatever the viewport. */
export function GlareScale() {
  useFrame(({ size, camera, gl }) => {
    if (!glareMat) return;
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 40;
    glareMat.uniforms.scale.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
  });
  return null;
}

/** The yard floods: a faint cone from each head down to the yard, and the warm pool it throws. */
export function YardLights() {
  const { pools, beams, glare } = useMemo(() => {
    const disc = softDisc([1, 0.8, 0.5, 0.2, 0]);
    const pool = lightPool("#ffd29a", 0.2);
    floodMat ??= beamMaterial(WARM, 0.05);
    const pools: { geo: THREE.BufferGeometry; mat: THREE.Material; pos: THREE.Vector3; scale: [number, number, number] }[] = [];
    const beams: { geo: THREE.BufferGeometry; pos: THREE.Vector3; quat: THREE.Quaternion }[] = [];
    for (const [x, z, aim] of yardPlan.lights) {
      const head = new THREE.Vector3(x, groundAt(x, z) + 11.55, z + aim * 0.1);
      const spot = new THREE.Vector3(x, groundAt(x, z + aim * 9), z + aim * 9);
      pools.push({ geo: disc, mat: pool, pos: spot.clone().setY(spot.y + 0.1), scale: [19, 1, 15] });
      const d = spot.clone().sub(head), len = d.length();
      beams.push({ geo: beamGeometry(len, 0.35, 7.5), pos: head, quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize()) });
    }
    const glare: GlareSpot[] = yardPlan.lights.flatMap(([x, z, aim]) => [-0.5, 0.5].map((dx): GlareSpot => ({ p: [x + dx, groundAt(x, z) + 11.56, z + aim * 0.1], n: [0, -0.75, aim * 0.66], size: 2.6 })));
    return { pools, beams, glare };
  }, []);
  return (
    <group name="yard-light">
      <Glare spots={glare} />
      <GlareScale />
      {pools.map((p, i) => (
        <mesh key={"p" + i} geometry={p.geo} material={p.mat} position={p.pos} scale={p.scale} renderOrder={2} />
      ))}
      {beams.map((b, i) => (
        <mesh key={"b" + i} geometry={b.geo} material={floodMat!} position={b.pos} quaternion={b.quat} renderOrder={2} />
      ))}
    </group>
  );
}
