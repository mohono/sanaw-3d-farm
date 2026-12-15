import { useMemo } from "react";
import * as THREE from "three";
import { bar, V } from "../kit/geo";
import { rng } from "../land/Wheat";
import { GATE } from "./climate";
import { Bars, Near } from "../kit/scene";
import { fogHeight as FOG_Y, house, mistHeight, partitionX, rowZ, spanX } from "./layout";
import type { Puff } from "./Sprites";

// The high-pressure fog: two stainless lines along every span at 5.2 m, a nozzle about every
// 2 m (one per 8–9 m² of floor), fed at some 70 bar by the pump in the fertigation room with RO
// water, so the droplets evaporate before reaching the leaves and leave no scale on the nozzles.
// It runs in pulses in the compartment that is venting: the puffs here are the visible part.

const { spans, span } = house;

export function fogPuffs(low: boolean): Puff[] {
  const r = rng(909);
  const n = low ? 260 : 620;
  const out: Puff[] = [];
  for (let i = 0; i < n; i++) {
    const comp = i % 2;
    const x = comp ? partitionX + r() * (house.x1 - partitionX) : house.x0 + r() * (partitionX - house.x0);
    const z = rowZ.z0 + r() * (rowZ.z1 - rowZ.z0);
    out.push({ o: [x, FOG_Y - r() * 0.6, z], v: [(r() - 0.5) * 0.3, -0.12 - r() * 0.1, (r() - 0.5) * 0.3], life: 7 + r() * 4, s0: 1.6, s1: low ? 6.5 : 5, gate: comp ? GATE.fog1 : GATE.fog0, wind: 0, alpha: low ? 0.2 : 0.14, tone: 0 });
  }
  return out;
}

export function Fog({ nursery }: { nursery: boolean }) {
  const y = nursery ? mistHeight : FOG_Y;
  const { lines, colors } = useMemo(() => {
    const lines: THREE.Matrix4[] = [], colors: THREE.Color[] = [];
    const steel = new THREE.Color("#d7dcde"), brass = new THREE.Color("#b0853e");
    lines.push(bar(V(house.x0 + 1, y + 0.1, rowZ.z1), V(house.x1 - 1, y + 0.1, rowZ.z1), 0.04));
    colors.push(steel);
    for (let s = 0; s < spans; s++)
      for (const f of [0.25, 0.75]) {
        const x = spanX(s) + span * f;
        lines.push(bar(V(x, y + 0.1, rowZ.z0), V(x, y + 0.1, rowZ.z1), 0.014));
        colors.push(steel);
        for (let z = rowZ.z0 + 1; z < rowZ.z1; z += 2) {
          lines.push(bar(V(x, y + 0.1, z), V(x, y - 0.01, z), 0.018));
          colors.push(brass);
        }
      }
    return { lines, colors };
  }, [y]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ metalness: 0.7, roughness: 0.35 }), []);
  return (
    <Near rect={{ x0: house.x0, x1: house.x1, z0: house.z0, z1: house.z1 }} r={60}>
      <Bars list={lines} colors={colors} material={mat} />
    </Near>
  );
}
