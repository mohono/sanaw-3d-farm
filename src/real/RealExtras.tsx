import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { softDisc, shadowPatch } from "../kit/glow";
import { receiveMovingShadow } from "../kit/movingShadow";
import { sunDirection } from "../land/SkyDome";
import { groundAt } from "../land/terrain";
import { refreshShadows } from "../perf";
import { getScene } from "./assets";

// What makes a working yard look used: scanned everyday objects (Poly Haven, CC0) left where people
// actually leave them, clear of the truck lanes; and a few people really walking (MPFB bodies, CMU
// motion capture). Only in the realistic version.

/** x, z, turn (degrees), and how high it stands on what is below it. */
type Spot = [number, number, number?, number?];

const PLACED: Record<string, Spot[]> = {
  // at the workshop's door: drums, a stack of worn tyres, cans
  Barrel_01: [[234, -177, 10], [234.9, -176.6, 70], [234.4, -175.9, 30], [255, -148], [255.9, -148.4, 40], [-168, -33, 20], [-167.1, -33.4, 80]],
  barrel_03: [[236, -176.8, 120], [256.4, -147.2, 15], [-166.4, -32.6, 130]],
  old_tyre: [[238, -177, 0], [238.05, -177, 40, 0.17], [237.95, -177.02, 80, 0.34], [239, -176.3, 20], [240, -176.8, 60], [240.3, -176, 10], [106, -189, 0], [106.1, -189.1, 60, 0.17]],
  metal_jerrycan_green: [[236.9, -177.4, 30], [237.2, -176.3, 95], [253.9, -147.6, 50], [254.2, -148.6, 10]],
  propane_tank: [[250.5, -146, 0], [251.1, -146.1, 0], [251.7, -146, 0]],
  // along the machinery shed's front: seed and cement, crates, what fell off the last job
  cement_bag: [[265, -172, 5], [265.05, -171.3, 95], [265, -171.9, 15, 0.18], [266.2, -172, 80], [266.2, -171.2, 170]],
  compost_bags: [[269, -171.8, 0], [272.5, -171.9, 8], [-129, -33, 10]],
  wooden_crate_01: [[276, -172, 0], [277, -172.1, 4], [276.5, -172, 90, 0.36], [-134, -33, 15], [-135, -33.2, 25], [-134.5, -33, 110, 0.36]],
  plastic_crate_01: [[280, -172, 0], [280.4, -172, 4], [280.2, -172.05, 92, 0.27], [-140, -33, 5], [-140.4, -33.1, 30], [-140.2, -33, 2, 0.27], [-139.6, -32.6, 60], [-141, -32.7, 100]],
  trashbag: [[283, -172.3, 0], [283.7, -171.9, 90], [105.5, -193, 40]],
  wooden_ladder: [[256, -176.5, 90]],
  metal_trash_can: [[106, -186, 90], [142.5, 247, 0]],
  concrete_road_barrier: [[126, -151.5, 90], [126, -149.9, 90], [326, -146, 0], [327.6, -146, 0]],
};

