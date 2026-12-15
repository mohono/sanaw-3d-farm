import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { building, vcyl } from "../kit/build";
import { box3, tint, tube, V } from "../kit/geo";
import { Far, Near } from "../kit/scene";
import { peopleMaterial } from "../kit/people";
import { signBoard } from "../kit/signs";
import { groundAt } from "../land/terrain";
import { rng } from "../land/Wheat";
import { apiary, apiaryGate, hiveBanks, hiveRows, hives, names } from "./layout";
import { beeAt } from "./motion";
import { Instances, oval, Site, Structure } from "./Site";
import { HiveStations } from "./HiveStations";
import type { Tier } from "../perf";

const palette = ["#bc9760", "#879f9b", "#d4c8ad", "#ab765b", "#798c96", "#909577"];
const openHive = hives[hives.length - 16];
const monitoredHive = hives[hives.length - 15];
const detailRange = 47;
const [hx, hz] = openHive,
  base = groundAt(hx, hz);
function build() {
  const site = new Site(),
    p = site.p,
    random = rng(584);
  const { x0, x1, z0, z1 } = apiary;
  for (const z of [z0, z1])
    for (let x = x0; x <= x1; x += 2) {
      if (z === z0 && x === apiaryGate) continue;
      const y = groundAt(x, z);
      p.add("wood", box3(x - 0.05, x + 0.05, y - 0.1, y + 1, z - 0.05, z + 0.05));
      if (x < x1 && (z !== z0 || x < apiaryGate - 2 || x >= apiaryGate + 2))
        for (const h of [0.35, 0.8]) p.add("wood", box3(x, x + 2, y + h, y + h + 0.11, z - 0.03, z + 0.03));
    }
  for (const x of [x0, x1])
    for (let z = z0; z < z1; z += 2) {
      const y = groundAt(x, z);
      if (z > z0) p.add("wood", box3(x - 0.05, x + 0.05, y - 0.1, y + 1, z - 0.05, z + 0.05));
      for (const h of [0.35, 0.8]) p.add("wood", box3(x - 0.03, x + 0.03, y + h, y + h + 0.11, z, z + 2));
    }
  // Keep the service strip behind the flight paths and the gate clear of supplies.
  const storeX = x0 + 5,
    storeZ = z0 + 3;
  building(p, storeX - 4, storeX + 4, storeZ - 2, storeZ + 2, base, 2.5, 0.8, true);
  for (let i = 0; i < 8; i++) {
    const x = storeX - 3 + i * 0.86;
    if (i < 4) {
      for (let k = 0; k <= i; k++)
        p.add("wood", box3(x - 0.3, x + 0.3, base + 0.28 * k, base + 0.28 * k + 0.26, storeZ - 0.3, storeZ + 0.3));
    } else p.add("galv", vcyl(x, storeZ, base, base + 0.88, 0.31), vcyl(x, storeZ, base + 0.88, base + 0.94, 0.33));
  }
  for (const x of hiveBanks) {
    p.add("concrete", vcyl(x + 3, storeZ, base, base + 0.43, 0.85));
    p.add("water", vcyl(x + 3, storeZ, base + 0.43, base + 0.45, 0.76));
  }
  hives.forEach((hive, i) => {
    const [x, z] = hive,
      y = base;
    if (hive === openHive || hive === monitoredHive) return;
    for (const s of [-1, 1]) p.add("wood", box3(x + s * 0.2 - 0.05, x + s * 0.2 + 0.05, y - 0.04, y + 0.26, z - 0.27, z + 0.26));
    p.add("wood", box3(x - 0.33, x + 0.33, y + 0.26, y + 0.31, z - 0.35, z + 0.49));
    p.add("dark", box3(x - 0.28, x + 0.28, y + 0.31, y + 0.36, z - 0.3, z + 0.32));
    const color = palette[(i * 5 + Math.floor(i / 10) * 3) % palette.length];
    for (let k = 0; k < 3; k++) {
      const h = y + 0.35 + k * 0.236;
      site.paint(k === 1 ? "#d5c6ab" : color, box3(x - 0.29, x + 0.29, h, h + 0.228, z - 0.33, z + 0.33));
      p.add("wood", box3(x - 0.28, x + 0.28, h + 0.228, h + 0.236, z - 0.32, z + 0.32));
      p.add("galvDark", box3(x - 0.075, x + 0.075, h + 0.12, h + 0.155, z + 0.33, z + 0.345));
    }
    p.add("galv", box3(x - 0.34, x + 0.34, y + 1.058, y + 1.14, z - 0.38, z + 0.38));
  });
  p.add(
    "galv",
    vcyl(hx + 0.41, hz + 0.21, base, base + 0.24, 0.085),
    vcyl(hx + 0.41, hz + 0.21, base + 0.24, base + 0.35, 0.085, 12, 0.027),
  );
  for (const x of [x0 + 0.6, x1 - 0.6]) {
    for (let z = z0 + 6; z < z1 - 0.5; z += 0.68) {
      site.paint(
        random() < 0.5 ? "#567a34" : "#739142",
        new THREE.IcosahedronGeometry(0.43 + random() * 0.18, 1).translate(x, base + 0.3, z),
      );
    }
  }
  const sign = { ...names.beekeeping, faLines: [`${hives.length} کندوی عسل`], enLines: [`${hives.length} honey bee colonies`] };
  site.boards.push(signBoard(p, apiaryGate + 4.5, z0 - 0.35, -Math.PI / 2, sign, 2.4, 1.8, 0.6));
  return site.finish();
}

