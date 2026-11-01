import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { tube, V } from "./geo";
import { receiveMovingShadow } from "./movingShadow";
import { REAL } from "../real/flag";
import { realFigure } from "../real/people";

// Farm workers, low-poly and seen from a distance: boots, work trousers, a shirt under a
// hi-vis vest with its two reflective bands, a cap or a hard hat. Each figure is two meshes:
// the body, and the head on its neck pivot so it can look round. Colours are baked per vertex,
// so all of them share one material. Local frame: on the ground, facing +x, y up.

export type Pose = "down" | "hips" | "tablet" | "phone" | "cross" | "point";
export type Look = { shirt: string; trousers: string; vest: string; skin: string; hat: "cap" | "hard"; hatColor: string };

/** The neck pivot, where the head mesh sits. */
export const NECK = 1.5;

const colored = (g: THREE.BufferGeometry, color: string) => {
  const ng = g.index ? g.toNonIndexed() : g;
  ng.deleteAttribute("uv");
  const c = new THREE.Color(color), n = ng.getAttribute("position").count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  ng.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return ng;
};

/** Shoulder, elbow, hand for each arm (s = +1 the right arm, on +z), per pose. */
function arm(pose: Pose, s: number): [THREE.Vector3, THREE.Vector3, THREE.Vector3] {
  const sh = V(0, 1.42, s * 0.2);
  const right = s > 0;
  switch (pose) {
    case "hips":
      return [sh, V(-0.1, 1.18, s * 0.36), V(0.0, 0.98, s * 0.19)];
    case "tablet":
      return [sh, V(0.06, 1.16, s * 0.23), V(0.3, 1.13, s * 0.11)];
    case "cross":
      return [sh, V(0.12, 1.2, s * 0.21), V(0.17, 1.28, -s * 0.08)];
    case "phone":
      return right ? [sh, V(0.06, 1.24, s * 0.3), V(0.04, 1.6, s * 0.13)] : [sh, V(0.02, 1.13, s * 0.24), V(0.05, 0.88, s * 0.23)];
    case "point":
      return right ? [sh, V(0.26, 1.42, s * 0.3), V(0.55, 1.46, s * 0.38)] : [sh, V(0.02, 1.13, s * 0.24), V(0.05, 0.88, s * 0.23)];
    default:
      return [sh, V(0.02, 1.13, s * 0.24), V(0.05, 0.88, s * 0.23)];
  }
}