function PropSet({ name, spots }: { name: string; spots: Spot[] }) {
  const parts = useMemo(() => {
    const scene = getScene(name)?.scene;
    const out: { g: THREE.BufferGeometry; m: THREE.Material; base: THREE.Matrix4 }[] = [];
    scene?.updateMatrixWorld(true);
    scene?.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) out.push({ g: mesh.geometry, m: receiveMovingShadow(mesh.material as THREE.MeshStandardMaterial), base: mesh.matrixWorld.clone() });
    });
    return out;
  }, [name]);
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  useLayoutEffect(() => {
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), mx = new THREE.Matrix4();
    parts.forEach((part, k) => {
      const mesh = refs.current[k];
      if (!mesh) return;
      spots.forEach(([x, z, deg = 0, y = 0], i) => {
        q.setFromAxisAngle(up, THREE.MathUtils.degToRad(deg));
        mx.compose(p.set(x, groundAt(x, z) + y, z), q, one).multiply(part.base);
        mesh.setMatrixAt(i, mx);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
    refreshShadows();
  }, [parts, spots]);
  return (
    <group name={`prop-${name}`}>
      {parts.map((part, k) => (
        <instancedMesh key={k} ref={(m) => void (refs.current[k] = m)} args={[part.g, part.m, spots.length]} castShadow receiveShadow />
      ))}
    </group>
  );
}

// ---- people who really walk -----------------------------------------------------------------------------------------------------

/** Each body's pace: its stride through the capture's gait cycle, over that cycle's time, so that feet don't slide. */
const PACE = { walker_m: 1.13, walker_f: 1.19 };

const WALKS: { who: "walker_m" | "walker_f"; path: [number, number][]; rest: number; phase: number }[] = [
  { who: "walker_m", path: [[262, -171], [322, -171]], rest: 6, phase: 0 },
  { who: "walker_f", path: [[108, 281], [136, 281], [136, 270], [110, 270]], rest: 5, phase: 0.3 },
  { who: "walker_m", path: [[-190, -36], [-110, -36]], rest: 8, phase: 0.55 },
  { who: "walker_f", path: [[103.4, -130], [103.4, -92]], rest: 7, phase: 0.2 },
  { who: "walker_m", path: [[233, -172.5], [262, -172.5]], rest: 9, phase: 0.8 },
];

const sun = sunDirection();
const shadowAway = new THREE.Vector2(-sun.x, -sun.z).normalize();
/** Length of a standing person's shadow at this sun, metres. */
const SHADOW = 1.74 * Math.hypot(sun.x, sun.z) / Math.max(0.05, sun.y);
const discGeo = softDisc();
const shadowMat = shadowPatch(0.42);

function Walker({ who, path, rest, phase }: (typeof WALKS)[number]) {
  const group = useRef<THREE.Group>(null);
  const { root, mixer, walk, idle } = useMemo(() => {
    const gltf = getScene(who)!;
    const root = cloneSkinned(gltf.scene);
    root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) {
        m.frustumCulled = false;
        m.material = receiveMovingShadow((m.material as THREE.MeshStandardMaterial).clone());
        (m.material as THREE.MeshStandardMaterial).roughness = 0.85;
        m.receiveShadow = true;
      }
    });
    const mixer = new THREE.AnimationMixer(root);
    const walk = mixer.clipAction(gltf.animations.find((a) => a.name === "walk") ?? gltf.animations[0]);
    const idle = mixer.clipAction(gltf.animations.find((a) => a.name === "idle") ?? gltf.animations[0]);
    walk.play();
    idle.play();
    walk.time = phase;
    return { root, mixer, walk, idle };
  }, [who, phase]);

  // the loop: walk a leg, stand a moment, walk the next, and back round
  const legs = useMemo(() => {
    const pts = path.length === 2 ? [path[0], path[1], path[0]] : [...path, path[0]];
    const out = pts.slice(0, -1).map((a, i) => {
      const b = pts[i + 1];
      return { a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]), secs: Math.hypot(b[0] - a[0], b[1] - a[1]) / PACE[who] };
    });
    return { list: out, total: out.reduce((s, l) => s + l.secs + rest, 0) };
  }, [path, rest, who]);
  const clock = useRef(phase * legs.total);
  const yaw = useRef(0);

  useFrame(({ camera }, delta) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(delta, 0.1);
    clock.current = (clock.current + dt) % legs.total;
    let t = clock.current, x = 0, z = 0, moving = false, target = yaw.current;
    for (const l of legs.list) {
      if (t < l.secs) {
        const u = t / l.secs;
        x = l.a[0] + (l.b[0] - l.a[0]) * u;
        z = l.a[1] + (l.b[1] - l.a[1]) * u;
        target = Math.atan2(l.b[0] - l.a[0], l.b[1] - l.a[1]);
        moving = true;
        break;
      }
      t -= l.secs;
      if (t < rest) {
        x = l.b[0];
        z = l.b[1];
        break;
      }
      t -= rest;
    }
    g.position.set(x, groundAt(x, z), z);
    // turn the short way round, at a walker's speed
    const d = Math.atan2(Math.sin(target - yaw.current), Math.cos(target - yaw.current));
    yaw.current += d * Math.min(1, dt * 4);
    root.rotation.y = yaw.current;
    const k = Math.min(1, dt * 3);
    walk.weight += ((moving ? 1 : 0) - walk.weight) * k;
    idle.weight += ((moving ? 0 : 1) - idle.weight) * k;
    // nobody can see a stride from far off: leave those bones alone, and most of the cost goes with them
    if (camera.position.distanceTo(g.position) < 420) mixer.update(dt);
  });

  return (
    <group ref={group} name={`walker-${who}`}>
      <primitive object={root} />
      {/* it casts a long, soft evening shadow, staying put in world direction as they turn */}
      <mesh geometry={discGeo} material={shadowMat} position={[shadowAway.x * SHADOW * 0.44, 0.05, shadowAway.y * SHADOW * 0.44]} rotation={[0, -Math.atan2(shadowAway.y, shadowAway.x), 0]} scale={[SHADOW * 0.56, 1, 0.3]} renderOrder={1} />
      <mesh geometry={discGeo} material={shadowMat} position={[shadowAway.x * 0.25, 0.05, shadowAway.y * 0.25]} scale={[0.6, 1, 0.42]} renderOrder={1} />
    </group>
  );
}

export function RealExtras() {
  useEffect(() => refreshShadows(), []);
  return (
    <group name="real-extras">
      {/* dry ground throws warm light back up into every shadow: without it, shade takes only the clear sky's strong blue */}
      <hemisphereLight args={["#efe6d6", "#a58a5e", 0.55]} />
      {Object.entries(PLACED).map(([name, spots]) => getScene(name) && <PropSet key={name} name={name} spots={spots} />)}
      {WALKS.map((w, i) => getScene(w.who) && <Walker key={i} {...w} />)}
    </group>
  );
}
