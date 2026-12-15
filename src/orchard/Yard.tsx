import { Meter } from "../tour/Meter";
import { storyOn } from "../story/now";
import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { building, hoop, rail, slabM, vcyl, type SP } from "../kit/build";
import { box3, tube, V } from "../kit/geo";
import { lampPost } from "../kit/furniture";
import { signBoard, type SignText } from "../kit/signs";
import { pivoted, rotPatch, Near, hash2, type Builders } from "../kit/scene";
import { BIN, binStack, buildingLine, chemStore, coldRoom, grading, mixPad, shed, yard } from "./layout";
import { orch, stackPick } from "./work";
import { groundAt } from "../land/terrain";

// The buildings, in one row along the yard, across the whole lot, west to east. The machinery
// shed, open on its long south side, with the implements not in use. The insulated cold room, sized
// for this block's crop (Golab keeps poorly, so it comes straight in), its condenser on the roof and
// its door facing the grading line's end. The grading line under its roof. The empty bins, stacked.
// The locked chemical store in its bund, and the concrete mix pad where the sprayer fills. Everything
// stands on a yard graded flat, so one floor height serves.

const G = () => groundAt((yard.x0 + yard.x1) / 2, (yard.z0 + yard.z1) / 2);
const gy = G();

/** The condenser's fans on the cold room roof. */
const FANS = [0, 1, 2].map((i) => ({ x: coldRoom.x0 + 4.5 + i * 3.4, z: coldRoom.z0 + 3.5 }));

function shedBuild(p: SP, flat: SP) {
  const { x0, x1, z0, z1, eave, rise } = shed;
  flat.add("concrete", slabM(x0 - 0.3, x1 + 0.3, gy - 0.3, gy + 0.08, z0 - 0.3, z1 + 1.5));
  building(p, x0, x1, z0, z1, gy, eave, rise, true);
  // the open side's posts and the header they carry
  for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 4) p.add("frame", vcyl(x, z1 - 0.1, gy, gy + eave, 0.09, 8));
  p.add("frame", box3(x0, x1, gy + eave - 0.2, gy + eave, z1 - 0.2, z1));
  // inside: a mulcher and a spare trailer, drums, a workbench and a parts rack
  p.add("orange", box3(x0 + 3, x0 + 5.2, gy + 0.3, gy + 1.05, z0 + 2, z0 + 3.6));
  p.add("dark", box3(x0 + 3.1, x0 + 5.1, gy, gy + 0.3, z0 + 2.1, z0 + 3.5));
  p.add("green", box3(x0 + 8, x0 + 11, gy + 0.55, gy + 0.68, z0 + 1.6, z0 + 3.2));
  for (const x of [x0 + 8.4, x0 + 10.6]) p.add("dark", new THREE.CylinderGeometry(0.34, 0.34, 0.2, 12).rotateX(Math.PI / 2).translate(x, gy + 0.34, z0 + 1.55));
  for (let k = 0; k < 5; k++) p.add("blue", vcyl(x0 + 15 + k * 0.72, z0 + 1, gy, gy + 0.9, 0.3, 10));
  p.add("wood", box3(x0 + 20, x0 + 25, gy + 0.85, gy + 0.93, z0 + 0.6, z0 + 1.4));
  for (const x of [x0 + 20.2, x0 + 24.8]) p.add("frame", box3(x - 0.05, x + 0.05, gy, gy + 0.85, z0 + 0.7, z0 + 1.3));
}

