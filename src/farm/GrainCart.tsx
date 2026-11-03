import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { buildCart, buildTractor, cart, cartAugerGeometry, cartSpoutGeometry, cartTrackWheels, quadTrackWheels, tractor } from "./cartModel";
import { Merged } from "./Combine";
import { emitDust } from "./Dust";
import { Glare, MachineBeam } from "./Lights";
import type { GlareSpot } from "../kit/glow";
import { outfitAt } from "./logistics";
import { groundPose } from "../kit/pose";
import { farm, streams } from "./state";
import { fleetMaterials } from "../kit/livery";
import { castMovingShadow, markMoving } from "../kit/movingShadow";
import { beltLoop, loopLugMatrices } from "../kit/running";

// The grain-cart outfit on the move: the tractor's two halves steer about the articulation
// joint, the cart trails on its drawbar, the tracks run round with the distance driven, the
// corner auger swings up and over to tip into the truck, and the grain in the bin rises and falls.

const LUG_PITCH = 0.22;
/** The tractor's lit lamps: the headlights high on the hood's nose, the cab-roof work lamps. */
const GLARE: GlareSpot[] = [
  ...[-1, 1].map((s): GlareSpot => ({ p: [4.3, 2.17, s * 0.42], n: [1, 0, 0], size: 1.8 })),
  ...[-0.4, 0.4].map((z): GlareSpot => ({ p: [1.79, 3.65, z], n: [1, -0.2, 0], size: 1.5 })),
];

/** Instanced lugs for a pair of track units (left and right) round one loop, kept moving. */
function useLugs(wheels: ReturnType<typeof quadTrackWheels>, xs: number[], z: number) {
  const loop = useMemo(() => beltLoop(wheels), [wheels]);
  const count = useMemo(() => loopLugMatrices(loop, 0.07, LUG_PITCH, 0, 0).length * xs.length * 2, [loop, xs]);
  const scratch = useMemo(() => [] as THREE.Matrix4[], []);
  const shift = useMemo(() => new THREE.Matrix4(), []);
  const update = (mesh: THREE.InstancedMesh, s: number) => {
    let i = 0;
    for (const x of xs)
      for (const side of [-1, 1]) {
        loopLugMatrices(loop, 0.07, LUG_PITCH, -s, side * z, scratch);
        shift.makeTranslation(x, 0, 0);
        for (const m of scratch) mesh.setMatrixAt(i++, m.clone().premultiply(shift));
      }
    mesh.instanceMatrix.needsUpdate = true;
  };
  return { count, update };
}

