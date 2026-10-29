import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { camera as cam } from "./land/config";

/**
 * The hero view: a fixed, composed shot the visitor can only nudge (a little sideways,
 * a little up/down, a little closer), with the faint hover drift of a drone camera.
 */
export function CameraRig() {
  const controls = useRef<OrbitControlsImpl>(null);
  const base = useMemo(() => new THREE.Vector3(...cam.target), []);
  const az = useMemo(() => {
    const d = new THREE.Vector3(...cam.position).sub(base);
    return Math.atan2(d.x, d.z);
  }, [base]);

  useFrame((s) => {
    const c = controls.current;
    if (!c) return;
    const t = s.clock.elapsedTime;
    // drift the point we look at by a few decimetres: reads as a hovering camera, not a 3D orbit
    c.target.set(base.x + Math.sin(t * 0.21) * 0.9 + Math.sin(t * 0.53) * 0.25, base.y + Math.sin(t * 0.17 + 1) * 0.45, base.z + Math.sin(t * 0.13) * 0.6);
    c.update();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={cam.target}
      enableDamping
      dampingFactor={0.06}
      enablePan={false}
      rotateSpeed={0.35}
      zoomSpeed={0.5}
      minAzimuthAngle={az - cam.yaw}
      maxAzimuthAngle={az + cam.yaw}
      minPolarAngle={cam.pitch[0]}
      maxPolarAngle={cam.pitch[1]}
      minDistance={cam.distance[0]}
      maxDistance={cam.distance[1]}
    />
  );
}