function gradingBuild(p: SP, flat: SP) {
  const { x0, x1, z0, z1, eave, rise } = grading;
  const zm = (z0 + z1) / 2;
  flat.add("concrete", slabM(x0 - 0.3, x1 + 0.3, gy - 0.3, gy + 0.08, z0 - 0.3, z1 + 0.3));
  // a roof on posts, open all round for the air (building's walls would close it, so roof only)
  for (const x of [x0, x0 + (x1 - x0) / 2, x1])
    for (const z of [z0, z1]) p.add("frame", vcyl(x, z, gy, gy + eave, 0.09, 8));
  const o = 0.5, run = zm - z0 + o, slope = Math.hypot(run, rise);
  for (const s of [-1, 1]) {
    const plane = new THREE.BoxGeometry(x1 - x0 + o * 2, 0.06, slope);
    plane.rotateX(s * Math.atan2(rise, zm - z0));
    plane.translate((x0 + x1) / 2, gy + eave + rise / 2 - (o * rise) / (zm - z0) / 2, zm + (s * run) / 2);
    p.add("roof", plane);
  }
  // the line, x-wise from tipper (east) to the fill end (west): tip hopper, roller table, sizer, bin fillers
  const ly = gy + 0.95, lz = z0 + 7;
  p.add("galv", box3(x1 - 3.1, x1 - 0.8, gy + 0.1, gy + 1.2, lz - 0.85, lz + 0.85)); // water dump tank
  p.add("blue", box3(x1 - 3, x1 - 0.9, gy + 1.0, gy + 1.05, lz - 0.75, lz + 0.75));
  p.add("galvDark", box3(x0 + 1.5, x1 - 3.1, ly - 0.08, ly, lz - 0.5, lz + 0.5));
  for (const x of [x0 + 2, x0 + 5, x0 + 8, x0 + 11]) for (const s of [-1, 1]) p.add("frame", box3(x - 0.04, x + 0.04, gy, ly, lz + s * 0.46 - 0.04, lz + s * 0.46 + 0.04));
  // operator's guard, the control panel
  p.add("white", box3(x0 + 7, x0 + 7.6, gy + 0.9, gy + 1.7, lz + 0.7, lz + 0.85));
  rail(p, [V(x0 + 2, gy + 0.08, lz + 1.3), V(x1 - 3.4, gy + 0.08, lz + 1.3)], 0.9, "yellow");
  // the graded bins at the west end
  for (const x of [x0 + 1.1, x0 + 2.5]) for (const s of [-1, 1]) p.add("wood", box3(x - 0.6, x + 0.6, gy + 0.08, gy + 0.8, lz + s * 1.4 - 0.6, lz + s * 1.4 + 0.6));
}

function coldBuild(p: SP, flat: SP) {
  const { x0, x1, z0, z1, eave, doorZ, doorW, doorH } = coldRoom;
  flat.add("concrete", slabM(x0 - 0.3, x1 + 6.2, gy - 0.3, gy + 0.08, z0 - 0.3, z1 + 0.8));
  // insulated panel walls, the door frame cut from the east wall
  p.add("white", slabM(x0, x1, gy, gy + eave, z0, z0 + 0.15), slabM(x0, x1, gy, gy + eave, z1 - 0.15, z1), slabM(x0, x0 + 0.15, gy, gy + eave, z0, z1));
  p.add("white", slabM(x1 - 0.15, x1, gy, gy + eave, z0, doorZ - doorW / 2));
  p.add("white", slabM(x1 - 0.15, x1, gy, gy + eave, doorZ + doorW / 2, z1));
  p.add("white", slabM(x1 - 0.15, x1, gy + doorH, gy + eave, doorZ - doorW / 2, doorZ + doorW / 2));
  // the panels' vertical seams
  for (let z = z0 + 2.4; z < z1 - 0.5; z += 2.4) if (Math.abs(z - doorZ) > doorW / 2 + 0.1) p.add("galv", box3(x1, x1 + 0.03, gy, gy + eave, z - 0.05, z + 0.05));
  for (let x = x0 + 2.4; x < x1 - 0.5; x += 2.4) p.add("galv", box3(x - 0.05, x + 0.05, gy, gy + eave, z1, z1 + 0.03));
  // inside, dark: a floor and back, stacks of bins behind the door
  p.add("dark", slabM(x0 + 0.15, x1 - 0.15, gy + 0.08, gy + 0.12, z0 + 0.15, z1 - 0.15));
  // the shallow roof and the door's track
  p.add("roof", box3(x0 - 0.3, x1 + 0.3, gy + eave, gy + eave + 0.14, z0 - 0.3, z1 + 0.3));
  p.add("galvDark", box3(x1 + 0.1, x1 + 0.2, gy + doorH + 0.05, gy + doorH + 0.2, doorZ - doorW / 2 - 3.5, doorZ + doorW / 2 + 0.2));
  // the condenser: a long box on the roof with three fans in it, its refrigerant lines down to the room
  const cy = gy + eave + 0.14;
  for (const f of FANS) {
    p.add("galv", box3(f.x - 1.6, f.x + 1.6, cy + 0.55, cy + 1.15, f.z - 1.2, f.z + 1.2));
    p.add("dark", vcyl(f.x, f.z, cy + 1.15, cy + 1.2, 0.95, 18));
    p.add("galvDark", hoop(f.x, f.z, cy + 1.25, 1, 0.1, 18));
  }
  for (const s of [-1, 1]) p.add("frame", box3(FANS[0].x - 2, FANS[2].x + 2, cy, cy + 0.55, FANS[0].z + s * 1 - 0.05, FANS[0].z + s * 1 + 0.05));
  p.add("copper", tube(V(FANS[2].x + 1.7, cy + 0.6, FANS[2].z), V(x1 - 0.4, cy + 0.05, z0 + 3), 0.03, 6));
  // the evaporators' drain and a thermometer panel by the door
  p.add("dark", box3(x1 + 0.02, x1 + 0.08, gy + 1.3, gy + 1.8, doorZ + doorW / 2 + 0.3, doorZ + doorW / 2 + 0.75));
}

