import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { buildPickup, buildSedan, pickup, sedan } from "./pickupModel";
import { groundPose } from "./pose";
import { buildRowTractor, rowTractor, waterTankTrailer } from "./tractorModel";
import { hubShift, support, weatherPlot, yardLane, yardPlan, type Pt } from "./layout";
import { fleetMaterials, type Finish } from "../kit/livery";
import { figureGeometry, HIVIS, NECK, peopleMaterial, type Look, type Pose } from "../kit/people";
import { shadowPatch, softDisc } from "../kit/glow";
import { groundAt } from "../land/terrain";
import { refreshShadows } from "../perf";

// The people and vehicles that keep a harvest going. On the margin by the east track, the
// manager's pickup and the field service truck with its diesel and oil, their crew watching
// the work. On last week's stubble, a tractor with a water tank stands by in case the stubble
// catches fire, as it does at every wheat harvest here. Round the farm, a hand at each place
// work is done: the scale house, the receiving pit, the workshop, the pump panel, the weather
// station. Nobody walks; everyone shifts their weight and looks about.

const TANK_TONGUE = 3.4;

/** Who stands where: position, the way they face (radians in the ground plane), pose, look; and how high their floor is above the ground (a slab). */
const CREW: { at: Pt; f: number; pose: Pose; look: Look; y?: number }[] = [
  // by the field pickup and the service truck, watching the combine
  { at: [101.0, -112.6], f: 0.15, pose: "tablet", look: { shirt: "#e9e6dc", trousers: "#3b4048", vest: HIVIS.yellow, skin: "#b98a68", hat: "cap", hatColor: "#1d5b58" } },
  { at: [100.2, -113.6], f: -0.25, pose: "hips", look: { shirt: "#3d4f63", trousers: "#2d3036", vest: HIVIS.orange, skin: "#a87a58", hat: "cap", hatColor: "#2c2f33" } },
  // the tanker's driver, in front of his tractor, arms folded
  { at: [312.4, 104.9], f: -Math.PI / 2 - 0.7, pose: "cross", look: { shirt: "#6b5a43", trousers: "#3a3a36", vest: HIVIS.orange, skin: "#9c6d4c", hat: "cap", hatColor: "#c9c3b4" } },
  // the weighman at the scale house door
  { at: [yardPlan.scaleHouse.x + 1.45, yardPlan.scaleHouse.z - 2.3], f: -Math.PI / 2 + 0.3, pose: "cross", look: { shirt: "#dcd8cc", trousers: "#30343a", vest: HIVIS.yellow, skin: "#c39474", hat: "hard", hatColor: "#f2f0ea" } },
  // the yard hand at the receiving pit, waving the truck on
  { at: [yardLane.pitX - 7.5, yardLane.z + 5.9], f: -Math.PI / 2 - 0.5, pose: "point", look: { shirt: "#4c5a3c", trousers: "#2e3135", vest: HIVIS.orange, skin: "#a8775a", hat: "hard", hatColor: "#f2c21b" } },
  // the mechanic at the workshop's roller door
  { at: [yardPlan.workshop.x0 + 6, yardPlan.workshop.z1 + 2.8], f: Math.PI / 2 + 0.4, pose: "hips", y: 0.08, look: { shirt: "#24364f", trousers: "#24364f", vest: HIVIS.yellow, skin: "#b07f5e", hat: "cap", hatColor: "#24364f" } },
  // the irrigator at the pump panel
  { at: [357.3 + hubShift.x, 125.95 + hubShift.z], f: -Math.PI / 2, pose: "tablet", y: 0.15, look: { shirt: "#e4e0d4", trousers: "#4a4438", vest: HIVIS.yellow, skin: "#b48463", hat: "cap", hatColor: "#e4e0d4" } },
  // someone reading the weather station, outside its gate
  { at: [weatherPlot.x - 1.6, weatherPlot.z + weatherPlot.size / 2 + 1.4], f: -Math.PI / 2 + 0.45, pose: "phone", look: { shirt: "#7b2f2a", trousers: "#2f3237", vest: HIVIS.yellow, skin: "#c08f6c", hat: "hard", hatColor: "#f2f0ea" } },
];

const blobGeo = softDisc();
const blobMats = new Map<number, THREE.MeshBasicMaterial>();
/** A soft dark patch under something standing on the ground: at this low sun its own shadow falls far away, and this keeps it sitting down. */
function Blob({ x = 0, len, wid, opacity = 0.55 }: { x?: number; len: number; wid: number; opacity?: number }) {
  if (!blobMats.has(opacity)) blobMats.set(opacity, shadowPatch(opacity));
  return <mesh geometry={blobGeo} material={blobMats.get(opacity)} position={[x, 0.04, 0]} scale={[len, 1, wid]} renderOrder={1} />;
}

