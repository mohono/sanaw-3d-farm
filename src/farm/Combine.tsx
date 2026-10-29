import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { buildCombine, combine } from "./combineModel";
import { cutFront } from "./harvest";
import { groundPose } from "./pose";
import { fleetMaterials, heapGeometry, type Finish } from "../kit/livery";
import { crawlerLugMatrices } from "../kit/running";
import { refreshShadows } from "../perf";

// The combine on the farm. For now it stands where the harvest has got to: its header at the
// cut edge of the pass being worked, facing along the pass.

/** Every merged part of a model as meshes, one per finish. */
function Merged({ parts }: { parts: Map<Finish, THREE.BufferGeometry> }) {
  const mats = fleetMaterials();
  return (
    <>
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={mats[k]} castShadow receiveShadow />
      ))}
    </>
  );
}

function Lugs({ geometry }: { geometry: THREE.BufferGeometry }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const { track } = combine;
  const list = useMemo(() => [-1, 1].flatMap((s) => crawlerLugMatrices(track.len, track.r, 0.07, 0.21, 0, s * track.z).map((m) => m.clone())), [track]);
  useLayoutEffect(() => {
    const m = ref.current!;
    list.forEach((mx, i) => m.setMatrixAt(i, mx));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [list]);
  return <instancedMesh ref={ref} args={[geometry, fleetMaterials().rubber, list.length]} castShadow receiveShadow />;
}

export function Combine() {
  const model = useMemo(buildCombine, []);
  const heap = useMemo(heapGeometry, []);
  const mats = fleetMaterials();
  const pose = useMemo(() => {
    const f = cutFront();
    const fx = 0, fz = f.dir;
    const x = f.x - fx * combine.header.cutX, z = f.z - fz * combine.header.cutX;
    return { x, z, ...groundPose(x, z, fx, fz, 0, combine.wheelbase, combine.track.z) };
  }, []);
  useLayoutEffect(() => refreshShadows(), []);
  const { reel, auger, discs, screen, rearWheel, wheelbase, tank } = combine;
  const fill = 0.78;

  return (
    <group name="combine" position={[pose.x, pose.y, pose.z]} rotation={[pose.roll, pose.yaw, pose.pitch, "YZX"]}>
      <Merged parts={model.parts} />
      <Lugs geometry={model.front.lug} />
      <group position={[reel.x, reel.y, 0]} rotation-z={0.3}>
        <Merged parts={model.reel} />
      </group>
      <group position={[auger.x, auger.y, auger.z]} rotation-y={auger.stowed}>
        <Merged parts={model.auger} />
      </group>
      {[-1, 1].map((s) => (
        <group key={s} position={[-wheelbase, rearWheel.r, s * rearWheel.z]}>
          <mesh geometry={model.rear.tyre} material={mats.rubber} castShadow receiveShadow />
          <mesh geometry={model.rear.rim} material={mats.rim} castShadow receiveShadow />
        </group>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={model.disc} material={mats.chassis} position={[discs.x, discs.y, s * discs.z]} castShadow />
      ))}
      <mesh geometry={model.screen} material={mats.black} position={[screen.x, screen.y, 0]} />
      {combine.beacons.map((b, i) => (
        <mesh key={i} position={b} material={mats.amber}>
          <cylinderGeometry args={[0.09, 0.1, 0.18, 14]} />
        </mesh>
      ))}
      {/* the grain heaped in the tank, under the open lids */}
      <mesh geometry={heap} position={[(tank.x0 + tank.x1) / 2, tank.floor, 0]} scale={[(tank.x1 - tank.x0) / 2, (tank.top - tank.floor + 0.25) * fill, tank.z - 0.04]} material={mats.grain} receiveShadow />
    </group>
  );
}