function chemBuild(p: SP, flat: SP) {
  const { x0, x1, z0, z1, eave } = chemStore;
  // a masonry store in its own bund kerb, louvres high up for air, a steel door with a hasp
  const k = 0.5;
  flat.add("concrete", slabM(x0 - k, x1 + 0.2, gy - 0.3, gy + 0.08, z0 - k, z1 + k));
  p.add("concrete", slabM(x0 - k, x0 - k + 0.15, gy, gy + 0.22, z0 - k, z1 + k), slabM(x0 - k, x1 + 0.2, gy, gy + 0.22, z0 - k, z0 - k + 0.15), slabM(x0 - k, x1 + 0.2, gy, gy + 0.22, z1 + k - 0.15, z1 + k));
  p.add("clad", slabM(x0, x1, gy, gy + eave, z0, z1));
  p.add("roof", box3(x0 - 0.3, x1 + 0.3, gy + eave, gy + eave + 0.12, z0 - 0.3, z1 + 0.3));
  p.add("galvDark", box3(x0 - 0.01, x0 + 0.02, gy + 0.3, gy + 2.3, z0 + 2.4, z0 + 3.5)); // door
  p.add("yellow", box3(x0 - 0.03, x0, gy + 1.05, gy + 1.15, z0 + 2.4, z0 + 2.75)); // hasp
  for (let i = 0; i < 4; i++) p.add("dark", box3(x0 - 0.015, x0, gy + eave - 0.5 + i * 0.09, gy + eave - 0.46 + i * 0.09, z0 + 1, z0 + 2));
  // the mix pad: a falling floor to a sump, standpipe and hose, an induction hopper, a wash station
  const m = mixPad;
  flat.add("concrete", slabM(m.x0, m.x1, gy - 0.3, gy + 0.07, m.z0, m.z1));
  p.add("dark", box3((m.x0 + m.x1) / 2 - 0.6, (m.x0 + m.x1) / 2 + 0.6, gy + 0.07, gy + 0.09, m.z1 - 1.2, m.z1 - 0.6)); // sump grating
  p.add("blue", tube(V(m.x1 - 1.2, gy, m.z0 + 2.2), V(m.x1 - 1.2, gy + 3.1, m.z0 + 2.2), 0.05, 8));
  p.add("blue", tube(V(m.x1 - 1.2, gy + 3.1, m.z0 + 2.2), V(m.x1 - 3.2, gy + 3.1, m.z0 + 4), 0.04, 8));
  p.add("dark", tube(V(m.x1 - 3.2, gy + 3.1, m.z0 + 4), V(m.x1 - 3.3, gy + 2.2, m.z0 + 4.3), 0.03, 6));
  p.add("white", box3(m.x1 - 0.9, m.x1 - 0.2, gy + 0.07, gy + 1.05, m.z0 + 0.8, m.z0 + 1.4)); // induction hopper
  p.add("green", box3(m.x1 - 0.9, m.x1 - 0.65, gy + 0.07, gy + 1.5, m.z0 + 3.2, m.z0 + 3.5)); // eye wash
}

