import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { timeline } from "./chapters";
import { loading } from "./loading";
import { tour } from "./state";

// Mounted last inside the scene's Suspense, so it mounts only once every lazy part has. Then it waits
// for the loaders to fall quiet, and flies the camera to each part of the route behind the overlay:
// each zone builds its close-up detail when the camera first comes near it (kit/scene's Near), and
// every new material is compiled there and then, not during the tour. Then it goes back to the start
// and lets the tour go.

/** Places on the route far enough apart to wake different parts of the farm. */
function viewpoints() {
  const out: number[] = [];
  const seen: THREE.Vector3[] = [];
  for (const k of timeline) {
    const p = new THREE.Vector3(...k.p);
    if (seen.some((q) => q.distanceTo(p) < 70)) continue;
    seen.push(p);
    out.push(k.t);
  }
  return out;
}

const frames = (n: number) =>
  new Promise<void>((done) => {
    let k = 0;
    const tick = () => (++k >= n ? done() : requestAnimationFrame(tick));
    requestAnimationFrame(tick);
  });

/** Until the loaders have had nothing new for a moment. */
async function loadersQuiet() {
  for (;;) {
    const { loaded, total, at } = loading.items;
    if (loaded >= total && performance.now() - at > 800) return;
    await frames(10);
  }
}

export function LoadGate() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await frames(5);
      await loadersQuiet();
      if (cancelled) return;
      loading.set("warming", 0.6);
      const stops = viewpoints();
      for (const [i, t] of stops.entries()) {
        if (cancelled) return;
        tour.seek(t);
        // a few frames for the near parts to mount and their loads to start, then compile what is new
        await frames(8);
        await loadersQuiet();
        await (gl.compileAsync?.(scene, camera) ?? Promise.resolve());
        await frames(2);
        loading.set("warming", 0.6 + (0.38 * (i + 1)) / stops.length);
      }
      tour.seek(0);
      await frames(20);
      await (gl.compileAsync?.(scene, camera) ?? Promise.resolve());
      if (cancelled) return;
      loading.set("ready", 1);
      tour.start();
    })();
    return () => {
      cancelled = true;
    };
  }, [gl, scene, camera]);

  return null;
}