/** One worker: the body (feet to shoulders, with the arms) and the head (relative to the neck pivot). */
export function figureGeometry(pose: Pose, look: Look) {
  const real = REAL ? realFigure(pose, look) : null;
  if (real) return real;
  const body: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, c: string) => body.push(colored(g, c));
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.27, 0.1, 0.12).translate(0.05, 0.05, s * 0.1), "#2c241d");
    add(tube(V(0, 0.1, s * 0.1), V(0, 0.52, s * 0.1), 0.062, 7, 0.07), look.trousers);
    add(tube(V(0, 0.52, s * 0.1), V(0, 0.93, s * 0.1), 0.07, 7, 0.085), look.trousers);
  }
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 9).scale(0.75, 1, 1.05).translate(0, 0.94, 0), look.trousers);
  add(new THREE.CylinderGeometry(0.2, 0.165, 0.5, 10).scale(0.68, 1, 1).translate(0, 1.24, 0), look.shirt);
  // the vest over the shirt, its bands
  add(new THREE.CylinderGeometry(0.212, 0.18, 0.4, 10, 1, true).scale(0.7, 1, 1).translate(0, 1.21, 0), look.vest);
  for (const y of [1.09, 1.25]) add(new THREE.CylinderGeometry(0.216, 0.21, 0.035, 10, 1, true).scale(0.7, 1, 1).translate(0, y, 0), "#d9dad5");
  add(new THREE.SphereGeometry(0.2, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.68, 0.35, 1).translate(0, 1.46, 0), look.shirt);
  for (const s of [-1, 1]) {
    const [a, b, c] = arm(pose, s);
    add(tube(a, b, 0.052, 6, 0.058), look.shirt);
    add(tube(b, c, 0.042, 6, 0.05), look.shirt);
    add(new THREE.SphereGeometry(0.045, 6, 4).translate(c.x, c.y, c.z), look.skin);
  }
  if (pose === "tablet") add(new THREE.BoxGeometry(0.2, 0.015, 0.27).rotateZ(0.5).translate(0.34, 1.17, 0), "#1c1f22");
  if (pose === "phone") add(new THREE.BoxGeometry(0.02, 0.14, 0.07).translate(0.03, 1.62, 0.1), "#1c1f22");

  const head: THREE.BufferGeometry[] = [];
  const addH = (g: THREE.BufferGeometry, c: string) => head.push(colored(g, c));
  addH(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 7).translate(0, 0.03, 0), look.skin);
  addH(new THREE.SphereGeometry(0.1, 10, 8).scale(1, 1.15, 0.92).translate(0.01, 0.16, 0), look.skin);
  addH(new THREE.BoxGeometry(0.03, 0.03, 0.03).translate(0.105, 0.15, 0), look.skin); // nose
  if (look.hat === "hard") {
    addH(new THREE.SphereGeometry(0.122, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.08, 0.95, 1).translate(0.01, 0.2, 0), look.hatColor);
    addH(new THREE.CylinderGeometry(0.15, 0.155, 0.014, 14).scale(1.1, 1, 1).translate(0.02, 0.2, 0), look.hatColor);
  } else {
    addH(new THREE.SphereGeometry(0.108, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0.005, 0.2, 0), look.hatColor);
    addH(new THREE.CylinderGeometry(0.11, 0.11, 0.012, 10, 1, false, 0, Math.PI).scale(1.3, 1, 1.25).translate(0.02, 0.2, 0), look.hatColor);
  }
  return { body: mergeGeometries(body), head: mergeGeometries(head) };
}

let mat: THREE.MeshStandardMaterial | null = null;
/** The one material every worker shares. */
export function peopleMaterial() {
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
    receiveMovingShadow(mat);
  }
  return mat;
}

/** Hi-vis colours: the fluorescent yellow and orange of a work vest. */
export const HIVIS = { yellow: "#d4f02a", orange: "#ff6a1a" };

/**
 * Who works here, dressed by the one employer: the estate's teal work shirt under the yellow vest
 * for its staff, an ivory shirt and white hard hat for its technicians, a teal cap for its
 * managers. Outside contractors wear their own clothes and the orange vest.
 */
const SHIRT = "#2f5f5c", IVORY = "#e7e3d6", TROUSERS = "#30343a", TEAL = "#1d5b58", HARD = "#f2f0ea";
export const STAFF = {
  picker: { shirt: SHIRT, trousers: TROUSERS, vest: HIVIS.yellow, skin: "#b98a68", hat: "cap", hatColor: IVORY },
  picker2: { shirt: SHIRT, trousers: TROUSERS, vest: HIVIS.yellow, skin: "#a87a58", hat: "cap", hatColor: IVORY },
  driver: { shirt: SHIRT, trousers: TROUSERS, vest: HIVIS.yellow, skin: "#9c6d4c", hat: "cap", hatColor: TEAL },
  hand: { shirt: SHIRT, trousers: TROUSERS, vest: HIVIS.yellow, skin: "#a8775a", hat: "hard", hatColor: HARD },
  mechanic: { shirt: SHIRT, trousers: SHIRT, vest: HIVIS.yellow, skin: "#b07f5e", hat: "cap", hatColor: TEAL },
  tech: { shirt: IVORY, trousers: TROUSERS, vest: HIVIS.yellow, skin: "#c39474", hat: "hard", hatColor: HARD },
  manager: { shirt: IVORY, trousers: "#3b4048", vest: HIVIS.yellow, skin: "#b98a68", hat: "cap", hatColor: TEAL },
  guard: { shirt: "#24364f", trousers: "#24364f", vest: HIVIS.yellow, skin: "#c08f6c", hat: "cap", hatColor: "#24364f" },
  contractor: { shirt: "#5a4a35", trousers: "#2e3135", vest: HIVIS.orange, skin: "#9c6d4c", hat: "hard", hatColor: "#f2c21f" },
} satisfies Record<string, Look>;
