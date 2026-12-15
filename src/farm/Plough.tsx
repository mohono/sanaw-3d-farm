import { Guidance } from "../showcase/Guidance";
import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { TRACTOR_GLARE } from "./Baler";
import { Merged } from "./Combine";
import { emitDust } from "./Dust";
import { Glare, MachineBeam } from "./Lights";
import { ploughUniform } from "./plough";
import { buildPlough, ploughParts, ploughReach } from "./ploughModel";
import { farm } from "./state";
import { buildRowTractor, rowTractor } from "./tractorModel";
import { fleetMaterials } from "../kit/livery";
import { castMovingShadow, markMoving, receiveMovingShadow } from "../kit/movingShadow";
import { groundPose } from "../kit/pose";

// The two ploughing outfits on the front of Field A: each a row tractor with a reversible plough
// on its hitch. The hitch lifts the plough at the headland, the beam turns over during the loop
// turn, and in the ground it rolls the soil off its mouldboards and raises a little dust.

let soilMat: THREE.MeshStandardMaterial | null = null;
const soilMaterial = () => (soilMat ??= receiveMovingShadow(new THREE.MeshStandardMaterial({ color: "#35281d", roughness: 1, side: THREE.DoubleSide })));

function Outfit({ team, t, pl }: { team: number; t: ReturnType<typeof buildRowTractor>; pl: ReturnType<typeof buildPlough> }) {
  const mats = fleetMaterials();
  const beacon = useMemo(() => mats.amber.clone(), [mats]);
  const root = useRef<THREE.Group>(null);
  const hitch = useRef<THREE.Group>(null);
  const beam = useRef<THREE.Group>(null);
  const gauge = useRef<THREE.Group>(null);
  const gaugeSpin = useRef<THREE.Group>(null);
  const soil = useRef<THREE.Mesh>(null);
  const wheels = useRef<(THREE.Group | null)[]>([]);
  const G = ploughParts.gauge, R = rowTractor;

  useLayoutEffect(() => {
    if (root.current) markMoving(root.current);
  }, []);

  useFrame((_, delta) => {
    const st = farm.plough?.[team];
    if (!st || !root.current) return;
    const pose = groundPose(st.x, st.z, st.fx, st.fz, R.wheelbase, 0.01, R.rear.z);
    root.current.position.set(st.x, pose.y, st.z);
    root.current.rotation.set(pose.roll, pose.yaw, pose.pitch, "YZX");
    wheels.current.forEach((w, i) => w && (w.rotation.z = ((i % 2 ? 1 : -1) * st.s) / (i < 2 ? R.rear.r : R.front.r)));
    beacon.emissiveIntensity = 0.35 + 3.2 * Math.pow(Math.max(0, Math.cos((performance.now() / 1000) * (5.7 + team) + team * 2)), 10);

    // the hitch raises it, tail up; the beam turns over on its axis
    const side = Math.cos(st.flip);
    if (hitch.current) {
      hitch.current.position.y = ploughParts.y + st.lift * ploughParts.lift;
      hitch.current.rotation.z = -0.07 * st.lift;
    }
    if (beam.current) beam.current.rotation.x = st.flip;
    // the depth wheel stays under the beam's tail, whichever way up the beam is
    if (gauge.current) gauge.current.position.z = -side * G.z;
    if (gaugeSpin.current) gaugeSpin.current.rotation.z = -st.s / G.r;
    if (soil.current) {
      soil.current.visible = st.working;
      soil.current.scale.z = side < 0 ? -1 : 1;
    }
    castMovingShadow(st.x - st.fx * 1.5, pose.y + 1.6, st.z - st.fz * 1.5, 7.5);

    // dry July soil: a little dust where it falls off the mouldboards
    const dt = Math.min(delta, 0.1);
    if (st.working && Math.random() < dt * 7) {
      const u = Math.random(), back = ploughReach.first + (ploughReach.last - ploughReach.first) * u, across = (0.6 - 1.2 * u + 0.25) * side;
      emitDust(st.x - st.fx * back - st.fz * across, pose.y + 0.15, st.z - st.fz * back + st.fx * across, -st.fx * 0.25, 0.3, -st.fz * 0.25, 2.2 + Math.random() * 1.6, 0.6, 2.6, 0);
    }
  });

  return (
    <group ref={root} name={`plough-${team}`}>
      <Guidance/>
      <Merged parts={t.parts} />
      {[[0, R.rear.r, R.rear.z], [0, R.rear.r, -R.rear.z], [R.wheelbase, R.front.r, R.front.z], [R.wheelbase, R.front.r, -R.front.z]].map(([x, y, z], i) => (
        <group key={i} position={[x, y, z]} rotation={[z < 0 ? Math.PI : 0, 0, 0]}>
          <group ref={(g) => void (wheels.current[i] = g)}>
            <mesh geometry={(i < 2 ? t.rearWheel : t.frontWheel).tyre} material={mats.rubber} receiveShadow />
            <mesh geometry={(i < 2 ? t.rearWheel : t.frontWheel).rim} material={mats.paint} receiveShadow />
          </group>
        </group>
      ))}
      <mesh position={R.beacon} material={beacon}>
        <cylinderGeometry args={[0.08, 0.09, 0.14, 12]} />
      </mesh>
      <MachineBeam at={[1.0, 2.97, 0]} pitch={0.28} len={12} r0={0.55} r1={4.4} />
      <Glare spots={TRACTOR_GLARE} />
      <group ref={hitch} position={[ploughParts.x, ploughParts.y, 0]}>
        <Merged parts={pl.fixed} />
        <group ref={beam}>
          <Merged parts={pl.turning} />
        </group>
        <group ref={gauge} position={[G.x, G.r - ploughParts.y, -G.z]}>
          <group ref={gaugeSpin}>
            <mesh geometry={pl.gauge.tyre} material={mats.rubber} receiveShadow />
            <mesh geometry={pl.gauge.rim} material={mats.paint} receiveShadow />
          </group>
        </group>
      </group>
      <mesh ref={soil} geometry={pl.soil} material={soilMaterial()} position={[ploughParts.x, 0, 0]} receiveShadow visible={false} />
    </group>
  );
}

export function Plough() {
  const t = useMemo(buildRowTractor, []);
  const pl = useMemo(buildPlough, []);
  useFrame(() => {
    const p = farm.plough;
    if (p) ploughUniform.value.set(p[0].progress, p[1].progress);
  }, -2);
  return (
    <group name="plough">
      <Outfit team={0} t={t} pl={pl} />
      <Outfit team={1} t={t} pl={pl} />
    </group>
  );
}
