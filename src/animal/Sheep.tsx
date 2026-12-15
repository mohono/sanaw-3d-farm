import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { building, gate, rail, slabM, vcyl } from "../kit/build";
import { box3, tint, tube, V } from "../kit/geo";
import { shadowPatch, softDisc } from "../kit/glow";
import { signBoard } from "../kit/signs";
import { groundAt } from "../land/terrain";
import type { Tier } from "../perf";
import { names, sheepField, sheepGate, sheepShelter } from "./layout";
import { sheep, sheepAt } from "./motion";
import { Instances, oval, Site, Structure } from "./Site";

function build() {
  const site = new Site(),
    p = site.p;
  const { x0, x1, z0, z1 } = sheepField;
  // The cattle pasture's west fence forms the fourth side.
  const at = (x: number, z: number) => V(x, groundAt(x, z), z);
  for (const [a, b] of [
    [at(x1, z0), at(x0, z0)],
    [at(x0, z0), at(x0, sheepGate - 2)],
    [at(x0, sheepGate + 2), at(x0, z1)],
    [at(x0, z1), at(x1, z1)],
  ]) {
    const n = Math.ceil(a.distanceTo(b) / 3);
    const posts = Array.from({ length: n + 1 }, (_, i) => {
      const q = a.clone().lerp(b, i / n);
      const base = at(q.x, q.z);
      p.add("wood", vcyl(base.x, base.z, base.y - 0.1, base.y + 1.23, 0.07, 8));
      return base;
    });
    for (let i = 1; i < posts.length; i++) {
      for (const h of [0.37, 0.73, 1.08]) p.add("wood", tube(posts[i - 1].clone().add(V(0, h, 0)), posts[i].clone().add(V(0, h, 0)), 0.045, 6));
    }
  }
  gate(p, at(x0, sheepGate - 2), 4, Math.PI / 2, 1.32);
  site.boards.push(
    signBoard(p, x0 - 1, sheepGate - 5, Math.PI, { ...names.livestock, faLines: ["گوسفند و بره"], enLines: ["Sheep and lambs"] }, 2.4, 1.8),
  );

  const b = sheepShelter,
    y = groundAt(b.x0, b.z0);
  p.add("concrete", slabM(b.x0 - 0.3, b.x1 + 0.3, y - 0.2, y + 0.08, b.z0 - 0.3, b.z1 + 1));
  building(p, b.x0, b.x1, b.z0, b.z1, y + 0.08, 3.2, 1.24, true);
  for (let i = 0; i < 5; i++) p.add("wood", vcyl(b.x0 + 5.5 * i, b.z1, y, y + 3.3, 0.12, 8));
  site.paint("#c4a060", box3(b.x0 + 0.25, b.x1 - 0.25, y + 0.08, y + 0.14, b.z0 + 0.25, b.z1));
  // Low hay rack and water trough under the open eave.
  for (const z of [b.z1 - 0.3, b.z1 + 0.4]) rail(p, [V(369, y + 0.08, z), V(379, y + 0.08, z)], 0.68, "galv");
  site.paint("#c9a450", box3(369, 379, y + 0.08, y + 0.52, b.z1 - 0.26, b.z1 + 0.36));
  p.add("galvDark", box3(382, 388, y + 0.08, y + 0.5, b.z1 - 0.28, b.z1 + 0.5));
  p.add("water", box3(382.09, 387.91, y + 0.5, y + 0.52, b.z1 - 0.2, b.z1 + 0.42));
  return site.finish();
}

const wool = "#f1e5c9",
  face = "#453932",
  dark = "#211e1a";
