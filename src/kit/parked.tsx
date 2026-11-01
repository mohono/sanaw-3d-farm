import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as THREE from "three";
import { groundPose } from "./pose";
import { shadowPatch, softDisc } from "./glow";
import { plain } from "./geo";
import { fleetMaterials, type Finish } from "./livery";
import { REAL } from "../real/flag";

// Vehicles standing still, anywhere on the estate: the fleet's finishes with the lamps off, a
// soft patch to sit them on the ground, and a whole car park merged into one mesh per finish.

const blobGeo = softDisc();
const blobMats = new Map<number, THREE.MeshBasicMaterial>();
/** A soft dark patch under something standing on the ground: at this low sun its own shadow falls far away, and this keeps it sitting down. */
export function Blob({ x = 0, len, wid, opacity = 0.55 }: { x?: number; len: number; wid: number; opacity?: number }) {
  if (!blobMats.has(opacity)) blobMats.set(opacity, shadowPatch(opacity));
  return <mesh geometry={blobGeo} material={blobMats.get(opacity)} position={[x, 0.04, 0]} scale={[len, 1, wid]} renderOrder={1} />;
}

let parked: Record<Finish, THREE.MeshStandardMaterial> | null = null;
/** The fleet's finishes for a vehicle standing parked: lamps and beacon off. */
export function parkedMaterials() {
  if (parked) return parked;
  const m = fleetMaterials();
  const off = (k: "lamp" | "amber" | "tail", i: number) => Object.assign(m[k].clone(), { emissiveIntensity: i });
  return (parked = { ...m, lamp: off("lamp", 0.12), amber: off("amber", 0.15), tail: off("tail", 0.3) });
}

/** One parked vehicle: its parts and wheels (from its model), where it stands, and for a private car the colour of its "decal" bodywork. */
export type ParkedVehicle = {
  parts: Map<Finish, THREE.BufferGeometry>;
  wheel: { tyre: THREE.BufferGeometry; rim: THREE.BufferGeometry };
  wheels: { rearX: number; frontX: number; r: number; z: number };
  x: number;
  z: number;
  /** direction it faces, radians in the ground plane */
  heading: number;
  paint?: string;
  rim?: Finish;
};

/** Ready to merge, keeping baked contact darkening where a model has it (and none where it hasn't, so they still merge). */
function mergeable(g: THREE.BufferGeometry) {
  if (!REAL) return plain(g);
  const occ = g.index ? (g.toNonIndexed().getAttribute("aOcc") as THREE.BufferAttribute | undefined) : (g.getAttribute("aOcc") as THREE.BufferAttribute | undefined);
  const p = plain(g);
  p.setAttribute("aOcc", occ ?? new THREE.BufferAttribute(new Float32Array(p.getAttribute("position").count), 1));
  return p;
}

/** A car park as one mesh per finish, each vehicle sat on the drawn ground. */
export function carPark(list: ParkedVehicle[]) {
  const by = new Map<string, THREE.BufferGeometry[]>();
  const add = (key: string, g: THREE.BufferGeometry) => by.set(key, [...(by.get(key) ?? []), g]);
  const mats = parkedMaterials();
  const paints = new Map<string, THREE.MeshStandardMaterial>();
  for (const v of list) {
    const { rearX, frontX, r, z } = v.wheels;
    const pose = groundPose(v.x, v.z, Math.cos(v.heading), Math.sin(v.heading), frontX, -rearX, z);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.roll, pose.yaw, pose.pitch, "YZX"));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(v.x, pose.y, v.z), q, new THREE.Vector3(1, 1, 1));
    for (const [k, g] of v.parts) add(k === "decal" && v.paint ? `#${v.paint}` : k, mergeable(g.clone()).applyMatrix4(m));
    if (v.paint) paints.set(`#${v.paint}`, new THREE.MeshStandardMaterial({ color: v.paint, roughness: 0.32, metalness: 0.55 }));
    for (const x of [rearX, frontX])
      for (const s of [1, -1]) {
        const w = new THREE.Matrix4().makeTranslation(x, r, s * z).multiply(new THREE.Matrix4().makeRotationX(s < 0 ? Math.PI : 0));
        const at = m.clone().multiply(w);
        add("rubber", mergeable(v.wheel.tyre.clone()).applyMatrix4(at));
        add(v.rim ?? "steel", mergeable(v.wheel.rim.clone()).applyMatrix4(at));
      }
  }
  return [...by].map(([k, gs]) => ({ geo: mergeGeometries(gs), mat: paints.get(k) ?? mats[k as Finish] }));
}
