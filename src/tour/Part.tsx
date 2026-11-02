import { type ReactNode, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import { TOUR } from "./flag";
import { hiddenInChapter } from "./visibility";
import { tour } from "./state";

/** Dev only: leave parts out by name, for timing them one by one, e.g. `?hide=traffic,railway`. */
const HIDE = new Set(import.meta.env.DEV ? (new URLSearchParams(location.search).get("hide")?.split(",") ?? []) : []);

/**
 * One top-level part of the scene, by name. On the tour it is switched off in the chapters whose
 * route can't see it (the table is written by tools/visibility.mjs). Switched off, not unmounted: it
 * comes back on the next chapter with no loading and no shader compile.
 */
export function Part({ name, children }: { name: string; children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    // (a measuring tool may set __partsFrozen to switch parts itself)
    if (TOUR && group.current && !(window as { __partsFrozen?: boolean }).__partsFrozen) group.current.visible = !hiddenInChapter(name, tour.chapter);
  }, -6);
  if (HIDE.has(name)) return null;
  return (
    <group ref={group} name={`part:${name}`}>
      {children}
    </group>
  );
}
