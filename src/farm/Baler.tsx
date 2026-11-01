import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { baler, balerBales } from "./baler";
import { balerParts, buildBaler, buildReel, buildTailgate } from "./balerModel";
import { Merged } from "./Combine";
import { emitDust } from "./Dust";
import { Glare, MachineBeam } from "./Lights";
import { groundPose } from "../kit/pose";
import { farm } from "./state";
import { buildRowTractor, rowTractor } from "./tractorModel";
import { farmClock } from "../kit/clock";
import { CYCLE, REGROW_START } from "./route";
import type { GlareSpot } from "../kit/glow";
import { fleetMaterials } from "../kit/livery";
import { castMovingShadow, markMoving } from "../kit/movingShadow";
import { baleMaterials } from "../land/HayBales";
import { sunDirection } from "../land/SkyDome";
import { groundAt } from "../land/terrain";
import { noMovingShadow, shadowPatch } from "../kit/glow";

// The baler at work behind the combine: the tractor drives the windrow between its wheels, the
// pickup reel turns and lifts the straw in (chaff flying off it), and at each bale it stops,
// the tailgate swings up, the bale rolls out over the kicker onto the stubble and the gate
// closes. The bales lie where they fell until the block grows back.

export const TRACTOR_GLARE: GlareSpot[] = [
  ...[-1, 1].map((s): GlareSpot => ({ p: [rowTractor.wheelbase + 0.78, 1.62, s * 0.36], n: [1, 0, 0], size: 1.6 })),
  ...[-1, 1].map((s): GlareSpot => ({ p: [0.97, 2.97, s * 0.5], n: [1, -0.2, 0], size: 1.4 })),
];
/** Each bale's own moment to vanish as the block grows back (the regrow is patchy). */
const goneAt = balerBales.map((b) => REGROW_START + 4 + (Math.abs(Math.sin(b.x * 12.9898 + b.z * 78.233)) % 1) * 34);
const ROLL = 1.2;

/** A bale's shadow in this low sun: a long strip on the ground, away from the sun, fading toward its end (unit width, along +x from x = 0). */
function baleShadowGeometry(len: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-0.4, 0, -0.5, -0.4, 0, 0.5, len * 0.7, 0, -0.5, len * 0.7, 0, 0.5, len, 0, -0.42, len, 0, 0.42], 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.8, 1, 1, 1, 0.8, 1, 1, 1, 0, 1, 1, 1, 0], 4));
  g.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4]);
  return g;
}
const BALE_SHADOW = (baler.baleR * 2) / Math.tan(Math.asin(sunDirection().y));
const UP = new THREE.Vector3(0, 1, 0), spinQ = new THREE.Quaternion();

