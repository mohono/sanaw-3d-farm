import { hen } from "./hen";
import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { building, hoop, ladder, slabM, vcyl, type SP } from "../kit/build";
import { box3, tint, tube, V } from "../kit/geo";
import { shadowPatch, softDisc } from "../kit/glow";
import { signBoard } from "../kit/signs";
import { siteMaterials } from "../kit/site";
import { groundAt } from "../land/terrain";
import type { Tier } from "../perf";
import { beds, feedTruck, cutaways, houses, names, poultry, poultryGate } from "./layout";
import { feedLines, flocks, henAt } from "./motion";
import { Instances, oval, Site, Structure, Worker } from "./Site";
import { Near } from "../kit/scene";
import { Brooder, Incubator, Ventilation } from "./Hatchery";
import { EggLine, Feed, SiloGauge } from "./Layers";
import { vehicle } from "./vehicles";

const floor = groundAt(460, -76) + 0.13;
const fans = houses.flatMap((b) => Array.from({ length: 8 }, (_, i) => V(b.x1 + 0.45, floor + 1.62, b.z0 + 1.7 + 1.8 * i)));

function silo(p: SP, x: number, z: number) {
  const y = floor;
  p.add("binWall", vcyl(x, z, y + 3, y + 8.8, 1.64, 28));
  p.add("galv", vcyl(x, z, y + 0.85, y + 3, 0.19, 28, 1.64), vcyl(x, z, y + 8.8, y + 9.9, 1.64, 28, 0.26));
  p.add("teal", hoop(x, z, y + 7.86, 1.65, 0.42), vcyl(x, z, y + 9.9, y + 10.06, 0.34));
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3,
      px = x + 1.5 * Math.cos(a),
      pz = z + 1.5 * Math.sin(a);
    p.add(
      "galvDark",
      vcyl(px, pz, y - 0.18, y + 3.45, 0.075, 8),
      tube(V(px, y, pz), V(x + 1.5 * Math.cos(a + Math.PI / 3), y + 3, z + 1.5 * Math.sin(a + Math.PI / 3)), 0.035, 6),
    );
  }
  p.add("galv", tube(V(x, y + 0.88, z), V(414, y + 2.7, z), 0.099));
  ladder(p, V(x - 1.82, y, z), V(x - 1.82, y + 9, z), V(0, 0, 1), V(-1, 0, 0));
}

