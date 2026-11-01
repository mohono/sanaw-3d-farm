import * as THREE from "three";
import { REAL } from "./flag";

// The realistic version's models stand in for the code-built ones leaf by leaf: a builder still
// builds, and each geometry in what it returns is swapped for the refined one of the same name
// (parts.paint, rearWheel.tyre, ...). Everything the simulation reads, its dimensions and its
// moving pieces, stays exactly as it was. Light on purpose: this file loads in the normal version too.

const packs = new Map<string, Map<string, THREE.BufferGeometry>>();

export const addPack = (name: string, leaves: Map<string, THREE.BufferGeometry>) => void packs.set(name, leaves);
export const getPack = (name: string) => packs.get(name);

const key = (at: string) => (at || "self").replace(/\./g, "__");

function walk(v: unknown, at: string, p: Map<string, THREE.BufferGeometry>): unknown {
  if (v instanceof THREE.BufferGeometry) return p.get(key(at)) ?? v;
  if (v instanceof Map) {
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
