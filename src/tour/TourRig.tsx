import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { farmClock } from "../kit/clock";
import { OPENING_T } from "../farm/logistics";
import { farm } from "../farm/state";
import { heightAt } from "../land/terrain";
import { viewShift } from "../kit/viewShift";
import { dock, settle } from "../story/clock";
import { timeline } from "./chapters";
import { tour } from "./state";

/** How far the visitor can glance about from the path by moving the pointer, radians. */
const GLANCE = { yaw: 0.07, pitch: 0.04 };
/** The camera never goes lower than this above the ground. */
const CLEARANCE = 1.5;

const v = () => new THREE.Vector3();

/** A key's position or look point in the world, now. */
function resolve(i: number, what: "p" | "l", out: THREE.Vector3) {
  const k = timeline[Math.min(Math.max(i, 0), timeline.length - 1)];
  out.set(...k[what]);
  if (k.on === "combine" && farm.combine) out.add(tmp.set(farm.combine.x, 0, farm.combine.z));
  return out;
}
const tmp = v();

const a = v(), b = v(), c = v(), d = v(), m0 = v(), m1 = v();

/**
 * The camera comes to rest at both ends of a platform moment: it settles before the recording, drifts
 * while it plays and leaves from still. (Carried speed across a long hold between short flights bends
 * the hold's path toward the next stop.)
 */
const rests = (i: number) => !!(timeline[i]?.moment || timeline[i + 1]?.moment || timeline[i]?.rest);

/** The path at time t: a smooth curve through the keys that keeps its speed across each one. */
function sample(t: number, what: "p" | "l", out: THREE.Vector3) {
  let i = 0;
  while (i < timeline.length - 2 && timeline[i + 1].t <= t) i++;
  const k1 = timeline[i], k2 = timeline[i + 1];
  const k0 = timeline[Math.max(i - 1, 0)], k3 = timeline[Math.min(i + 2, timeline.length - 1)];
  resolve(i - 1, what, a);
  resolve(i, what, b);
  resolve(i + 1, what, c);
  resolve(i + 2, what, d);
  const dt = k2.t - k1.t;
  const s = THREE.MathUtils.clamp((t - k1.t) / dt, 0, 1), s2 = s * s, s3 = s2 * s;
  m0.subVectors(c, a).multiplyScalar(rests(i) ? 0 : dt / Math.max(k2.t - k0.t, 1e-3));
  m1.subVectors(d, b).multiplyScalar(rests(i + 1) ? 0 : dt / Math.max(k3.t - k1.t, 1e-3));
  return out
    .copy(b).multiplyScalar(2 * s3 - 3 * s2 + 1)
    .addScaledVector(m0, s3 - 2 * s2 + s)
    .addScaledVector(c, -2 * s3 + 3 * s2)
    .addScaledVector(m1, s3 - s2);
}

function fovAt(t: number) {
  let i = 0;
  while (i < timeline.length - 2 && timeline[i + 1].t <= t) i++;
  const k1 = timeline[i], k2 = timeline[i + 1];
  return THREE.MathUtils.lerp(k1.fov, k2.fov, THREE.MathUtils.smoothstep(t, k1.t, k2.t));
}

/**
 * The guided tour's camera: it flies the route, a glance of the pointer turns it a little when it
 * is moving slowly, and tour time is farm time, so the same moment of the harvest shows at the same
 * point of the route on every visit and the cycle's end is never reached.
 */
export function TourRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const set = useThree((s) => s.set);
  // the sun's shadow area follows this, as it follows the free camera's view centre
  const controls = useMemo(() => ({ target: new THREE.Vector3() }), []);
  const pointer = useRef({ x: 0, y: 0, gx: 0, gy: 0 });
  const prev = useMemo(() => v(), []);
  const pos = useMemo(() => v(), []);

  useEffect(() => {
    set({ controls: controls as never });
    farmClock.paused = true;
    const move = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / innerHeight) * 2 - 1;
    };
    addEventListener("pointermove", move);
    return () => {
      removeEventListener("pointermove", move);
      farmClock.paused = false;
      set({ controls: null });
    };
  }, [set, controls]);

  // while the platform screen is docked on the right, frame the subject in the part still open
  // (before the TAA pass's jitter at −5, which adds the same shift to its own)
  const size = useThree((s) => s.size);
  useFrame((_, delta) => {
    const want = dock.open ? dock.cover / 2 : 0;
    viewShift.x += (want - viewShift.x) * (1 - Math.exp(-delta * 4));
    if (Math.abs(viewShift.x - want) < 1e-4) viewShift.x = want;
    if (viewShift.x) camera.setViewOffset(size.width, size.height, viewShift.x * size.width, 0, size.width, size.height);
    else if (camera.view?.enabled) camera.clearViewOffset();
  }, -6);

  // before the farm works out where everything is (it runs at −3)
  useFrame((_, delta) => {
    tour.advance(delta);
    settle(tour.time, tour.playing && !tour.fading);
    farmClock.t = OPENING_T + tour.time;
  }, -4);

  // after it, so the camera can travel with the combine
  useFrame((_, delta) => {
    sample(tour.time, "p", pos);
    sample(tour.time, "l", controls.target);
    const speed = pos.distanceTo(prev) / Math.max(delta, 1e-3);
    prev.copy(pos);

    camera.position.copy(pos);
    const floor = heightAt(pos.x, pos.z) + CLEARANCE;
    if (camera.position.y < floor) camera.position.y = floor;
    camera.lookAt(controls.target);

    const fov = fovAt(tour.time);
    const f = (camera.fov !== fov) as boolean;
    if (f) camera.fov = fov;

    // a glance, fading out while the camera is travelling fast
    const g = pointer.current, w = 1 - THREE.MathUtils.smoothstep(speed, 2, 8), damp = 1 - Math.exp(-delta * 3);
    g.gx += (g.x * w - g.gx) * damp;
    g.gy += (g.y * w - g.gy) * damp;
    camera.rotateY(-g.gx * GLANCE.yaw);
    camera.rotateX(-g.gy * GLANCE.pitch);

    // near plane follows height above ground, as on the free camera
    const near = THREE.MathUtils.clamp((camera.position.y - floor + CLEARANCE) * 0.02, 0.05, 5);
    if (f || Math.abs(near - camera.near) / camera.near > 0.15) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
  }, -2);

  return null;
}
