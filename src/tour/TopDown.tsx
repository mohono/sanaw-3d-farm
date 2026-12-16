import { demonstration } from "../story/now";
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

// A straight-down orthographic view of the farm, north (−z) up, for the platform's map: the map
// tiles of the recordings are cut from it, so the platform shows this very farm. Dev only, by address:
//   ?topdown=<metres across>&cx=<x>&cz=<z>
const q = typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();
export const TOPDOWN = import.meta.env.DEV && q.has("topdown") ? Number(q.get("topdown")) || 660 : 0;
/** Dev only: a still perspective view from a given pose, for before/after shots: ?view=px,py,pz,lx,ly,lz[,fov] */
const VIEW = import.meta.env.DEV && q.has("view") ? q.get("view")!.split(",").map(Number) : null;
export const STILL = !!TOPDOWN || !!VIEW;

export function TopDown() {
  if (VIEW) return <StillView pose={VIEW} />;
  return <Ortho />;
}

/** The ?view= pose, held still. */
function StillView({ pose }: { pose: number[] }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const set = useThree((s) => s.set);
  const [px, py, pz, lx, ly, lz, fov = 46] = pose;
  const controls = useMemo(() => ({ target: new THREE.Vector3(lx, ly, lz) }), [lx, ly, lz]);
  useEffect(() => {
    camera.position.set(px, py, pz);
    camera.lookAt(lx, ly, lz);
    camera.fov = fov;
    camera.near = 0.5;
    camera.updateProjectionMatrix();
    set({ controls: controls as never });
    if (import.meta.env.DEV) Object.assign(window, { __stillTarget: controls.target, __stillStory: demonstration });
  }, [camera, set, controls, px, py, pz, lx, ly, lz, fov]);
  return null;
}

function Ortho() {
  const set = useThree((s) => s.set);
  const size = useThree((s) => s.size);
  const cx = Number(q.get("cx") ?? 35), cz = Number(q.get("cz") ?? 52);
  const cam = useMemo(() => {
    const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 10, 2000);
    c.position.set(cx, 700, cz);
    c.up.set(0, 0, -1);
    c.lookAt(cx, 0, cz);
    return c;
  }, [cx, cz]);
  // the sun's shadow area follows this, as it follows the free camera's view centre
  const controls = useMemo(() => ({ target: new THREE.Vector3(cx, 0, cz) }), [cx, cz]);

  useEffect(() => {
    const half = TOPDOWN / 2, aspect = size.width / size.height;
    cam.left = -half * aspect;
    cam.right = half * aspect;
    cam.top = half;
    cam.bottom = -half;
    cam.updateProjectionMatrix();
    set({ camera: cam, controls: controls as never });
    Object.assign(window, { __topdown: { cx, cz, size: TOPDOWN } });
    // nothing over the picture
    for (const el of document.querySelectorAll<HTMLElement>(".topbar")) el.style.display = "none";
  }, [cam, controls, set, size, cx, cz]);
  return null;
}