export function GrainCart() {
  const t = useMemo(buildTractor, []);
  const c = useMemo(buildCart, []);
  const augerParts = useMemo(cartAugerGeometry, []);
  const spoutParts = useMemo(cartSpoutGeometry, []);
  const mats = fleetMaterials();
  const beacon = useMemo(() => mats.amber.clone(), [mats]);
  const root = useRef<THREE.Group>(null);
  const front = useRef<THREE.Group>(null);
  const rear = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const auger = useRef<THREE.Group>(null);
  const spout = useRef<THREE.Group>(null);
  const heap = useRef<THREE.Mesh>(null);
  const lugF = useRef<THREE.InstancedMesh>(null);
  const lugR = useRef<THREE.InstancedMesh>(null);
  const lugC = useRef<THREE.InstancedMesh>(null);
  const quad = useMemo(quadTrackWheels, []);
  const cartWheels = useMemo(cartTrackWheels, []);
  const lf = useLugs(quad, [tractor.trackX], tractor.trackZ);
  const lr = useLugs(quad, [-tractor.trackX], tractor.trackZ);
  const lc = useLugs(cartWheels, [0], cart.trackZ);
  const tip = useMemo(() => new THREE.Vector3(), []);

  useLayoutEffect(() => {
    if (root.current) markMoving(root.current);
  }, []);

  useFrame((_, delta) => {
    const L = farm.logistics;
    if (!L || !front.current || !rear.current || !body.current) return;
    const { s, v, level } = L.cart;
    const o = outfitAt(s);
    const { trackX, trackZ } = tractor;
    // each half sits on its own pair of tracks
    const pf = groundPose(o.jx, o.jz, o.front[0], o.front[1], trackX + 1, -(trackX - 1), trackZ);
    front.current.position.set(o.jx, pf.y, o.jz);
    front.current.rotation.set(pf.roll, pf.yaw, pf.pitch, "YZX");
    const pr = groundPose(o.jx, o.jz, o.rear[0], o.rear[1], -(trackX - 1), trackX + 1, trackZ);
    rear.current.position.set(o.jx, pr.y, o.jz);
    rear.current.rotation.set(pr.roll, pr.yaw, pr.pitch, "YZX");
    const pc = groundPose(o.cx, o.cz, o.cart[0], o.cart[1], 1.1, 1.1, cart.trackZ);
    body.current.position.set(o.cx, pc.y, o.cz);
    body.current.rotation.set(pc.roll, pc.yaw, pc.pitch, "YZX");
    if (lugF.current) lf.update(lugF.current, s);
    if (lugR.current) lr.update(lugR.current, s);
    if (lugC.current) lc.update(lugC.current, s);
    // the corner auger: folded across the front, swung up and over to the left to unload
    if (auger.current && spout.current) {
      const a = L.cart.auger;
      auger.current.rotation.set(a * cart.auger.unfold, cart.auger.foldYaw * (1 - a), 0, "YXZ");
      spout.current.rotation.x = -auger.current.rotation.x;
    }
    // the grain in the bin
    if (heap.current) {
      const n = c.fill.length - 1;
      heap.current.geometry = c.fill[Math.round(level * n)];
      heap.current.visible = level > 0.01;
    }
    beacon.emissiveIntensity = 0.35 + 3.2 * Math.pow(Math.max(0, Math.cos(performance.now() / 1000 * 7.1 + 1.3)), 10);
    castMovingShadow((o.jx + o.cx) / 2, pc.y + 2, (o.jz + o.cz) / 2, 11);

    // for the grain streams: where the cart's spout is, and the top of its heap
    root.current!.updateMatrixWorld(true);
    if (spout.current) streams.cartSpout.copy(spout.current.localToWorld(tip.set(0, -0.42, 0)));
    streams.cartFlow = L.cart.flow;
    streams.cartHeapTop.set(o.cx, pc.y + cart.bin.floor + Math.min(1, level / 0.8) * (cart.bin.rim - cart.bin.floor) + Math.max(0, level - 0.8) * 3, o.cz);

    // dust off the tracks on dry stubble
    const dt = Math.min(delta, 0.1);
    if (v > 1.2 && Math.random() < dt * v * 2.2) {
      const side = Math.random() < 0.5 ? -1 : 1, lx = o.cart[1], lz = -o.cart[0];
      emitDust(o.cx - o.cart[0] * 1.2 + lx * side * cart.trackZ, pc.y + 0.2, o.cz - o.cart[1] * 1.2 + lz * side * cart.trackZ, -o.cart[0] * 0.5, 0.2, -o.cart[1] * 0.5, 3 + Math.random() * 2, 0.8, 3 + v * 0.3, 0.1);
    }
  });

  return (
    <group ref={root} name="grain-cart">
      <group ref={front} name="cart-tractor">
        <Merged parts={t.front} />
        <MachineBeam at={[1.82, 3.65, 0]} pitch={0.3} len={12} r0={0.6} r1={4.6} />
        <Glare spots={GLARE} />
        <instancedMesh ref={lugF} args={[t.lug, mats.rubber, lf.count]} receiveShadow frustumCulled={false} />
        <mesh position={tractor.beacon} material={beacon}>
          <cylinderGeometry args={[0.09, 0.1, 0.18, 14]} />
        </mesh>
      </group>
      <group ref={rear}>
        <Merged parts={t.rear} />
        <instancedMesh ref={lugR} args={[t.lug, mats.rubber, lr.count]} receiveShadow frustumCulled={false} />
      </group>
      <group ref={body} name="cart-body">
        <Merged parts={c.parts} />
        <instancedMesh ref={lugC} args={[c.lug, mats.rubber, lc.count]} receiveShadow frustumCulled={false} />
        <mesh ref={heap} geometry={c.fill[0]} material={mats.grain} receiveShadow />
        <group ref={auger} position={[cart.auger.x, cart.auger.pivot, cart.auger.z]}>
          <Merged parts={augerParts} />
          <group ref={spout} position={[0, 0, cart.auger.len]}>
            <Merged parts={spoutParts} />
          </group>
        </group>
      </group>
    </group>
  );
}
