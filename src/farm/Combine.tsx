import { Guidance } from "../showcase/Guidance";
import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { buildCombine, combine } from "./combineModel";
import { farm, streams } from "./state";
import { emitDust } from "./Dust";
import { Glare, MachineBeam } from "./Lights";
import type { GlareSpot } from "../kit/glow";
import { castMovingShadow, markMoving } from "../kit/movingShadow";
import { groundPose } from "../kit/pose";
import { fleetMaterials, heapGeometry, type Finish } from "../kit/livery";
import { crawlerLugMatrices } from "../kit/running";

// The combine at work: it follows the route, sits on the ground under its tracks and wheels,
// and everything on it that turns, turns: the reel (its tips a little faster than the ground
// speed), the tracks and wheels with the distance driven, the rear wheels steering it round
// the headland turns, the spreader discs, the radiator's rotary screen, the beacons. While it
// cuts it raises dust at the header and throws chaff from the spreader.

/** Every merged part of a model as meshes, one per finish. */
export function Merged({ parts }: { parts: Map<Finish, THREE.BufferGeometry> }) {
  const mats = fleetMaterials();
  return (
    <>
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={mats[k]} receiveShadow />
      ))}
    </>
  );
}

const LUG_PITCH = 0.21;
/** The lit lamps: the cab-roof work bar, the headlights on the cab front, the rear work lamps. */
const GLARE: GlareSpot[] = [
  ...[-0.9, 0, 0.9].map((z): GlareSpot => ({ p: [2.43, 3.84, z], n: [1, -0.25, 0], size: 1.5 })),
  ...[-1, 1].map((s): GlareSpot => ({ p: [2.17, 2.29, s * 0.7], n: [1, 0, 0], size: 1.8 })),
  ...[-1, 1].map((s): GlareSpot => ({ p: [-5.22, 3.36, s * 0.7], n: [-1, -0.1, 0], size: 1.5 })),
];

