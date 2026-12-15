import * as THREE from "three";
import type { SiteFinish } from "../kit/site";
import { MAX_QUALITY } from "./flag";

// Scanned surfaces (Poly Haven, CC0) on the farm's structures. The structures keep their geometry
// and their metre-scale texture coordinates; only their finishes change, so every building on the
// estate gains the same weathered steel and worn concrete at once.

const loader = new THREE.TextureLoader();
const load = (name: string, kind: "diff" | "nor" | "rough", repeat: number, rotate = 0) => {
  const t = loader.load(`${import.meta.env.BASE_URL}real/tex/${name}_${kind}.jpg`);
  if (kind === "diff") t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.rotation = rotate;
  t.anisotropy = MAX_QUALITY ? 16 : 8;
  return t;
};

function apply(m: THREE.MeshStandardMaterial, name: string, repeat: number, opts: { rotate?: number; tint?: [number, number, number]; metal?: number; normal?: number } = {}) {
  m.map = load(name, "diff", repeat, opts.rotate);
  m.normalMap = load(name, "nor", repeat, opts.rotate);
  m.roughnessMap = load(name, "rough", repeat, opts.rotate);
  m.roughness = 1;
  if (opts.tint) m.color.setRGB(...opts.tint);
  if (opts.metal !== undefined) m.metalness = opts.metal;
  m.normalScale.setScalar(opts.normal ?? 1);
  m.needsUpdate = true;
}

/** Structures. The `tint`s lift each scan to the farm's own paint colour; they may go above 1 because the scans are dark. */
export function upgradeSite(m: Record<SiteFinish, THREE.MeshStandardMaterial>) {
  // wall cladding: pale sheet with vertical ribs, a soft greige rather than the yellow a low sun made of the old cream
  apply(m.clad, "corrugated_iron", 0.5, { tint: [0.86, 0.85, 0.86], metal: 0.12, normal: 0.55 });
  // roofs: weathered dark sheet
  apply(m.roof, "corrugated_iron_02", 0.5, { tint: [1.65, 1.68, 1.7], metal: 0.35, normal: 1.1 });
  // slabs and aprons: worn concrete, with the tyre marks the old procedural one only hinted at
  apply(m.concrete, "concrete_floor_worn_001", 0.28, { tint: [2.45, 2.2, 1.78], metal: 0, normal: 0.8 });
  // windows pick up the evening sky rather than reading as black holes
  (m.glass as THREE.MeshPhysicalMaterial).envMapIntensity = 2.6;
  m.glass.color.set("#2a3b45");
}
