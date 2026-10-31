import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Merged } from "./Combine";
import { emitDust } from "./Dust";
import { Glare, MachineBeam } from "./Lights";
import type { GlareSpot } from "../kit/glow";
import { truckAt } from "./logistics";
import { groundPose } from "../kit/pose";
import { farm, streams } from "./state";
import { buildTruck, tarpGeometry, truck } from "./truckModel";
import { fleetMaterials } from "../kit/livery";
import { castMovingShadow, markMoving } from "../kit/movingShadow";

/** The headlights in the bumper corners. */
const GLARE: GlareSpot[] = [-1, 1].map((s) => ({ p: [5.46, 1.03, s * 0.86], n: [1, 0, 0], size: 2.0 }));

// The grain truck on its rounds: the tractor unit drives, the trailer follows on its kingpin;
// wheels turn with the distance driven, the roll tarp winds shut before it leaves the field and
// open again when it is back, and on the pit the hopper gates open and the load runs out.

export function Truck() {
  const m = useMemo(buildTruck, []);
  const tarp = useMemo(tarpGeometry, []);
  const mats = fleetMaterials();
  const tarpMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#2f3a33", roughness: 0.85, side: THREE.DoubleSide }), []);
  const root = useRef<THREE.Group>(null);
  const unit = useRef<THREE.Group>(null);
  const trl = useRef<THREE.Group>(null);
  const wheels = useRef<(THREE.Group | null)[]>([]);
  const heap = useRef<THREE.Mesh>(null);
  const panel = useRef<THREE.Mesh>(null);
  const roll = useRef<THREE.Mesh>(null);
  const v = useMemo(() => new THREE.Vector3(), []);

  /** Every wheel: which body it hangs on, where, which way its outer face looks, single or twin. */
  const wheelSpots = useMemo(() => {
    const out: { on: "unit" | "trailer"; x: number; z: number; flip: boolean; dual: boolean }[] = [];
    for (const s of [-1, 1]) {
      out.push({ on: "unit", x: truck.frontAxle, z: s * 1.02, flip: s < 0, dual: false });
      for (const x of truck.driveAxles) out.push({ on: "unit", x, z: s * 1.2, flip: s < 0, dual: true });
      for (const x of truck.trailer.axles) out.push({ on: "trailer", x, z: s * 1.18, flip: s < 0, dual: true });
    }
    return out;
  }, []);

  useLayoutEffect(() => {
    if (root.current) markMoving(root.current);
  }, []);

  useFrame((_, delta) => {
    const L = farm.logistics;
    if (!L || !unit.current || !trl.current) return;
    const { s, v: speed, level, tarp: closed, gates, flow } = L.truck;
    const p = truckAt(s);
    const pu = groundPose(p.kx, p.kz, p.unit[0], p.unit[1], truck.frontAxle, 0.65, 1.0);
    unit.current.position.set(p.kx, pu.y, p.kz);
    unit.current.rotation.set(pu.roll, pu.yaw, pu.pitch, "YZX");
    const pt = groundPose(p.kx, p.kz, p.trailer[0], p.trailer[1], 0, -truck.trailer.axles[0] + 0.6, 1.0);
    trl.current.position.set(p.kx, pt.y, p.kz);
    trl.current.rotation.set(pt.roll, pt.yaw, pt.pitch, "YZX");
    wheels.current.forEach((w) => w && (w.rotation.z = -s / truck.wheelR));
    if (heap.current) {
      const n = m.fill.length - 1;
      heap.current.geometry = m.fill[Math.round(level * n)];
      heap.current.visible = level > 0.01;
    }
    // the tarp winds across from the right rim to the left
    const half = truck.trailer.half;
    if (panel.current && roll.current) {
      panel.current.visible = closed > 0.01;
      panel.current.scale.set(1, 1, Math.max(0.001, closed));
      panel.current.position.z = half - closed * half;
      roll.current.position.z = half - closed * half * 2;
    }
    castMovingShadow(p.kx - p.trailer[0] * 4, pt.y + 2, p.kz - p.trailer[1] * 4, 11);

    root.current!.updateMatrixWorld(true);
    streams.truckHeapTop.copy(trl.current.localToWorld(v.set(-6, truck.trailer.floor + Math.min(1, level / 0.82) * (truck.trailer.top - truck.trailer.floor) + Math.max(0, level - 0.82) * 3, 0)));
    truck.trailer.hoppers.forEach((hx, i) => streams.gates[i].copy(trl.current!.localToWorld(v.set(hx, 0.5, 0))));
    streams.gateFlow = flow && gates > 0.5;

    // dust behind the wheels on the farm tracks, and up out of the pit as the grain drops in
    const dt = Math.min(delta, 0.1);
    if (speed > 2 && Math.random() < dt * speed * 1.4) {
      const a = truck.trailer.axles[1] - 0.6, side = Math.random() < 0.5 ? -1 : 1;
      const w = trl.current.localToWorld(v.set(a, 0.3, side * 1.2));
      emitDust(w.x, w.y, w.z, -p.trailer[0] * 0.6, 0.25, -p.trailer[1] * 0.6, 3 + Math.random() * 2, 0.9, 3.4 + speed * 0.25, 0.05);
    }
    if (streams.gateFlow && Math.random() < dt * 6) {
      const g = streams.gates[Math.random() < 0.5 ? 0 : 1];
      emitDust(g.x + (Math.random() - 0.5) * 2, pt.y + 0.1, g.z + (Math.random() - 0.5) * 2.6, (Math.random() - 0.5) * 0.8, 0.5, (Math.random() - 0.5) * 0.8, 3, 0.7, 3.2, 0.35);
    }
  });

  const wheelsOn = (on: "unit" | "trailer") =>
    wheelSpots.map((w, i) =>
      w.on !== on ? null : (
        <group key={i} position={[w.x, truck.wheelR, w.z]} rotation-y={w.flip ? Math.PI : 0}>
          <group ref={(r) => void (wheels.current[i] = r)}>
            <mesh geometry={(w.dual ? m.dual : m.front).tyre} material={mats.rubber} receiveShadow />
            <mesh geometry={(w.dual ? m.dual : m.front).rim} material={mats.steel} receiveShadow />
          </group>
        </group>
      ),
    );

  return (
    <group ref={root} name="grain-truck">
      <group ref={unit}>
        {[-1, 1].map((s) => (
          <MachineBeam key={s} at={[5.47, 1.03, s * 0.86]} pitch={0.06} len={16} r0={0.18} r1={2.6} yaw={-s * 0.04} />
        ))}
        <Glare spots={GLARE} />
        <Merged parts={m.unit} />
        {wheelsOn("unit")}
      </group>
      <group ref={trl}>
        <Merged parts={m.trailer} />
        {wheelsOn("trailer")}
        <mesh ref={heap} geometry={m.fill[0]} material={mats.grain} receiveShadow />
        <mesh ref={panel} geometry={tarp.panel} material={tarpMat} receiveShadow />
        <mesh ref={roll} geometry={tarp.roll} material={mats.black} />
      </group>
    </group>
  );
}