function build() {
  const site = new Site(),
    p = site.p,
    y = floor;
  site.yard(poultry, poultryGate);
  site.boards.push(
    signBoard(
      p,
      382,
      poultryGate + 7,
      Math.PI,
      { ...names.poultry, faLines: ["سالن‌های پرورش طیور"], enLines: ["Poultry houses 01 – 03"] },
      3.2,
      2.4,
    ),
  );
  houses.forEach((b, i) => {
    const { x0, x1, z0, z1 } = b,
      z = (z0 + z1) / 2,
      cutaway = cutaways[i];
    p.add("concrete", slabM(x0 - 0.7, x1 + 0.7, y - 0.32, y, z0 - 0.7, z1 + 0.7));
    building(p, x0, x1, z0, z1, y, 3.8, 2, true, cutaway);
    // Washable partitions separate the display bay from the rest of each house.
    for (const x of [cutaway.x0, cutaway.x1]) {
      p.add("clad", slabM(x - 0.045, x + 0.045, y, y + 3.68, z0, z1));
      p.add("teal", box3(x - 0.05, x + 0.05, y, y + 0.48, z0, z1));
    }
    for (const [a, b] of [
      [x0, cutaway.x0],
      [cutaway.x1, x1],
    ])
      p.add("clad", slabM(a, b, y, y + 3.8, z1 - 0.12, z1));
    site.paint("#c6a575", box3(cutaway.x0, cutaway.x1, y, y + 0.025, z0 + 0.16, z1));
    for (let x = cutaway.x0; x <= cutaway.x1; x += 6) {
      p.add(
        "galvDark",
        vcyl(x, z1, y, y + 3.8, 0.075, 8),
        tube(V(x, y + 3.8, z1), V(x, y + 5.8, z), 0.064, 8),
        tube(V(x, y + 3.8, z1), V(x, y + 3.8, z0), 0.055, 8),
      );
      p.add("lamp", vcyl(x, z, y + 3.2, y + 3.71, 0.26, 12, 0.04));
    }
    if (i === 0) {
      // Separate the nursery equipment aisle from the adult birds.
      p.add("clad", slabM(cutaway.x0, cutaway.x1, y, y + 2.45, -125.7, -125.62));
      for (const h of [0.12, 2.41]) p.add("galvDark", box3(cutaway.x0, cutaway.x1, y + h, y + h + 0.043, -125.72, -125.6));
    }
    for (const z of feedLines[i].slice(0, 3)) {
      p.add(
        "galv",
        tube(V(cutaway.x0, y + 0.54, z), V(cutaway.x1, y + 0.54, z), 0.048),
        tube(V(cutaway.x0, y + 0.32, z + 1.88), V(cutaway.x1, y + 0.32, z + 1.88), 0.025),
      );
      for (let x = cutaway.x0 + 1; x <= cutaway.x1 - 1; x += 1.78) {
        site.paint("#924e36", vcyl(x, z, y + 0.07, y + 0.16, 0.21, 24), vcyl(x, z + 1.88, y + 0.21, y + 0.31, 0.034, 6));
        site.paint("#c4b799", vcyl(x, z, y + 0.16, y + 0.55, 0.147, 20, 0.055));
      }
      for (let x = cutaway.x0; x <= cutaway.x1; x += 6) p.add("galvDark", vcyl(x, z, y + 0.54, y + 3.84, 0.012, 4));
    }
    site.boards.push(
      signBoard(
        p,
        x0 - 2,
        z + 7,
        Math.PI,
        { fa: "سالن " + (i + 1), en: "HOUSE 0" + (i + 1), faLines: ["مرغداری ساناو"], enLines: ["SANAW poultry"] },
        1.6,
        1.2,
      ),
    );
    for (const s of [-1, 1]) {
      silo(p, 406, z + 4 * s);
      const wall = z + s * 8;
      p.add(
        "teal",
        box3(x0, x0 + 31, y, y + 0.5, wall - 0.06, wall + 0.06),
        box3(x1 - 32, x1, y, y + 0.5, wall - 0.06, wall + 0.06),
      );
      p.add("screen", box3(416, 440, y + 0.65, y + 2.85, wall - 0.21, wall + 0.21));
      for (let x = 416; x <= 440; x += 2) p.add("galv", vcyl(x, wall + s * 0.23, y + 0.58, y + 3, 0.04, 6));
      for (const h of [0.6, 2.93]) p.add("teal", box3(415.8, 440.2, y + h, y + h + 0.12, wall - 0.37, wall + 0.37));
      for (let x = 479; x < 510; x += 3) p.add("dark", box3(x, x + 1.3, y + 2.45, y + 2.86, wall - 0.14, wall + 0.14));
    }
    p.add("teal", box3(x0 - 0.1, x0, y, y + 2.9, z - 1.5, z + 1.5));
    for (let x = 419; x < 513; x += 9) {
      p.add("galvDark", vcyl(x, z, y + 5.7, y + 6.6, 0.35), vcyl(x, z, y + 6.6, y + 6.94, 0.56, 12, 0.07));
    }
  });
  for (const { x, y, z } of fans) {
    p.add("galvDark", box3(x - 0.49, x - 0.17, y - 0.83, y + 0.83, z - 0.83, z + 0.83));
    p.add("dark", tube(V(x - 0.22, y, z), V(x - 0.07, y, z), 0.76, 24));
    p.add(
      "galv",
      new THREE.TorusGeometry(0.76, 0.048, 6, 24).rotateY(Math.PI / 2).translate(x, y, z),
      tube(V(x, y, z), V(x + 0.2, y, z), 0.15),
    );
  }
  for (const bed of beds) {
    const z = (bed.z0 + bed.z1) / 2;
    for (const side of [bed.z0, bed.z1]) p.add("concrete", slabM(bed.x0, bed.x1, y - 0.2, y, side - 0.09, side + 0.09));
    for (const x of [420, 463, 506]) {
      p.add("galvDark", vcyl(x, z, y - 0.18, y + 5.9, 0.08, 8), box3(x - 0.15, x + 0.15, y + 5.8, y + 6, z - 1, z + 1));
      for (const s of [-1, 1]) p.add("lamp", box3(x - 0.13, x + 0.13, y + 5.75, y + 5.8, z + s * 0.75 - 0.24, z + s * 0.75 + 0.24));
    }
  }
  // Utility block, tanks and office by the gate.
  for (const z of [-96, -61]) {
    building(p, 395, 406, z, z + 8, y - 0.14, 3.4, 1.1);
    p.add("teal", box3(397, 398.5, y - 0.13, y + 2.5, z + 7.99, z + 8.1));
    p.add("glass", box3(400, 404.5, y + 0.95, y + 2.42, z + 7.99, z + 8.08));
  }
  for (const x of [398, 403]) p.add("blue", vcyl(x, -47, y - 0.15, y + 4.4, 1.88), vcyl(x, -47, y + 4.4, y + 4.86, 1.88, 24, 0.5));
  vehicle(site, "feed", feedTruck.x, y - 0.13, feedTruck.z);
  return site.finish();
}