function Parked({ parts, mats }: { parts: Map<Finish, THREE.BufferGeometry>; mats: Record<Finish, THREE.Material> }) {
  return (
    <>
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={mats[k]} castShadow receiveShadow />
      ))}
    </>
  );
}

/** A vehicle's pose on the ground, from its heading and its axle spread. */
function sit(x: number, z: number, h: number, front: number, rear: number, half: number) {
  const p = groundPose(x, z, Math.cos(h), Math.sin(h), front, rear, half);
  return { position: [x, p.y, z] as [number, number, number], rotation: new THREE.Euler(p.roll, p.yaw, p.pitch, "YZX") };
}

function Wheels({ geo, at, mats, rim = "paint" }: { geo: { tyre: THREE.BufferGeometry; rim: THREE.BufferGeometry }; at: [number, number, number][]; mats: Record<Finish, THREE.Material>; rim?: Finish }) {
  return (
    <>
      {at.map((p, i) => (
        <group key={i} position={p} rotation={[p[2] < 0 ? Math.PI : 0, 0, 0]}>
          <mesh geometry={geo.tyre} material={mats.rubber} castShadow receiveShadow />
          <mesh geometry={geo.rim} material={mats[rim]} receiveShadow />
        </group>
      ))}
    </>
  );
}

/** The fleet's finishes for a vehicle standing parked: lamps and beacon off. */
function parkedMaterials() {
  const m = fleetMaterials();
  const off = (k: "lamp" | "amber" | "tail", i: number) => Object.assign(m[k].clone(), { emissiveIntensity: i });
  return { ...m, lamp: off("lamp", 0.12), amber: off("amber", 0.15), tail: off("tail", 0.3) } as Record<Finish, THREE.MeshStandardMaterial>;
}

