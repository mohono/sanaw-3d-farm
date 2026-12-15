import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box3, tint, tube, V } from "../kit/geo";
import { shadowPatch, softDisc } from "../kit/glow";
import { groundAt } from "../land/terrain";
import { cowAt, herd } from "./motion";
import { Instances, oval } from "./Site";
import type { Tier } from "../perf";

const black = "#322b26",
  ivory = "#ebe5d7",
  pink = "#bc8573";
const skin = (g: THREE.BufferGeometry, c = ivory) => tint(g, c);
const ellipsoid = (x: number, y: number, z: number, rx: number, ry: number, rz: number, c = ivory) => skin(oval(x, y, z, rx, ry, rz), c);

// Give each coat a continuous, irregular pattern across the flanks and shoulders.
export function torso(coat: string, phase: number) {
  const g = skin(oval(0, 1.08, 0, 1.04, 0.5, 0.43, 36));
  const pos = g.getAttribute("position"),
    color = g.getAttribute("color"),
    patch = new THREE.Color(coat);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    if (Math.sin(x * 9 + y * 4 + phase) + Math.cos(z * 8 - x * 3 + phase) + Math.sin(y * 12 + z * 4) + 0.4 * Math.cos(x * 21 - z * 13) > -0.18)
      color.setXYZ(i, patch.r, patch.g, patch.b);
  }
  return mergeGeometries([
    g,
    ellipsoid(-0.65, 1.14, 0, 0.405, 0.43, 0.39, coat),
    ellipsoid(0.65, 1.12, 0, 0.39, 0.425, 0.36, coat),
    ellipsoid(-0.61, 0.706, 0, 0.22, 0.18, 0.2, pink),
    skin(tube(V(-0.89, 1.35, 0), V(-1.09, 0.5, 0.08), 0.036, 7, 0.022), coat),
    ellipsoid(-1.09, 0.46, 0.08, 0.055, 0.14, 0.05, black),
  ]);
}

export function face() {
  const parts = [
    skin(tube(V(0, 0, 0), V(0.63, 0.065, 0), 0.29, 12, 0.16), black),
    skin(tube(V(0.235, 0.024, 0), V(0.327, 0.034, 0), 0.269, 16, 0.255), "#117777"),
    skin(box3(0.216, 0.342, -0.314, -0.203, -0.078, 0.078), "#294655"),
    skin(box3(0.225, 0.335, -0.277, -0.247, -0.082, 0.082), "#70e1d7"),
    ellipsoid(0.67, 0.047, 0, 0.228, 0.228, 0.18, black),
    ellipsoid(0.79, 0.05, 0, 0.15, 0.212, 0.086),
    skin(tube(V(0.71, 0.06, 0), V(0.93, -0.175, 0), 0.154, 12, 0.12)),
    ellipsoid(0.94, -0.17, 0, 0.136, 0.105, 0.15, pink),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      ellipsoid(0.58, 0.15, s * 0.238, 0.08, 0.052, 0.155, black),
      skin(box3(0.555, 0.638, 0.03, 0.151, s * 0.331 - 0.014, s * 0.331 + 0.014), "#ffbf34"),
      ellipsoid(0.598, 0.123, s * 0.346, 0.021, 0.021, 0.008, black),
      skin(box3(0.57, 0.625, 0.053, 0.063, s * 0.347 - 0.002, s * 0.347 + 0.002), "#5d3525"),
      ellipsoid(0.77, 0.088, s * 0.158, 0.029, 0.034, 0.024, "#110f0d"),
      ellipsoid(1.047, -0.152, s * 0.07, 0.024, 0.023, 0.023, black),
    );
  }
  return mergeGeometries(parts);
}

export function leg(hind: boolean) {
  const knee = V(hind ? -0.106 : 0, -0.47, 0);
  return mergeGeometries([
    skin(tube(V(0, 0, 0), knee, hind ? 0.166 : 0.115, 8, 0.063), black),
    skin(tube(knee, V(0, -0.84, 0), 0.066, 8, 0.045)),
    ellipsoid(0.021, -0.873, 0, 0.107, 0.067, 0.075, black),
  ]);
}
// Cover the cows' walking paths and bodies without extending into the poultry houses.
const bounds = new THREE.Sphere().setFromPoints(herd.map(({ x, z }) => V(x, 0, z)));
bounds.radius += Math.max(...herd.map((c) => c.radius)) + 3;

export function Herd({ tier }: { tier: Tier }) {
  const models = useMemo(
    () => ({
      bodies: [torso(black, 0), torso("#84422c", 2), torso("#221f21", 4)],
      distant: mergeGeometries([
        skin(oval(0, 1.08, 0, 1, 0.48, 0.4, 6)),
        skin(oval(0.86, 0.95, 0, 0.5, 0.33, 0.27, 5), black),
        ...[-0.65, 0.65].map((x) => skin(tube(V(x, 0, 0), V(x, 1.2, 0), 0.14, 4), black)),
      ]),
      head: face(),
      front: leg(false),
      hind: leg(true),
      disc: softDisc(),
      shadow: shadowPatch(0.6),
    }),
    [],
  );
  const count = herd.length;
  const detail = { bounds, range: tier === "low" ? 245 : 360 };
  const poses = useMemo(() => herd.map((c) => ({ time: NaN, state: cowAt(c, 0), y: 0 })), []);
  function place(o: THREE.Object3D, i: number, t: number) {
    const c = herd[i],
      pose = poses[i],
      size = c.area === "calf" ? 0.56 : 1 + 0.07 * Math.sin(c.phase);
    if (pose.time !== t) {
      pose.time = t;
      pose.state = cowAt(c, t);
      pose.y = groundAt(pose.state.x, pose.state.z) + (c.area === "feed" ? 0.12 : c.area === "calf" ? 0.13 : c.area === "pen" ? 0.04 : 0);
    }
    const { state, y } = pose;
    o.position.set(state.x, y + state.bounce * size, state.z);
    o.rotation.set(0, state.yaw, 0, "YXZ");
    o.scale.setScalar(size);
    return { ...state, size };
  }
  return (
    <>
      <Instances bounds={bounds} minRange={detail.range} count={count} geo={models.distant} pose={place} />
      {models.bodies.map((geo, k) => (
        <Instances {...detail} key={k} count={Math.ceil((count - k) / 3)} geo={geo} pose={(o, i, t) => place(o, i * 3 + k, t)} />
      ))}
      <Instances
        {...detail}
        count={count}
        geo={models.head}
        pose={(o, i, t) => {
          const { size, nod } = place(o, i, t);
          o.translateX(0.72 * size);
          o.position.y += 1.17 * size;
          o.rotation.z = -nod;
        }}
      />
      {[models.front, models.hind].map((geo, k) => (
        <Instances
          key={k}
          {...detail}
          geo={geo}
          count={count * 2}
          pose={(o, i, t) => {
            const s = i % 2 ? 1 : -1,
              { size, step, run } = place(o, Math.floor(i / 2), t);
            o.translateX((k ? -0.69 : 0.67) * size);
            o.translateZ(s * 0.21 * size);
            o.position.y += 0.94 * size;
            o.rotation.z = (k ? -1 : 1) * s * (0.26 + 0.28 * run) * step;
          }}
        />
      ))}
      <Instances
        count={count}
        bounds={bounds}
        geo={models.disc}
        material={models.shadow}
        pose={(o, i, t) => {
          const { size, bounce } = place(o, i, t);
          o.position.y += 0.033 - bounce * size;
          o.scale.set(size * 3, 1, size * 1.52);
        }}
      />
    </>
  );
}
