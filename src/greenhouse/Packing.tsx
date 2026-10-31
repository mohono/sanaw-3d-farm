import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { slabM, vcyl } from "../kit/build";
import { box3, plain, tube, uvMeters, V } from "../kit/geo";
import { gh } from "./climate";
import { Lamps, Near, pivoted, rotPatch, type Builders, type Lamp } from "../kit/scene";
import { hall as H, house } from "./layout";

// The packing hall, front-west: harvest carts come in at the dock door on the yard side, crates
// tip onto the washing and grading line, the graded fruit is boxed by hand along the packing
// table, and palletised boxes go into the cold room or straight to the waiting refrigerated
// truck. The long south side stands open to the shade; the condensers on the roof turn all day.

const Y = house.y;
const { x0, x1, z0, z1, eave, rise, dockZ } = H;
const LINE_Z = [z0 + 7.2, z0 + 13];
const LX0 = x0 + 15, LX1 = x1 - 4;

export function buildPacking({ p, flat }: Builders) {
  flat.add("concrete", slabM(x0 - 0.5, x1 + 0.5, -0.3, Y + 0.08, z0 - 0.5, z1 + 3));
  // walls: back and west whole, the south side on columns with a low lintel (open), the east gable with the dock door
  const t = 0.14, zm = (z0 + z1) / 2;
  p.add("clad", slabM(x0, x1, Y, Y + eave, z0, z0 + t), slabM(x0, x0 + t, Y, Y + eave, z0, z1));
  p.add("clad", slabM(x1 - t, x1, Y, Y + eave, z0, dockZ - 2.3), slabM(x1 - t, x1, Y, Y + eave, dockZ + 2.3, z1), slabM(x1 - t, x1, Y + 3.8, Y + eave, dockZ - 2.3, dockZ + 2.3));
  p.add("clad", slabM(x0, x1, Y + 4.2, Y + eave, z1 - t, z1));
  for (let x = x0; x <= x1 + 0.01; x += 7) p.add("frame", vcyl(x, z1 - 0.08, Y, Y + 4.25, 0.09, 8));
  for (const gx of [x0, x1 - t]) {
    const g = new THREE.Shape([new THREE.Vector2(z0, 0), new THREE.Vector2(z1, 0), new THREE.Vector2(zm, rise)]);
    p.add("clad", uvMeters(new THREE.ExtrudeGeometry(g, { depth: t, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(gx + t, Y + eave, 0)));
  }
  const o = 0.5, slope = Math.hypot(zm - z0 + o, rise + o * (rise / (zm - z0)));
  for (const s of [-1, 1]) {
    const plane = new THREE.BoxGeometry(x1 - x0 + o * 2, 0.06, slope).rotateX(s * Math.atan2(rise, zm - z0)).translate((x0 + x1) / 2, Y + eave + rise / 2 - 0.02, zm + (s * (zm - z0 + o)) / 2);
    p.add("roof", uvMeters(plane));
  }
  p.add("galvDark", tube(V(x0 - o, Y + eave + rise + 0.02, zm), V(x1 + o, Y + eave + rise + 0.02, zm), 0.09, 6));
  for (const z of [z0 - o, z1 + o]) p.add("galvDark", tube(V(x0 - o, Y + eave - 0.1, z), V(x1 + o, Y + eave - 0.1, z), 0.08, 8));

  // the cold room: white insulated panels, a heavy door, its evaporator
  const cx0 = x0 + 0.5, cx1 = x0 + 13, cz0 = z0 + 0.5, cz1 = z0 + 13;
  p.add("white", box3(cx0, cx1, Y + 0.08, Y + 3.8, cz0, cz1));
  p.add("galv", box3(cx1 - 0.01, cx1 + 0.04, Y + 0.1, Y + 2.8, cz0 + 4.5, cz0 + 7));
  p.add("dark", box3(cx1 + 0.04, cx1 + 0.08, Y + 1.2, Y + 1.5, cz0 + 6.5, cz0 + 6.8));
  // the rooftop condensers: two boxes on a frame
  for (const dz of [-1.4, 1.4]) {
    const ccx = x0 + 6, ccz = zm + dz;
    p.add("galv", box3(ccx - 1, ccx + 1, Y + eave + rise - 0.1, Y + eave + rise + 0.75, ccz - 1, ccz + 1));
    p.add("dark", vcyl(ccx, ccz, Y + eave + rise + 0.75, Y + eave + rise + 0.77, 0.72, 20));
  }

  // the dock: a raised apron and rubber buffers
  p.add("concrete", slabM(x1, x1 + 0.9, -0.3, Y + 0.32, dockZ - 2.5, dockZ + 2.5));
  for (const dz of [-1.4, 1.4]) p.add("dark", box3(x1 + 0.9, x1 + 1.02, Y + 0.32, Y + 0.72, dockZ + dz - 0.1, dockZ + dz + 0.1));
  p.add("galvDark", box3(x1 - 0.2, x1 - 0.1, Y + 3.8, Y + 4.2, dockZ - 2.4, dockZ + 2.4));

  // the refrigerated truck backed onto the dock: a white box, reefer unit, teal cab
  const tz = dockZ, tb = x1 + 1.05, tl = 9.4;
  p.add("white", box3(tb, tb + tl, Y + 1.15, Y + 3.75, tz - 1.25, tz + 1.25));
  p.add("galv", box3(tb + tl - 0.14, tb + tl - 0.02, Y + 2.2, Y + 3.45, tz - 0.75, tz + 0.75));
  p.add("dark", box3(tb, tb + tl, Y + 0.85, Y + 1.14, tz - 0.55, tz - 0.32), box3(tb, tb + tl, Y + 0.85, Y + 1.14, tz + 0.32, tz + 0.55));
  const cab = tb + tl + 0.2;
  p.add("green", box3(cab, cab + 2.4, Y + 1.0, Y + 3.1, tz - 1.2, tz + 1.2));
  p.add("glass", box3(cab + 2.38, cab + 2.42, Y + 2.0, Y + 2.95, tz - 1.1, tz + 1.1), box3(cab + 0.6, cab + 2.2, Y + 2.1, Y + 2.9, tz + 1.2, tz + 1.21), box3(cab + 0.6, cab + 2.2, Y + 2.1, Y + 2.9, tz - 1.21, tz - 1.2));
  p.add("dark", box3(cab - 0.2, cab + 2.45, Y + 0.72, Y + 1.0, tz - 1, tz + 1));
  for (const wx of [tb + 2.2, tb + 3.5, cab + 1.45]) for (const s of [-1, 1]) p.add("dark", new THREE.CylinderGeometry(0.52, 0.52, 0.34, 18).rotateX(Math.PI / 2).translate(wx, Y + 0.52, tz + s * 1.05));

  // the line's frames and tables stay fixed (the belts and crates move, see below)
  for (const z of LINE_Z) {
    for (let x = LX0; x <= LX1; x += 3.5) for (const s of [-0.45, 0.45]) p.add("galv", vcyl(x, z + s, Y + 0.08, Y + 0.9, 0.035, 6));
    p.add("galv", box3(LX0, LX1, Y + 0.84, Y + 0.92, z - 0.55, z - 0.48), box3(LX0, LX1, Y + 0.84, Y + 0.92, z + 0.48, z + 0.55));
  }
  // the washer tunnel and the optical grader over the first line
  const lz = LINE_Z[0];
  p.add("galv", box3(LX1 - 8, LX1 - 3.5, Y + 0.9, Y + 2.3, lz - 0.7, lz + 0.7));
  p.add("blue", box3(LX1 - 13, LX1 - 10, Y + 0.95, Y + 2.1, lz - 0.68, lz + 0.68));
  p.add("dark", box3(LX1 - 12.4, LX1 - 10.6, Y + 2.1, Y + 2.35, lz - 0.45, lz + 0.45));
  // the sorting cross-belt and bins to the packing table
  p.add("galv", box3(LX1 - 16.5, LX1 - 15, Y + 0.84, Y + 0.92, lz, LINE_Z[1]));
  for (let k = 0; k < 6; k++) {
    const x = LX0 + 2 + k * 4.2, z = LINE_Z[1] + 1.15;
    p.add("wood", box3(x - 1, x + 1, Y + 0.82, Y + 0.88, z - 0.42, z + 0.42));
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.add("galv", vcyl(x + sx * 0.9, z + sz * 0.36, Y + 0.08, Y + 0.82, 0.025, 6));
  }
  // pallets of boxes, waiting by the dock and along the wall
  const stack = (x: number, z: number, levels: number) => {
    p.add("wood", box3(x - 0.6, x + 0.6, Y + 0.08, Y + 0.22, z - 0.5, z + 0.5));
    for (let l = 0; l < levels; l++) p.add("clad", box3(x - 0.55, x + 0.55, Y + 0.22 + l * 0.38, Y + 0.58 + l * 0.38, z - 0.46, z + 0.46));
  };
  stack(x1 - 2.2, dockZ - 3.6, 5);
  stack(x1 - 3.7, dockZ - 3.6, 4);
  stack(x1 - 2.2, dockZ + 3.6, 5);
  stack(x1 - 3.7, dockZ + 3.8, 3);
  stack(x1 - 5.5, z0 + 1.5, 6);
  stack(x1 - 7, z0 + 1.5, 5);
  stack(x1 - 8.5, z0 + 1.5, 6);
}

const CRATES = 30;
const crate = plain(box3(-0.28, 0.28, 0, 0.26, -0.2, 0.2));

/** A belt: dark rubber with lighter cross-cleats, so its travel shows. */
function beltTexture() {
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#26292a";
  g.fillRect(0, 0, 8, 64);
  g.fillStyle = "#4b5052";
  g.fillRect(0, 0, 8, 8);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function Packing() {
  const beltMap = useMemo(beltTexture, []);
  const belt = useMemo(() => {
    const mk = (z: number) => {
      const g = new THREE.PlaneGeometry(LX1 - LX0, 0.92).rotateX(-Math.PI / 2).translate((LX0 + LX1) / 2, Y + 0.9, z);
      const uv = g.getAttribute("uv");
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * (LX1 - LX0));
      return g;
    };
    return mergeGeometries(LINE_Z.map(mk));
  }, []);
  const beltMat = useMemo(() => new THREE.MeshStandardMaterial({ map: beltMap, roughness: 0.7 }), [beltMap]);
  const crateMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#c98a2c", roughness: 0.62 }), []);
  const fruitMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#c8301c", roughness: 0.45 }), []);
  const fanMat = useMemo(() => rotPatch(new THREE.MeshStandardMaterial({ color: "#a7adb0", metalness: 0.5, roughness: 0.4 }), "y", gh.spin, "condenser"), []);
  const condenser = useMemo(() => {
    const out: THREE.BufferGeometry[] = [];
    const zm = (z0 + z1) / 2;
    for (const dz of [-1.4, 1.4]) {
      const x = x0 + 6, z = zm + dz;
      for (const a of [0, 1.05, 2.1]) out.push(pivoted(new THREE.BoxGeometry(1.3, 0.012, 0.2).rotateY(a).translate(x, Y + eave + rise + 0.83, z), x, 0, z, 2));
    }
    return mergeGeometries(out);
  }, []);
  const crates = useRef<THREE.InstancedMesh>(null);
  const fruit = useRef<THREE.InstancedMesh>(null);
  const fruitGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 8; k++) parts.push(plain(new THREE.IcosahedronGeometry(0.052, 0).translate(-0.18 + (k % 4) * 0.12, 0.28, k < 4 ? -0.08 : 0.08)));
    return mergeGeometries(parts);
  }, []);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    beltMap.offset.y = -gh.belt / 0.5;
    const a = crates.current, b = fruit.current;
    if (!a || !b) return;
    const len = LX1 - LX0;
    for (let i = 0; i < CRATES; i++) {
      const line = i % 2;
      const s = ((gh.belt + i * 1.38) % len) / len;
      // both lines run from the dock end toward the cold room
      o.position.set(LX1 - s * len, Y + 0.92, LINE_Z[line]);
      o.updateMatrix();
      a.setMatrixAt(i, o.matrix);
      b.setMatrixAt(i, o.matrix);
    }
    a.instanceMatrix.needsUpdate = true;
    b.instanceMatrix.needsUpdate = true;
  });
  const lamps = useMemo<Lamp[]>(
    () => [
      { at: [LX1 - 12.2, Y + 1.8, LINE_Z[0] + 0.69], color: "#3dff7a", on: () => true },
      { at: [LX1 - 12, Y + 1.8, LINE_Z[0] + 0.69], color: "#ffb020", on: () => Math.sin(gh.t * 2) > 0 },
      { at: [x0 + 13.03, Y + 2.6, z0 + 7], color: "#7fd4ff", on: () => true, size: 0.05 },
    ],
    [],
  );
  return (
    <group name="gh-packing">
      <Near rect={{ x0, x1, z0, z1 }} r={120}>
        <mesh geometry={condenser} material={fanMat} frustumCulled={false} />
      </Near>
      <Near rect={{ x0, x1, z0, z1 }} r={70}>
        <mesh geometry={belt} material={beltMat} />
        <instancedMesh ref={crates} args={[crate, crateMat, CRATES]} frustumCulled={false} />
        <instancedMesh ref={fruit} args={[fruitGeo, fruitMat, CRATES]} frustumCulled={false} />
        <Lamps list={lamps} />
      </Near>
    </group>
  );
}