export function Baler() {
  const t = useMemo(buildRowTractor, []);
  const b = useMemo(buildBaler, []);
  const gate = useMemo(buildTailgate, []);
  const reel = useMemo(buildReel, []);
  const mats = fleetMaterials();
  const beacon = useMemo(() => mats.amber.clone(), [mats]);
  const root = useRef<THREE.Group>(null);
  const trac = useRef<THREE.Group>(null);
  const bal = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  const reelRef = useRef<THREE.Group>(null);
  const wheels = useRef<(THREE.Group | null)[]>([]);
  const bwheels = useRef<(THREE.Group | null)[]>([]);
  const bales = useRef<THREE.InstancedMesh>(null);
  const baleGeo = useMemo(() => new THREE.CylinderGeometry(baler.baleR, baler.baleR, baler.baleLen, 24, 1, false), []);
  // each bale's shadow, worked out once: bales lie still, and only the machines need the moving shadow map
  const shadows = useRef<THREE.InstancedMesh>(null);
  const shadowGeo = useMemo(() => baleShadowGeometry(BALE_SHADOW), []);
  const shadowMat = useMemo(() => shadowPatch(0.42), []);
  const shadowAt = useMemo(() => {
    const sun = sunDirection(), l = Math.hypot(sun.x, sun.z), dx = -sun.x / l, dz = -sun.z / l;
    return balerBales.map((bl) => {
      // across the sun's rays the bale's width lies between its length and its diameter, by how it lies
      const w = Math.abs(Math.cos(bl.h) * dz - Math.sin(bl.h) * dx) * baler.baleR * 2 + Math.abs(Math.cos(bl.h) * dx + Math.sin(bl.h) * dz) * baler.baleLen;
      const y0 = groundAt(bl.x, bl.z), y1 = groundAt(bl.x + dx * BALE_SHADOW, bl.z + dz * BALE_SHADOW);
      const xAxis = new THREE.Vector3(dx * BALE_SHADOW, y1 - y0, dz * BALE_SHADOW).normalize(), zAxis = new THREE.Vector3(-dz, 0, dx), yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis);
      return new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis).scale(new THREE.Vector3(1, 1, w)).setPosition(bl.x, y0 + 0.07, bl.z);
    });
  }, []);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1) }), []);

  useLayoutEffect(() => {
    if (root.current) markMoving(root.current);
  }, []);

  useFrame((_, delta) => {
    const st = farm.baler;
    if (!st || !trac.current || !bal.current) return;
    const q = st.pose, R = rowTractor;
    const pt = groundPose(q.x, q.z, q.fx, q.fz, R.wheelbase, 0.01, R.rear.z);
    trac.current.position.set(q.x, pt.y, q.z);
    trac.current.rotation.set(pt.roll, pt.yaw, pt.pitch, "YZX");
    const pb = groundPose(q.bx, q.bz, q.bfx, q.bfz, 0.6, 0.6, balerParts.wheel.z);
    bal.current.position.set(q.bx, pb.y, q.bz);
    bal.current.rotation.set(pb.roll, pb.yaw, pb.pitch, "YZX");
    // wheels turn with the distance driven; the reel turns while picking up; the tailgate swings
    // (the left wheels are mirrored, so they turn the other way in their own frame)
    wheels.current.forEach((w, i) => w && (w.rotation.z = ((i % 2 ? 1 : -1) * st.s) / (i < 2 ? R.rear.r : R.front.r)));
    bwheels.current.forEach((w, i) => w && (w.rotation.z = ((i === 0 ? 1 : -1) * st.s) / balerParts.wheel.r));
    const dt = Math.min(delta, 0.1);
    if (reelRef.current && st.baling) reelRef.current.rotation.z += dt * 9;
    if (tail.current) tail.current.rotation.z = -st.gate * 1.25;
    beacon.emissiveIntensity = 0.35 + 3.2 * Math.pow(Math.max(0, Math.cos((performance.now() / 1000) * 6.3 + 0.4)), 10);
    castMovingShadow((q.x + q.bx) / 2, pt.y + 1.8, (q.z + q.bz) / 2, 8);
    // chaff off the pickup as it lifts the windrow
    if (st.baling && Math.random() < dt * 14) {
      const px = q.bx + q.bfx * (baler.pickupX + 0.3), pz = q.bz + q.bfz * (baler.pickupX + 0.3), side = (Math.random() - 0.5) * 2;
      emitDust(px - q.bfz * side, pb.y + 0.5, pz + q.bfx * side, (Math.random() - 0.5) * 0.6, 0.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.6, 1.4 + Math.random(), 0.9, 2.5, 1);
    }

    // the bales: on the stubble from when each landed until the block grows back; the newest rolls out of the chamber
    const mesh = bales.current;
    if (!mesh) return;
    const tc = ((farmClock.t % CYCLE) + CYCLE) % CYCLE;
    let n = 0, ns = 0;
    balerBales.forEach((bl, i) => {
      if (tc >= goneAt[i] || tc < bl.t - ROLL - 1.4) return;
      if (tc >= bl.t && shadows.current) shadows.current.setMatrixAt(ns++, shadowAt[i]);
      let x = bl.x, z = bl.z, y = groundAt(x, z) + baler.baleR - 0.03, spin = 0;
      if (tc < bl.t) {
        // still in the chamber (the gate opening), then rolling out over the kicker
        const f = THREE.MathUtils.clamp((tc - (bl.t - ROLL)) / ROLL, 0, 1), e = f * f;
        const back = balerParts.chamber.x - baler.backX + baler.baleR + 0.15; // from where it lands to the chamber's centre
        const cx = bl.x + Math.cos(bl.h) * back, cz = bl.z + Math.sin(bl.h) * back;
        x = cx + (bl.x - cx) * e;
        z = cz + (bl.z - cz) * e;
        y = groundAt(x, z) + balerParts.chamber.y + (baler.baleR - 0.03 - balerParts.chamber.y) * e;
        spin = e * (back / baler.baleR);
      }
      // the bale's axis lies across the baler's heading; rolling turns it about that axis
      tmp.q.setFromUnitVectors(UP, tmp.p.set(-Math.sin(bl.h), 0, Math.cos(bl.h)));
      if (spin) tmp.q.multiply(spinQ.setFromAxisAngle(UP, spin));
      tmp.m.compose(tmp.p.set(x, y, z), tmp.q, tmp.s);
      mesh.setMatrixAt(n++, tmp.m);
    });
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (shadows.current) {
      shadows.current.count = ns;
      shadows.current.instanceMatrix.needsUpdate = true;
    }
  });

  const R = rowTractor, W = balerParts.wheel;
  return (
    <group ref={root} name="baler">
      <group ref={trac}>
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
      </group>
      <group ref={bal}>
        <Merged parts={b.parts} />
        {[-1, 1].map((s, i) => (
          <group key={s} position={[0, W.r, s * W.z]} rotation={[s < 0 ? Math.PI : 0, 0, 0]}>
            <group ref={(g) => void (bwheels.current[i] = g)}>
              <mesh geometry={b.wheel.tyre} material={mats.rubber} receiveShadow />
              <mesh geometry={b.wheel.rim} material={mats.paint} receiveShadow />
            </group>
          </group>
        ))}
        <group ref={tail} position={[balerParts.hinge[0], balerParts.hinge[1], 0]}>
          <Merged parts={gate} />
        </group>
        <group ref={reelRef} position={[balerParts.reel.x, balerParts.reel.y, 0]}>
          <Merged parts={reel} />
        </group>
      </group>
      <instancedMesh ref={bales} args={[baleGeo, baleMaterials(), balerBales.length]} receiveShadow frustumCulled={false} />
      <instancedMesh ref={(m) => { shadows.current = m; if (m) noMovingShadow(m); }} args={[shadowGeo, shadowMat, balerBales.length]} renderOrder={1} frustumCulled={false} />
    </group>
  );
}