const birdsBounds = cutaways.map((b) => new THREE.Sphere(V((b.x0 + b.x1) / 2, floor, (b.z0 + b.z1) / 2), 18));
const fansBounds = new THREE.Sphere(V(514, floor + 1.6, -82), 60);
const activeFlocks = flocks.map((flock) => flock.slice(0, 192));
function Birds({ tier }: { tier: Tier }) {
  const { body, head, shadow, disc, distant, wing } = useMemo(() => {
    const cream = "#fff2d6";
    return {
      ...hen(),
      distant: tint(oval(0, 0.18, 0, 0.22, 0.155, 0.14, 5), cream),
      shadow: shadowPatch(0.54),
      disc: softDisc(),
    };
  }, []);
  const flyers = useMemo(() => activeFlocks.map((flock) => flock.flatMap((h, i) => (h.canFly ? [i] : []))), []);
  const poses = useMemo(() => activeFlocks.map((flock) => flock.map((h) => ({ time: NaN, state: henAt(h, 0) }))), []);
  // Share the models while each house selects its own level of detail.
  return activeFlocks.map((flock, house) => {
    const bounds = birdsBounds[house];
    const common = { count: flock.length, range: tier === "low" ? 90 : 150, bounds };
    function state(i: number, t: number) {
      const current = poses[house][i];
      if (current.time !== t) {
        current.time = t;
        current.state = henAt(flock[i], t);
      }
      return current.state;
    }
    function pose(o: THREE.Object3D, i: number, t: number, part: "body" | "head" | "shadow") {
      const { x, z, yaw, resting, step, peck, lift, crouch, pitch } = state(i, t);
      const h = floor + 0.026;
      o.position.set(x, h, z);
      o.rotation.set(0, yaw, 0, "YXZ");
      if (part === "shadow") {
        o.scale.set(0.57 - lift * 0.18, 1, 0.37 - lift * 0.12);
        return;
      }
      o.position.y += lift - 0.04 * crouch + (resting ? -0.047 : 0.012 * Math.abs(step));
      if (part === "head") {
        o.translateX(0.095);
        o.position.y += 0.19;
        o.rotation.z = resting ? 0.36 : -peck * 1.78 + step * 0.12 + pitch;
      } else o.rotation.z = step * 0.05 + pitch;
    }
    return (
      <group key={house} name={`poultry-flock-${house + 1}`}>
        <Instances
          bounds={bounds}
          minRange={common.range}
          range={440}
          count={flock.length}
          geo={distant}
          pose={(o, i, t) => pose(o, i, t, "body")}
        />
        <Instances {...common} geo={body} pose={(o, i, t) => pose(o, i, t, "body")} />
        <Instances {...common} geo={head} pose={(o, i, t) => pose(o, i, t, "head")} />
        <Instances
          {...common}
          count={flyers[house].length * 2}
          geo={wing}
          pose={(o, i, t) => {
            const index = flyers[house][Math.floor(i / 2)];
            const h = state(index, t);
            if (!h.wing) {
              o.scale.setScalar(0);
              return;
            }
            const side = i % 2 ? 1 : -1;
            o.rotation.set(0, h.yaw, 0, "YXZ");
            o.position.set(h.x, floor + 0.244 + h.lift, h.z);
            o.translateZ(side * 0.08);
            o.rotation.x = (side === 1 ? 0 : Math.PI) - side * h.flap;
            o.scale.setScalar(Math.min(1, h.wing * 3));
          }}
        />
        <Instances {...common} geo={disc} material={shadow} pose={(o, i, t) => pose(o, i, t, "shadow")} />
      </group>
    );
  });
}

export function Poultry({ tier }: { tier: Tier }) {
  const blades = useMemo(
    () =>
      mergeGeometries(
        Array.from({ length: 6 }, (_, i) =>
          new THREE.BoxGeometry(0.045, 0.59, 0.16)
            .rotateY(0.28)
            .translate(0, 0.41, 0)
            .rotateX((i * Math.PI) / 3),
        ),
      ),
    [],
  );
  return (
    <>
      <Structure build={build} />
      <Worker x={411} z={-112} />
      <Instances
        count={fans.length}
        bounds={fansBounds}
        range={400}
        material={siteMaterials().galv}
        geo={blades}
        pose={(o, i, t) => {
          o.position.copy(fans[i]);
          o.rotation.x = i + t * (9 + (i % 3));
        }}
      />
      <Birds tier={tier} />
      <Near rect={cutaways[0]} r={47}>
        <group position={[461, floor + 0.026, -124]}>
          <Brooder />
          <group position-x={6}>
            <Incubator />
          </group>
          <group position-x={-6}>
            <Ventilation />
          </group>
        </group>
      </Near>
      <Near rect={cutaways[1]} r={47}>
        <group position={[461, floor + 0.026, -76]}>
          <Feed />
        </group>
      </Near>
      <Near rect={{ x0: 404, x1: 408, z0: -80, z1: -76 }} r={47}>
        <group position={[406, floor, -78]}>
          <SiloGauge />
        </group>
      </Near>
      <Near rect={cutaways[2]} r={47}>
        <group position={[461, floor + 0.026, -28]}>
          <EggLine />
        </group>
      </Near>
    </>
  );
}
