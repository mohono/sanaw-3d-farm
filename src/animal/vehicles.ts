import * as THREE from "three";
import { buildTruck, truck } from "../farm/truckModel";
import { buildRowTractor, rowTractor } from "../farm/tractorModel";
import { livery, type Finish } from "../kit/livery";
import { box3, tube, V } from "../kit/geo";
import { vcyl } from "../kit/build";
import { roadWheel } from "../kit/running";
import type { Site } from "./Site";

// Bake parked vehicles into a yard's coloured mesh, including wheels.
export function vehicle(site: Site, kind: "feed" | "milk" | "mixer", x: number, y: number, z: number) {
  const body = (parts: Map<Finish, THREE.BufferGeometry>) => {
    for (const [k, g] of parts) site.paint(livery[k], g.clone().translate(x, y, z));
  };
  function axle(w: ReturnType<typeof roadWheel>, dx: number, r: number, d: number) {
    for (const s of [-1, 1])
      for (const k of ["rim", "tyre"] as const)
        site.paint(
          k === "rim" ? livery.steel : livery.rubber,
          w[k]
            .clone()
            .rotateX(s < 0 ? Math.PI : 0)
            .translate(x + dx, y + r, z + s * d),
        );
  }
  const p = site.p;
  if (kind === "mixer") {
    const tractor = buildRowTractor(),
      { front, rear, wheelbase } = rowTractor;
    body(tractor.parts);
    axle(tractor.rearWheel, 0, rear.r, rear.z);
    axle(tractor.frontWheel, wheelbase, front.r, front.z);
    axle(roadWheel(0.55, 0.42), -5, 0.55, 1.08);
    p.add("dark", box3(x - 7, x - 1, y + 0.5, y + 0.69, z - 0.18, z + 0.18));
    for (const dx of [-5.9, -4.1]) {
      p.add("red", vcyl(x + dx, z, y + 0.69, y + 2.63, 1, 18, 1.38));
      p.add("yellow", vcyl(x + dx, z, y + 2.61, y + 2.72, 1.42));
      site.paint("#9e9048", vcyl(x + dx, z, y + 2.7, y + 2.86, 1.29, 18, 0.8));
    }
    return;
  }
  const m = buildTruck();
  body(m.unit);
  axle(m.front, truck.frontAxle, truck.wheelR, 1.03);
  for (const a of [...truck.driveAxles, ...truck.trailer.axles]) axle(m.dual, a, truck.wheelR, 1.03);
  if (kind === "feed") {
    body(m.trailer);
    p.add("teal", box3(x - 11.93, x + 0.94, y + 3.3, y + 3.47, z - 1.25, z + 1.25));
    p.add("galv", tube(V(x - 11.9, y + 0.9, z), V(x - 11.9, y + 3.7, z), 0.17), tube(V(x - 11.9, y + 3.7, z), V(x - 2, y + 3.7, z), 0.17));
  } else {
    p.add("galvDark", box3(x - 12, x + 0.5, y + 1.06, y + 1.32, z - 1.05, z + 1.05));
    p.add("galv", tube(V(x - 11.2, y + 2.38, z), V(x, y + 2.38, z), 1.1, 32));
    for (const dx of [-11.2, 0]) p.add("galv", new THREE.SphereGeometry(1.09, 24, 16).scale(0.52, 1, 1).translate(x + dx, y + 2.38, z));
    for (const dx of [-10, -6, -2]) {
      p.add("teal", tube(V(x + dx, y + 2.38, z), V(x + dx + 0.12, y + 2.38, z), 1.12, 32));
      p.add("galvDark", vcyl(x + dx, z, y + 3.42, y + 3.63, 0.33));
    }
  }
}