// One instanced flower patch per clump. Keep the two paths between banks clear.
function Flowers() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const perStrip = 100;
  const clump = useMemo(
    () =>
      mergeGeometries(
        ["#ccba82", "#e8dbc4", "#a295aa", "#c89d6d"].flatMap((color, i) => {
          const x = Math.cos(i * 1.57) * 0.19,
            z = Math.sin(i * 1.57) * 0.19,
            h = 0.22 + 0.065 * i;
          return [
            tint(tube(V(x, 0, z), V(x + 0.06, h, z), 0.015, 3), "#618333"),
            tint(new THREE.IcosahedronGeometry(0.065).scale(1, 0.6, 1).translate(x + 0.06, h, z), color),
          ];
        }),
      ),
    [],
  );
  useLayoutEffect(() => {
    const random = rng(153),
      o = new THREE.Object3D();
    let i = 0;
    for (const z of hiveRows)
      for (const x of hiveBanks)
        for (let j = 0; j < perStrip; j++) {
          o.position.set(x + (random() - 0.5) * 16.8, base, z + 2.15 + (random() - 0.5) * 0.95);
          o.rotation.y = random() * Math.PI * 2;
          o.scale.setScalar(0.37 + random() * 0.31);
          o.updateMatrix();
          mesh.current!.setMatrixAt(i++, o.matrix);
        }
    mesh.current!.instanceMatrix.needsUpdate = true;
    mesh.current!.computeBoundingSphere();
  }, []);
  return <instancedMesh ref={mesh} args={[clump, peopleMaterial(), hiveRows.length * hiveBanks.length * perStrip]} receiveShadow />;
}

const bounds = new THREE.Sphere().setFromPoints(hives.map(([x, z]) => V(x, base + 1, z)));
bounds.radius += 3;
export function Apiary({ tier }: { tier: Tier }) {
  const bee = useMemo(
    () =>
      mergeGeometries([
        tint(oval(0, 0, 0, 0.029, 0.016, 0.016, 6), "#482600"),
        tint(oval(0, 0.002, 0, 0.014, 0.018, 0.018, 6), "#ec990c"),
        tint(oval(0, 0.018, 0, 0.012, 0.004, 0.036, 6), "#e9dfc9"),
      ]),
    [],
  );
  const smoke = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  const haze = useMemo(
    () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.065, depthWrite: false, color: "#e1dddb" }),
    [],
  );
  return (
    <>
      <Structure build={build} />
      <Near rect={apiary} r={120}>
        <Flowers />
      </Near>
      <Far rect={apiary} r={detailRange}>
        {[openHive, monitoredHive].map(([x, z]) => (
          <mesh key={x} position={[x, base + 0.69, z]}>
            <boxGeometry args={[0.58, 0.84, 0.66]} />
            <meshStandardMaterial color="#b4a58c" />
          </mesh>
        ))}
      </Far>
      <Near rect={apiary} r={detailRange}>
        <HiveStations x={hx} y={base} z={hz} />
      </Near>

      <Instances
        geo={bee}
        count={hives.length * (tier === "low" ? 2 : 5)}
        bounds={bounds}
        range={78}
        pose={(o, i, t) => {
          const { x, y, z } = beeAt(i, t);
          o.position.set(x, y + base, z);
          o.scale.setScalar(0.23);
          o.rotation.y = i + t * 7;
        }}
      />
      <Instances
        geo={smoke}
        material={haze}
        bounds={bounds}
        range={55}
        count={14}
        pose={(o, i, t) => {
          const u = THREE.MathUtils.euclideanModulo(t * 0.42 + i / 14, 1);
          o.position.set(hx + 0.41 + 0.46 * u * u, base + 0.36 + 1.9 * u, hz + 0.21 + 0.08 * Math.sin(u * 11 + t));
          o.scale.setScalar((0.05 + u * 0.23) * Math.min(1, 5 * (1 - u)));
        }}
      />
    </>
  );
}