export function Support() {
  const mats = useMemo(parkedMaterials, []);
  const crew = useMemo(() => buildPickup("crew"), []);
  const car = useMemo(buildSedan, []);
  const carMats = useMemo(() => ({ ...mats, decal: new THREE.MeshStandardMaterial({ color: "#c4c8cb", roughness: 0.32, metalness: 0.55 }) }), [mats]);
  const service = useMemo(() => buildPickup("service"), []);
  const tractor = useMemo(buildRowTractor, []);
  const tank = useMemo(() => waterTankTrailer(TANK_TONGUE), []);
  const people = useMemo(() => CREW.map((c) => figureGeometry(c.pose, c.look)), []);
  const heads = useRef<(THREE.Mesh | null)[]>([]);
  const bodies = useRef<(THREE.Group | null)[]>([]);
  const pm = peopleMaterial();

  const { pickup: pk, bowser, tanker } = support;
  const wheelsAt = useMemo(() => {
    const { rearX, frontX, r, z } = pickup;
    return [[rearX, r, z], [rearX, r, -z], [frontX, r, z], [frontX, r, -z]] as [number, number, number][];
  }, []);
  const poses = useMemo(() => {
    const half = pickup.z;
    // the tanker: the tractor at its spot, the trailer straight behind on its drawbar
    const tx = tanker.x, tz = tanker.z, dx = Math.cos(tanker.h), dz = Math.sin(tanker.h);
    const back = -rowTractor.hitchX + TANK_TONGUE;
    return {
      pickup: sit(pk.x, pk.z, pk.h, pickup.frontX, -pickup.rearX, half),
      bowser: sit(bowser.x, bowser.z, bowser.h, pickup.frontX, -pickup.rearX, half),
      // staff parking by the office: nosed in to the wheel stops
      car: sit(yardPlan.parking.x0 + 2.2, yardPlan.parking.z0 + 1.1 + 2.4, -Math.PI / 2, sedan.frontX, -sedan.rearX, sedan.z),
      staffPickup: sit(yardPlan.parking.x0 + 9.4, yardPlan.parking.z0 + 1.1 + 2.95, -Math.PI / 2, pickup.frontX, -pickup.rearX, half),
      tractor: sit(tx, tz, tanker.h, rowTractor.wheelbase, 0.01, rowTractor.rear.z),
      trailer: sit(tx - dx * back, tz - dz * back, tanker.h, 0.6, 0.6, 0.92),
    };
  }, [pk, bowser, tanker]);

  useEffect(() => refreshShadows(), []);

  // everyone idles: the weight moves from foot to foot, the head turns to look about
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    CREW.forEach((c, i) => {
      const ph = i * 1.97, b = bodies.current[i], h = heads.current[i];
      if (b) {
        b.rotation.x = Math.sin(t * 0.55 + ph) * 0.025;
        b.position.z = Math.sin(t * 0.55 + ph) * 0.02;
        b.scale.y = 1 + Math.sin(t * 1.6 + ph) * 0.004;
      }
      if (h) {
        const look = Math.sin(t * 0.23 + ph) * (0.55 + 0.35 * Math.sin(t * 0.09 + ph * 2));
        h.rotation.y = c.pose === "tablet" ? look * 0.4 : look;
        h.rotation.z = c.pose === "tablet" ? -0.4 + Math.max(0, Math.sin(t * 0.17 + ph)) * 0.45 : Math.sin(t * 0.13 + ph) * 0.06;
      }
    });
  });

  const R = rowTractor;
  return (
    <group name="support">
      <group position={poses.pickup.position} rotation={poses.pickup.rotation}>
        <Blob x={0.05} len={6.2} wid={2.5} />
        <Parked parts={crew.parts} mats={mats} />
        <Wheels geo={crew.wheel} at={wheelsAt} mats={mats} rim="steel" />
        <mesh position={[0, 2.02, 0]} material={mats.amber}>
          <cylinderGeometry args={[0.08, 0.09, 0.14, 12]} />
        </mesh>
      </group>
      <group position={poses.bowser.position} rotation={poses.bowser.rotation}>
        <Blob x={0.05} len={6.2} wid={2.5} />
        <Parked parts={service.parts} mats={mats} />
        <Wheels geo={service.wheel} at={wheelsAt} mats={mats} rim="steel" />
        <mesh position={[0, 2.02, 0]} material={mats.amber}>
          <cylinderGeometry args={[0.08, 0.09, 0.14, 12]} />
        </mesh>
      </group>
      <group position={poses.tractor.position} rotation={poses.tractor.rotation}>
        <Blob x={1.4} len={6.4} wid={3.2} />
        <Parked parts={tractor.parts} mats={mats} />
        <Wheels geo={tractor.rearWheel} at={[[0, R.rear.r, R.rear.z], [0, R.rear.r, -R.rear.z]]} mats={mats} />
        <Wheels geo={tractor.frontWheel} at={[[R.wheelbase, R.front.r, R.front.z], [R.wheelbase, R.front.r, -R.front.z]]} mats={mats} />
        <mesh position={R.beacon} material={mats.amber}>
          <cylinderGeometry args={[0.08, 0.09, 0.14, 12]} />
        </mesh>
      </group>
      <group position={poses.car.position} rotation={poses.car.rotation}>
        <Blob x={0} len={5.1} wid={2.2} />
        <Parked parts={car.parts} mats={carMats} />
        <Wheels geo={car.wheel} at={[[sedan.rearX, sedan.r, sedan.z], [sedan.rearX, sedan.r, -sedan.z], [sedan.frontX, sedan.r, sedan.z], [sedan.frontX, sedan.r, -sedan.z]]} mats={mats} rim="steel" />
      </group>
      <group position={poses.staffPickup.position} rotation={poses.staffPickup.rotation}>
        <Blob x={0.05} len={6.2} wid={2.5} />
        <Parked parts={crew.parts} mats={mats} />
        <Wheels geo={crew.wheel} at={wheelsAt} mats={mats} rim="steel" />
      </group>
      <group position={poses.trailer.position} rotation={poses.trailer.rotation}>
        <Blob x={-0.4} len={6.2} wid={2.9} opacity={0.45} />
        <Parked parts={tank} mats={mats} />
      </group>
      {CREW.map((c, i) => (
        <group key={i} position={[c.at[0], groundAt(c.at[0], c.at[1]) + (c.y ?? 0), c.at[1]]} rotation={[0, -c.f, 0]}>
          <Blob x={0.03} len={0.75} wid={0.65} opacity={0.6} />
          <group ref={(g) => void (bodies.current[i] = g)}>
            <mesh geometry={people[i].body} material={pm} castShadow receiveShadow />
            <mesh ref={(m) => void (heads.current[i] = m)} geometry={people[i].head} material={pm} position={[0, NECK, 0]} castShadow />
          </group>
        </group>
      ))}
    </group>
  );
}