export function Combine() {
  const model = useMemo(buildCombine, []);
  const heap = useMemo(heapGeometry, []);
  const mats = fleetMaterials();
  const root = useRef<THREE.Group>(null);
  const reelRef = useRef<THREE.Group>(null);
  const wheels = useRef<(THREE.Group | null)[]>([]);
  const spinners = useRef<(THREE.Group | null)[]>([]);
  const discRefs = useRef<(THREE.Mesh | null)[]>([]);
  const screenRef = useRef<THREE.Mesh>(null);
  const lugs = useRef<THREE.InstancedMesh>(null);
  const beaconMats = useMemo(() => combine.beacons.map(() => mats.amber.clone()), [mats]);
  const scratch = useMemo(() => ({ m: [] as THREE.Matrix4[] }), []);
  const { reel, auger, discs, screen, rearWheel, wheelbase, tank, track } = combine;
  const lugCount = useMemo(() => crawlerLugMatrices(track.len, track.r, 0.07, LUG_PITCH, 0, 0).length * 2, [track]);
  const augerRef = useRef<THREE.Group>(null);
  const heapRef = useRef<THREE.Mesh>(null);
  const tip = useMemo(() => new THREE.Vector3(), []);

  useLayoutEffect(() => {
    if (root.current) markMoving(root.current);
  }, []);

  useFrame((_, delta) => {
    const g = root.current;
    const st = farm.combine;
    if (!g || !st) return;
    const dt = Math.min(delta, 0.1);
    // pose on the ground
    const pose = groundPose(st.x, st.z, st.fx, st.fz, 1, wheelbase, track.z);
    g.position.set(st.x, pose.y, st.z);
    g.rotation.set(pose.roll, pose.yaw, pose.pitch, "YZX");
    castMovingShadow(st.x + st.fx * 1.5, pose.y + 2, st.z + st.fz * 1.5, 11); // (the unloading auger reaches this far)

    // the unload auger swings out to the left to unload on the go; the tank empties and refills
    const L = farm.logistics;
    if (L && augerRef.current && heapRef.current) {
      augerRef.current.rotation.y = auger.stowed + (auger.out - auger.stowed) * L.combine.auger;
      const lv = L.combine.level;
      heapRef.current.scale.set((tank.x1 - tank.x0) / 2, Math.max(0.01, (tank.top - tank.floor + 0.25) * lv), tank.z - 0.04);
      g.updateMatrixWorld(true);
      streams.combineSpout.copy(augerRef.current.localToWorld(tip.set(auger.len + 0.16, -0.38, 0)));
      streams.combineFlow = L.combine.flow;
    }

    // the reel: tips 1.25× the ground speed while cutting, idling round in the turns
    const reelSpeed = (Math.max(st.v, 0.8) * 1.25) / reel.r;
    if (reelRef.current) reelRef.current.rotation.z -= reelSpeed * dt * (st.cutting ? 1 : 0.6);
    // rear wheels roll with the distance driven and steer against the turn (rear-wheel steering)
    const steer = THREE.MathUtils.clamp(-Math.atan(st.curve * wheelbase), -0.6, 0.6);
    wheels.current.forEach((w) => w && (w.rotation.y = steer));
    spinners.current.forEach((w) => w && (w.rotation.z = -st.s / rearWheel.r));
    // tracks: the lugs run round the belt (still on the ground, so backward relative to the machine)
    const lm = lugs.current;
    if (lm) {
      let i = 0;
      for (const s of [-1, 1]) {
        crawlerLugMatrices(track.len, track.r, 0.07, LUG_PITCH, -st.s, s * track.z, scratch.m);
        for (const m of scratch.m) lm.setMatrixAt(i++, m);
      }
      lm.instanceMatrix.needsUpdate = true;
    }
    discRefs.current.forEach((d, k) => d && (d.rotation.y += (k ? 1 : -1) * 16 * dt));
    if (screenRef.current) screenRef.current.rotation.y += 2.4 * dt;
    // beacons: a rotating lamp seen from outside is a flash once per turn
    const t = performance.now() / 1000;
    beaconMats.forEach((m, k) => (m.emissiveIntensity = 0.35 + 3.2 * Math.pow(Math.max(0, Math.cos(t * 7.5 + k * 2.1)), 10)));

    // dust and chaff, while the header is in the crop
    const fx = st.fx, fz = st.fz, lx = fz, lz = -fx;
    if (st.cutting) {
      if (Math.random() < dt * 22) {
        const across = (Math.random() - 0.5) * combine.header.width;
        const hx = st.x + fx * (combine.header.cutX - 0.6) + lx * across, hz = st.z + fz * (combine.header.cutX - 0.6) + lz * across;
        emitDust(hx, pose.y + 0.5, hz, fx * 0.4 + (Math.random() - 0.5) * 0.6, 0.3, fz * 0.4 + (Math.random() - 0.5) * 0.6, 4 + Math.random() * 3, 1.1, 4.2 + Math.random() * 2, 0.2);
      }
      if (Math.random() < dt * 26) {
        const side = Math.random() < 0.5 ? -1 : 1, spread = 2 + Math.random() * 3;
        const rx = st.x - fx * 5.6, rz = st.z - fz * 5.6;
        emitDust(rx, pose.y + 0.8, rz, -fx * 1.2 + lx * side * spread, 0.5, -fz * 1.2 + lz * side * spread, 3 + Math.random() * 2.5, 0.9, 3.6 + Math.random() * 1.5, 0.75);
      }
    }
    if (st.v > 0.5 && Math.random() < dt * 5) {
      const side = Math.random() < 0.5 ? -1 : 1;
      emitDust(st.x - fx * 1.2 + lx * side * track.z, pose.y + 0.2, st.z - fz * 1.2 + lz * side * track.z, -fx * 0.4, 0.15, -fz * 0.4, 2.5 + Math.random() * 1.5, 0.6, 2.4, 0.1);
    }
  });

  return (
    <group ref={root} name="combine">
      <Guidance combine/>
      <MachineBeam at={[2.46, 3.84, 0]} pitch={0.3} len={13} r0={0.75} r1={5.2} />
      <Glare spots={GLARE} />
      <Merged parts={model.parts} />
      <instancedMesh ref={lugs} args={[model.front.lug, mats.rubber, lugCount]} receiveShadow frustumCulled={false} />
      <group ref={reelRef} position={[reel.x, reel.y, 0]}>
        <Merged parts={model.reel} />
      </group>
      <group ref={augerRef} position={[auger.x, auger.y, auger.z]} rotation-y={auger.stowed}>
        <Merged parts={model.auger} />
      </group>
      {[-1, 1].map((s, i) => (
        <group key={s} ref={(w) => void (wheels.current[i] = w)} position={[-wheelbase, rearWheel.r, s * rearWheel.z]}>
          <group ref={(w) => void (spinners.current[i] = w)}>
            <mesh geometry={model.rear.tyre} material={mats.rubber} receiveShadow />
            <mesh geometry={model.rear.rim} material={mats.rim} receiveShadow />
          </group>
        </group>
      ))}
      {[-1, 1].map((s, i) => (
        <mesh key={s} ref={(d) => void (discRefs.current[i] = d)} geometry={model.disc} material={mats.chassis} position={[discs.x, discs.y, s * discs.z]} />
      ))}
      <mesh ref={screenRef} geometry={model.screen} material={mats.black} position={[screen.x, screen.y, 0]} />
      {combine.beacons.map((b, i) => (
        <mesh key={i} position={b} material={beaconMats[i]}>
          <cylinderGeometry args={[0.09, 0.1, 0.18, 14]} />
        </mesh>
      ))}
      {/* the grain heaped in the tank, under the open lids */}
      <mesh ref={heapRef} geometry={heap} position={[(tank.x0 + tank.x1) / 2, tank.floor, 0]} material={mats.grain} receiveShadow />
    </group>
  );
}