/** Where the empty bins stand: three-high stacks in blocks, a gap to the one the forklift is on. */
export const BIN_SPOTS = (() => {
  const out: { x: number; y: number; z: number; yaw: number }[] = [];
  const { x0, x1, z0, z1 } = binStack;
  const stepX = BIN.w + 0.16, stepZ = BIN.d + 0.16;
  for (let x = x0 + 1; x < x1 - 0.5; x += stepX)
    for (let z = z0 + 1; z < z1 - 0.4; z += stepZ) {
      const levels = 2 + Math.floor(hash2(Math.round(x * 3), Math.round(z * 3)) * 2.6);
      for (let l = 0; l < levels; l++) out.push({ x, y: gy + 0.04 + l * (BIN.h + 0.02), z, yaw: (hash2(x, l) - 0.5) * 0.04 });
    }
  // the stack the forklift takes its empties from, out in front of the rest
  for (let l = 0; l < 2; l++) out.push({ x: stackPick.x, y: gy + 0.04 + l * (BIN.h + 0.02), z: stackPick.z, yaw: 0 });
  return out;
})();

const SIGNS: { at: [number, number]; facing: number; t: SignText; w?: number; h?: number; low?: number }[] = [
  { at: [-122.5, yard.z1 - 1.2], facing: Math.PI / 2, t: { fa: "باغ سیب صنعتی", en: "COMMERCIAL APPLE ORCHARD", faLines: ["پایه M9 · سیستم داربستی", "ورود با مجوز · سرعت ۱۰"], enLines: ["M9 rootstock · trellis system", "Permit only · 10 km/h"] } },
  { at: [coldRoom.x1 + 0.4, coldRoom.z1 + 1], facing: Math.PI / 2, t: { fa: "سردخانه و درجه‌بندی", en: "COLD ROOM · GRADING", faLines: ["در را بسته نگه دارید"], enLines: ["Keep the door shut"] }, w: 2, h: 1.5, low: 0.7 },
  { at: [chemStore.x0 - 1, chemStore.z1 + 1], facing: Math.PI / 2, t: { fa: "انبار سموم", en: "CHEMICAL STORE", faLines: ["خطر · فقط افراد مجاز", "لباس حفاظتی الزامی"], enLines: ["Danger · authorised only", "Protective clothing required"] }, w: 2, h: 1.5, low: 0.7 },
  { at: [mixPad.x0 + 1.2, mixPad.z1 - 0.3], facing: Math.PI / 2, t: { fa: "سکوی پر کردن سمپاش", en: "SPRAYER MIX PAD", faLines: ["هنگام پر کردن: دستکش و ماسک"], enLines: ["When filling: gloves and mask"] }, w: 1.8, h: 1.35, low: 0.7 },
  { at: [binStack.x0 + 1, binStack.z1 + 0.6], facing: Math.PI / 2, t: { fa: "باکس میوه", en: "FRUIT BINS", faLines: ["حداکثر چهار ردیف روی هم"], enLines: ["Stack no higher than four"] }, w: 1.6, h: 1.2, low: 0.7 },
];

export function buildYard({ p, flat }: Builders) {
  shedBuild(p, flat);
  gradingBuild(p, flat);
  coldBuild(p, flat);
  chemBuild(p, flat);
  // a diesel tank in a bund by the shed
  const dx = -226, dz = buildingLine - 4;
  p.add("concrete", slabM(dx - 2.3, dx + 2.2, gy, gy + 0.3, dz - 1.4, dz + 1.4));
  p.add("green", new THREE.CylinderGeometry(0.75, 0.75, 3, 16).rotateZ(Math.PI / 2).translate(dx, gy + 1.15, dz));
  p.add("frame", box3(dx - 1.3, dx - 1.1, gy + 0.3, gy + 0.6, dz - 0.7, dz + 0.7), box3(dx + 1.1, dx + 1.3, gy + 0.3, gy + 0.6, dz - 0.7, dz + 0.7));
  // yard lamps
  for (const x of [-224, -198, -172, -145, -116.5]) lampPost(p, x, buildingLine + 3, gy);
  for (const x of [-224, -146]) lampPost(p, x, grading.z0 - 1, gy);
  return { boards: SIGNS.map((s) => signBoard(p, s.at[0], s.at[1], s.facing, s.t, s.w, s.h, s.low)) };
}

function fanBlades() {
  const parts: THREE.BufferGeometry[] = [];
  const cy = gy + coldRoom.eave + 0.14 + 1.2;
  const blade = new THREE.BoxGeometry(0.78, 0.012, 0.2).rotateX(0.35).translate(0.42, 0, 0);
  FANS.forEach((f, i) => {
    for (let k = 0; k < 5; k++) parts.push(pivoted(blade.clone().rotateY((k / 5) * Math.PI * 2 + i).translate(f.x, cy, f.z), f.x, cy, f.z, 0));
  });
  return mergeGeometries(parts);
}

