import * as THREE from "three";
import { REAL } from "./flag";

// The realistic version's models stand in for the code-built ones leaf by leaf: a builder still
// builds, and each geometry in what it returns is swapped for the refined one of the same name
// (parts.paint, rearWheel.tyre, ...). Everything the simulation reads, its dimensions and its
// moving pieces, stays exactly as it was. Light on purpose: this file loads in the normal version too.

type Pack = { leaves: Map<string, THREE.BufferGeometry>; whole: boolean };
const packs = new Map<string, Pack>();

/**
 * A `whole` pack is a model built afresh (in Blender, to the same dimensions), not the code's own parts refined:
 * each finish map it covers becomes exactly the pack's finishes, so a finish the new model adds is drawn and one
 * it dropped is not left behind.
 */
export const addPack = (name: string, leaves: Map<string, THREE.BufferGeometry>, whole = false) => void packs.set(name, { leaves, whole });
export const getPack = (name: string) => packs.get(name)?.leaves;

const key = (at: string) => (at || "self").replace(/\./g, "__");

function walk(v: unknown, at: string, p: Pack): unknown {
  if (v instanceof THREE.BufferGeometry) return p.leaves.get(key(at)) ?? v;
  if (v instanceof Map) {
    if (p.whole && [...v.values()].every((x) => x instanceof THREE.BufferGeometry)) {
      const pre = at ? key(at) + "__" : "";
      const mine = [...p.leaves].filter(([k]) => k.startsWith(pre) && !k.slice(pre.length).includes("__"));
      if (mine.length) {
        v.clear();
        for (const [k, g] of mine) v.set(k.slice(pre.length), g);
        return v;
      }
    }
    for (const [k, x] of v) v.set(k, walk(x, at ? `${at}.${k}` : String(k), p));
    return v;
  }
  if (Array.isArray(v)) return v.map((x, i) => walk(x, `${at}.${i}`, p));
  if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
    const o = v as Record<string, unknown>;
    for (const k of Object.keys(o)) o[k] = walk(o[k], at ? `${at}.${k}` : k, p);
    return o;
  }
  return v;
}

/** Swap in the refined geometry for a built model, if the realistic version is on and this model has one. */
export function realize<T>(name: string, built: T): T {
  if (!REAL) return built;
  const p = packs.get(name);
  return p ? (walk(built, "", p) as T) : built;
}
