import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { REAL } from "./real/flag";

// Performance helpers: a quality tier picked from the GPU, and shadows that are drawn
// once (the sun never moves) and re-drawn only when something new appears.

export type Tier = "low" | "high";

/** A tier chosen in the address, or the realistic version (which is judged at full quality), stays put: no automatic fallback. */
export const tierLocked = () => REAL || new URLSearchParams(location.search).has("tier");

/** Integrated and mobile GPUs get the light settings; everything else the full ones. */
export function detectTier(): Tier {
  // ?tier=low|high forces a tier (for checking both on one machine)
  const forced = new URLSearchParams(location.search).get("tier");
  if (forced === "low" || forced === "high") return forced;
  if (REAL) return "high";
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    if (/intel|mali|adreno|powervr|apple|swiftshader|llvmpipe/i.test(name)) return "low";
  } catch {
    /* no WebGL info: assume a modest GPU */
    return "low";
  }
  return "high";
}

let pending = 0;

/** Ask for the shadow map to be redrawn on the next few frames (after content mounts or loads). */
export function refreshShadows(frames = 2) {
  pending = Math.max(pending, frames);
}

/** Called every frame by the stage: redraws the static shadow map only when asked. */
export function tickShadows(gl: THREE.WebGLRenderer) {
  if (pending > 0) {
    gl.shadowMap.needsUpdate = true;
    pending--;
  }
}

/**
 * Every render() call walks the whole scene and recomputes every object's world matrix, and the
 * image chain renders the scene several times a frame (the picture, the AO's see-through pass twice,
 * and more). Nothing moves between those renders, so the matrices are brought up to date once, just
 * before the chain (it renders at priority 1, after every other frame callback), and the renders
 * inside it skip the walk. Same picture, a fraction of the work.
 */
export function useOneMatrixUpdate() {
  const scene = useThree((s) => s.scene);
  useFrame(() => {
    scene.updateMatrixWorld();
    scene.matrixWorldAutoUpdate = false;
  }, 0.99);
  useFrame(() => {
    scene.matrixWorldAutoUpdate = true;
  }, 2);
}