/** Rollers on the grading table, apples going along them. */
function rollerGeometry() {
  const { x0, x1, z0 } = grading;
  const parts: THREE.BufferGeometry[] = [];
  const ly = gy + 0.98, lz = z0 + 7;
  for (let x = x0 + 1.7; x < x1 - 3.2; x += 0.18) parts.push(pivoted(new THREE.CylinderGeometry(0.05, 0.05, 1, 8).rotateX(Math.PI / 2).translate(x, ly, lz), x, ly, 0, 0));
  return mergeGeometries(parts);
}

const APPLES = 90;
const rollerAngle = [0];
const fanAngle = [0];

function GradingLine() {
  const { x0, x1, z0 } = grading;
  const ly = gy + 1.06, lz = z0 + 7;
  const span = x1 - 3.3 - (x0 + 1.8);
  const rollers = useMemo(rollerGeometry, []);
  const rollerMat = useMemo(() => rotPatch(new THREE.MeshStandardMaterial({ color: "#7a8a86", roughness: 0.6, metalness: 0.2 }), "z", rollerAngle, "orch-roller"), []);
  const ref = useRef<THREE.InstancedMesh>(null);
  const appleGeo = useMemo(() => new THREE.IcosahedronGeometry(0.04, 1), []);
  const appleMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#d8c24f", roughness: 0.45 }), []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  useLayoutEffect(() => {
    ref.current!.frustumCulled = false;
  }, []);
  useFrame(() => {
    rollerAngle[0] = orch.spin[2];
    const im = ref.current;
    if (!im) return;
    for (let i = 0; i < APPLES; i++) {
      const u = (i / APPLES + orch.belt / span) % 1;
      m.makeTranslation(x1 - 3.3 - u * span, ly, lz + (hash2(i, 3) - 0.5) * 0.72);
      im.setMatrixAt(i, m);
    }
    im.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <mesh geometry={rollers} material={rollerMat} frustumCulled={false} />
      <instancedMesh ref={ref} args={[appleGeo, appleMat, APPLES]} />
    </>
  );
}
export function Yard({ boards }: { boards: { geo: THREE.BufferGeometry; tex: THREE.Texture }[] }) {
  const blades = useMemo(fanBlades, []);
  const bladeMat = useMemo(() => rotPatch(new THREE.MeshStandardMaterial({ color: "#a5acaf", metalness: 0.5, roughness: 0.4 }), "y", fanAngle, "orch-condenser"), []);
  const door = useRef<THREE.Mesh>(null);
  const doorMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e6e4dc", roughness: 0.5 }), []);
  useFrame(() => {
    if (storyOn("orchard.coldComp") !== false) fanAngle[0] = orch.spin[1];
    if (door.current) door.current.position.z = coldRoom.doorZ - orch.door * (coldRoom.doorW + 0.1);
  });
  const nearRect = { x0: yard.x0, x1: yard.x1, z0: yard.z0, z1: yard.z1 };
  return (
    <group name="or-yard">
      {/* the cold room's sliding door */}
      <mesh ref={door} material={doorMat} position={[coldRoom.x1 + 0.1, gy + coldRoom.doorH / 2, coldRoom.doorZ]}>
        <boxGeometry args={[0.1, coldRoom.doorH, coldRoom.doorW]} />
      </mesh>
      <Near rect={nearRect} r={110}>
        <mesh geometry={blades} material={bladeMat} frustumCulled={false} />
        {boards.map((b, i) => (
          <mesh key={i} geometry={b.geo}>
            <meshStandardMaterial map={b.tex} roughness={0.6} />
          </mesh>
        ))}
      </Near>
      <Near rect={nearRect} r={60}>
        <GradingLine />
        <Meter position={[-200.74,2.59,103.14]} yaw={Math.PI/2} width={1.59}
          title={["کنترل سردخانه","Cold room"]}
          rows={t=>{
            const on=storyOn("orchard.coldComp") ?? (t%12>6);
            return [on?"5.1 °C  82 %":"4.6 °C  84 %","M1  "+Number(on)+"   300 s","D1  "+Number(orch.door>.05)];
          }}/>
      </Near>
    </group>
  );
}