const part = (color: string, x: number, y: number, z: number, a: number, b: number, c: number, n = 9) => tint(oval(x, y, z, a, b, c, n), color);
function sheepModels() {
  const fleece = part(wool, 0, 0.68, 0, 0.64, 0.39, 0.35, 22);
  const pos = fleece.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const curl = Math.sin(x * 39 + y * 28) + Math.cos(z * 36 - y * 33) + Math.sin(z * 45 + x * 30);
    const scale = 1 + 0.018 * curl;
    pos.setXYZ(i, x * scale, 0.68 + (y - 0.68) * scale, z * scale);
  }
  fleece.computeVertexNormals();
  const body = mergeGeometries([fleece, part(wool, 0.4, 0.74, 0, 0.32, 0.32, 0.31), part("#dfcfb4", -0.61, 0.61, 0, 0.12, 0.18, 0.1)]);
  const head = mergeGeometries([
    part(face, 0.22, 0.03, 0, 0.23, 0.205, 0.17),
    part(face, 0.38, -0.05, 0, 0.18, 0.135, 0.12),
    part(dark, 0.505, -0.067, 0, 0.073, 0.076, 0.105),
    part(wool, 0.16, 0.186, 0, 0.17, 0.088, 0.16),
    ...[-1, 1].flatMap((s) => [
      part(face, 0.13, 0.08, s * 0.22, 0.084, 0.05, 0.158),
      part("#bd8c79", 0.18, 0.09, s * 0.246, 0.04, 0.028, 0.1),
      part("#100f0e", 0.32, 0.075, s * 0.148, 0.035, 0.033, 0.025),
      part("#f6ebc5", 0.33, 0.086, s * 0.168, 0.009, 0.009, 0.009, 5),
    ]),
  ]);
  const leg = mergeGeometries([
    part("#e6d6ba", 0, -0.09, 0, 0.098, 0.188, 0.09),
    tint(tube(V(0, -0.18, 0), V(0, -0.51, 0), 0.05, 7, 0.033), face),
    part(dark, 0.018, -0.54, 0, 0.06, 0.049, 0.046, 6),
  ]);
  const distant = mergeGeometries([
    part(wool, 0, 0.65, 0, 0.65, 0.43, 0.36, 7),
    part(face, 0.6, 0.77, 0, 0.24, 0.19, 0.17, 6),
    ...[-0.36, 0.36].map((x) => tint(tube(V(x, 0, 0), V(x, 0.6, 0), 0.08, 5), face)),
  ]);
  return { body, head, leg, distant, shadow: shadowPatch(0.55), disc: softDisc() };
}

const bounds = new THREE.Sphere().setFromPoints(sheep.map((c) => V(c.x, 0, c.z)));
bounds.radius += 9;
export function Sheep({ tier }: { tier: Tier }) {
  const models = useMemo(sheepModels, []);
  const count = sheep.length;
  const detail = { count, bounds, range: tier === "low" ? 150 : 245 };
  const poses = useMemo(() => sheep.map((c) => ({ time: NaN, state: sheepAt(c, 0), y: 0 })), []);
  function place(o: THREE.Object3D, i: number, t: number) {
    const pose = poses[i];
    if (pose.time !== t) {
      pose.time = t;
      pose.state = sheepAt(sheep[i], t);
      pose.y = groundAt(pose.state.x, pose.state.z);
    }
    const { state, y } = pose;
    const size = i % 5 === 0 ? 0.68 : 1 + 0.065 * Math.cos(sheep[i].phase);
    o.position.set(state.x, y + state.bounce * size, state.z);
    o.rotation.set(0, state.yaw, 0, "YXZ");
    o.scale.setScalar(size);
    return { state, size, y };
  }
  return (
    <group name="sheep">
      <Structure build={build} />
      <Instances count={count} bounds={bounds} minRange={detail.range} geo={models.distant} pose={place} />
      <Instances {...detail} geo={models.body} pose={place} />
      <Instances
        {...detail}
        geo={models.head}
        pose={(o, i, t) => {
          const { state, size } = place(o, i, t);
          o.translateX(0.45 * size);
          o.position.y += (0.86 - 0.24 * Math.sin(state.nod)) * size;
          o.rotation.z = -state.nod;
        }}
      />
      <Instances
        {...detail}
        count={count * 4}
        geo={models.leg}
        pose={(o, i, t) => {
          const { state, size } = place(o, Math.floor(i / 4), t);
          const side = i % 2 ? 1 : -1,
            front = i % 4 < 2 ? 1 : -1;
          o.translateX(front * 0.36 * size);
          o.translateZ(side * 0.16 * size);
          o.position.y += 0.59 * size;
          o.rotation.z = front * side * state.step * (0.34 + 0.31 * state.run);
        }}
      />
      <Instances
        count={count}
        bounds={bounds}
        geo={models.disc}
        material={models.shadow}
        pose={(o, i, t) => {
          const { size, y } = place(o, i, t);
          o.position.y = y + 0.023;
          o.scale.set(1.86 * size, 1, size);
        }}
      />
    </group>
  );
}
