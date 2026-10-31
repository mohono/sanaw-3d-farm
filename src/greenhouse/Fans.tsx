import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box3, tube, V } from "../kit/geo";
import { rng } from "../land/Wheat";
import { GATE, gh } from "./climate";
import { Near, pivoted, rotPatch, type Builders } from "../kit/scene";
import { fanSize, fanWallSlots, fanY, FINE_DETAIL, house, spanX } from "./layout";
import type { Puff } from "./Sprites";

// The exhaust fans on the front gable: 46 belt-driven 1.38 m box fans, three to a span, drawing
// the air through the crop from the pads 64 m away and throwing it out downwind. Each is a
// galvanised box with a venturi ring, a motor on its cross-brace behind a wire guard, six blades,
// and gravity shutters on the outside that lift when the fan blows and drop shut when it stops.
// They run in three stages per compartment, so from the hero view a compartment's row of fans
// darkens group by group as its shutters open. Blades and slats turn in the vertex shader.

const { z1, y: Y } = house;
const HW = (fanSize + 0.22) / 2;
const CY = Y + fanY;
const FACE = z1 + 0.42;

/** Which of the six fan groups a fan belongs to: its compartment, and its stage by place in the span. */
function fanGroup(x: number) {
  const s = Math.floor((x - house.x0) / house.span);
  const k = Math.floor(((x - spanX(s)) / house.span) * 3);
  return (s < 8 ? 0 : 3) + k;
}

export function buildFans({ p }: Builders) {
  const { fans } = fanWallSlots();
  const r = fanSize / 2 + 0.03;
  for (const x of fans) {
    const a = z1 - 0.12, b = FACE;
    // the box
    p.add("galv", box3(x - HW, x + HW, CY + HW - 0.05, CY + HW, a, b), box3(x - HW, x + HW, CY - HW, CY - HW + 0.05, a, b), box3(x - HW, x - HW + 0.05, CY - HW, CY + HW, a, b), box3(x + HW - 0.05, x + HW, CY - HW, CY + HW, a, b));
    // the venturi ring, in a mounting plate with a round hole's corners filled
    p.add("galv", new THREE.CylinderGeometry(r, r, 0.28, 24, 1, true).rotateX(Math.PI / 2).translate(x, CY, z1 + 0.1));
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const cx = x + sx * (HW - 0.14), cy = CY + sy * (HW - 0.14);
      p.add("galv", new THREE.BoxGeometry(0.28, 0.28, 0.02).translate(cx, cy, z1 + 0.1));
    }
    // the motor on its brace, and the belt housing to the hub
    p.add("galvDark", box3(x - HW + 0.05, x + HW - 0.05, CY - 0.03, CY + 0.03, z1 - 0.08, z1 - 0.04));
    p.add("blue", tube(V(x + 0.24, CY + 0.2, z1 - 0.2), V(x + 0.24, CY + 0.2, z1 + 0.02), 0.09, 10));
    p.add("dark", box3(x - 0.04, x + 0.28, CY + 0.02, CY + 0.13, z1 - 0.12, z1 - 0.07));
    p.add("galvDark", tube(V(x, CY, z1 - 0.1), V(x, CY, z1 + 0.14), 0.035, 8));
    // the wire guard on the house side
    for (const k of [-0.55, -0.3, -0.05, 0.2, 0.45]) p.add("galvDark", box3(x - HW + 0.04, x + HW - 0.04, CY + k, CY + k + 0.008, z1 - 0.14, z1 - 0.132));
    // the shutter's side rails
    p.add("galv", box3(x - HW - 0.04, x - HW, CY - HW, CY + HW, b - 0.05, b + 0.04), box3(x + HW, x + HW + 0.04, CY - HW, CY + HW, b - 0.05, b + 0.04));
  }
}

function blades() {
  const { fans } = fanWallSlots();
  const parts: THREE.BufferGeometry[] = [];
  const blade = new THREE.BoxGeometry(0.2, fanSize / 2 - 0.11, 0.012).rotateY(0.42).translate(0, (fanSize / 2 + 0.07) / 2, 0);
  for (const x of fans) {
    const g = fanGroup(x);
    for (let k = 0; k < 6; k++) {
      const b = blade.clone().rotateZ((k / 6) * Math.PI * 2).translate(x, CY, z1 + 0.14);
      parts.push(pivoted(b, x, CY, z1 + 0.14, g));
    }
    parts.push(pivoted(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10).rotateX(Math.PI / 2).translate(x, CY, z1 + 0.14), x, CY, z1 + 0.14, g));
  }
  return mergeGeometries(parts);
}

function slats() {
  const { fans } = fanWallSlots();
  const parts: THREE.BufferGeometry[] = [];
  const N = 6;
  const h = (HW * 2) / N;
  for (const x of fans) {
    const g = fanGroup(x);
    for (let k = 0; k < N; k++) {
      const top = CY + HW - k * h;
      parts.push(pivoted(new THREE.BoxGeometry(HW * 2 - 0.02, h + 0.015, 0.012).translate(x, top - h / 2, FACE), x, top, FACE, g));
    }
  }
  return mergeGeometries(parts);
}

/** The fans' breath: damp air off the pads, a faint drifting haze in front of each running fan. */
export function hazePuffs(low: boolean): Puff[] {
  const r = rng(77);
  const { fans } = fanWallSlots();
  const out: Puff[] = [];
  for (const x of fans) {
    const gate = x < 2.2 ? GATE.haze0 : GATE.haze1;
    for (let k = 0; k < (low ? 1 : 2); k++)
      out.push({ o: [x + (r() - 0.5) * 0.5, CY + (r() - 0.5) * 0.6, FACE + 0.4], v: [(r() - 0.5) * 0.25, 0.14, 1.5 + r() * 0.5], life: 3.8, s0: 1.3, s1: 4.2, gate, wind: 0.3, alpha: 0.11, tone: 0 });
  }
  return out;
}

export function Fans() {
  const bladeGeo = useMemo(blades, []);
  const slatGeo = useMemo(slats, []);
  const mats = useMemo(
    () => ({
      blade: rotPatch(new THREE.MeshStandardMaterial({ color: "#b4babd", metalness: 0.55, roughness: 0.4 }), "z", gh.fanAngle, "fan"),
      slat: rotPatch(new THREE.MeshStandardMaterial({ color: "#c9cdce", metalness: 0.35, roughness: 0.42 }), "x", gh.shutter, "shutter"),
    }),
    [],
  );
  return (
    <group name="gh-fans">
      <Near rect={house} r={FINE_DETAIL}>
        <mesh geometry={bladeGeo} material={mats.blade} frustumCulled={false} />
        <mesh geometry={slatGeo} material={mats.slat} frustumCulled={false} />
      </Near>
    </group>
  );
}
