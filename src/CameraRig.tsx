import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MapControls } from "@react-three/drei";
import type { MapControls as MapControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { apiaryFocus, camera as cam, expandedView } from "./land/config";
import { heightAt } from "./land/terrain";
import { REAL } from "./real/flag";

/** How far the view centre may travel across the land, in metres from the origin. */
const BOUNDS = 1400;
/** The camera never goes lower than this above the ground. */
const CLEARANCE = 1.5;

/**
 * Free, map-style camera: drag to move across the farm, right-drag (two fingers) to turn
 * all the way round, scroll/pinch to zoom toward the cursor from bird's-eye down to the
 * ground. It opens on the hero shot and hovers faintly like a drone until first touched.
 */
export function CameraRig() {
  const controls = useRef<MapControlsImpl>(null);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const scene = useThree((s) => s.scene);
  const base = useMemo(() => new THREE.Vector3(...cam.target), []);
  const touched = useRef(false);
  const aspect = useThree((s) => s.size.width / s.size.height);

  // Reframe on resize until the visitor starts exploring.
  useEffect(() => {
    if (touched.current || !aspect) return;
    const pose = expandedView(aspect);
    if (!pose) return;
    base.set(...pose.target);
    camera.position.set(...pose.position);
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    controls.current?.target.copy(base);
    controls.current?.update();
  }, [aspect, base, camera]);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const onStart = () => (touched.current = true);
    c.addEventListener("start", onStart);
    // dev hook for scripted views (screenshots, perf runs)
    if (import.meta.env.DEV)
      Object.assign(window, {
        __vf_cam: () => {
          touched.current = true;
          return { c, cam: camera, scene };
        },
      });
    return () => c.removeEventListener("start", onStart);
  }, [camera, scene]);

  useFrame((s) => {
    const c = controls.current;
    if (!c) return;
    // idle hover drift, only until the visitor takes over (scaled up: the opening view is far off)
    if (!touched.current) {
      const t = s.clock.elapsedTime, k = REAL || apiaryFocus ? 0.7 : 2.5;
      c.target.set(base.x + (Math.sin(t * 0.21) * 0.9 + Math.sin(t * 0.53) * 0.25) * k, base.y + Math.sin(t * 0.17 + 1) * 0.45 * k, base.z + Math.sin(t * 0.13) * 0.6 * k);
    }
    // keep the view centre on the land and on the ground
    c.target.x = THREE.MathUtils.clamp(c.target.x, -BOUNDS, BOUNDS);
    c.target.z = THREE.MathUtils.clamp(c.target.z, -BOUNDS, BOUNDS);
    if (touched.current) c.target.y = heightAt(c.target.x, c.target.z);
    c.update();

    // never below the ground
    const floor = heightAt(camera.position.x, camera.position.z) + CLEARANCE;
    if (camera.position.y < floor) camera.position.y = floor;

    // near plane follows height above ground: close-ups don't clip, and high up it moves out so
    // the thin layers on the ground (slabs, pads, decals) keep their depth precision
    const h = Math.max(0.1, camera.position.y - floor + CLEARANCE);
    const near = THREE.MathUtils.clamp(h * 0.02, 0.05, 5);
    if (Math.abs(near - camera.near) / camera.near > 0.15) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
  });

  return (
    <MapControls
      ref={controls}
      makeDefault
      target={cam.target}
      enableDamping
      dampingFactor={0.08}
      screenSpacePanning={false}
      zoomToCursor
      minDistance={2}
      maxDistance={3000}
      maxPolarAngle={Math.PI / 2 - 0.02}
      rotateSpeed={0.5}
      zoomSpeed={0.9}
    />
  );
}
