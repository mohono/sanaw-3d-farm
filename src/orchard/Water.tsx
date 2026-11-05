import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { hoop, ladder, slabM, vcyl } from "../kit/build";
import { bar, box3, tube, V } from "../kit/geo";
import { Bars, Lamps, Near, pivoted, rotPatch, type Builders, type Lamp } from "../kit/scene";
import { groundAt } from "../land/terrain";
import { crossAlley, head, headland, lot, lotAll, runs, southSections, valves } from "./layout";
import { storyOn } from "../story/now";
import { EMIT, orch, wr } from "./work";
import { FAN_LAMP } from "./FrostFan";
import type { PuffSpec } from "./Puffs";

// The orchard's own water, drip being what a dry-summer block on a well can afford. The well lifts
// into a corrugated buffer tank; the booster draws from it through two sand filters and a disc
// filter (which backflush in the rest between shifts), past the fertigation skid with its three
// stock tanks and venturi injectors, into a main along the cross alley. Four valves on the main
// take the zones in turn, with nutrients dosed in the middle of a shift and plain water flushing
// the lines at its end. Close up, a damp strip spreads under the row being watered.

const g = groundAt((head.x0 + head.x1) / 2, (head.z0 + head.z1) / 2);
const { well: W, tank: T } = head;
const FILTER = { x: -106.5, z: -40.4 };
const PUMP = { x: -101.5, z: -40.4 };
const SKID = { x: -112.5, z: -40.2 };
const MAIN_Z = crossAlley.z1 - 0.7;

/** A surface turned to face the other way: an open cylinder seen from within. */
function insideOut(geo: THREE.BufferGeometry) {
  const n = geo.index ? geo.toNonIndexed() : geo;
  const pos = n.getAttribute("position"), nor = n.getAttribute("normal");
  for (let i = 0; i < pos.count; i += 3) {
    const ax = pos.getX(i + 1), ay = pos.getY(i + 1), az = pos.getZ(i + 1);
    pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
    pos.setXYZ(i + 2, ax, ay, az);
  }
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i));
  return n;
}

export function buildWater({ p, flat }: Builders) {
  flat.add("concrete", slabM(head.x0, head.x1, g - 0.3, g + 0.07, head.z0, head.z1));

  // the wellhead
  const x = W.x, z = W.z, y = g + 0.2;
  p.add("concrete", slabM(x - 1.6, x + 1.6, g, y, z - 1.6, z + 1.6));
  p.add("blue", vcyl(x, z, y, y + 0.7, 0.28, 16, 0.22));
  p.add("blue", vcyl(x, z, y + 0.7, y + 1.65, 0.29, 18));
  for (let k = 0; k < 6; k++) p.add("blue", hoop(x, z, y + 0.82 + k * 0.13, 0.32, 0.03, 18));
  p.add("galv", new THREE.CylinderGeometry(0.3, 0.38, 0.13, 18).translate(x, y + 1.9, z));
  p.add("white", box3(x + 1.7, x + 2.4, g, g + 1.5, z - 0.5, z + 0.5)); // starter panel
  // its rising main, over to the tank's top
  const py = y + 0.38;
  p.add("galv", tube(V(x, py, z), V(T.x - T.r - 0.5, py, T.z + 0.2), 0.065, 10));
  p.add("blue", new THREE.CylinderGeometry(0.13, 0.13, 0.26, 12).rotateZ(Math.PI / 2).translate(x + 3.2, py, z + 0.3)); // meter
  p.add("galv", tube(V(T.x - T.r - 0.5, py, T.z + 0.2), V(T.x - T.r - 0.5, g + T.h + 0.5, T.z + 0.2), 0.065, 10));
  p.add("galv", tube(V(T.x - T.r - 0.5, g + T.h + 0.5, T.z + 0.2), V(T.x - T.r + 0.9, g + T.h + 0.5, T.z + 0.2), 0.065, 10));

  // the buffer tank: bolted corrugated rings, dark inside, its water level, a ladder
  p.add("concrete", slabM(T.x - T.r - 0.3, T.x + T.r + 0.3, g, g + 0.14, T.z - T.r - 0.3, T.z + T.r + 0.3));
  p.add("binWall", vcyl(T.x, T.z, g + 0.14, g + T.h, T.r, 36, T.r, true));
  p.add("galv", hoop(T.x, T.z, g + T.h, T.r + 0.03, 0.08, 36));
  p.add("galvDark", hoop(T.x, T.z, g + T.h / 2, T.r + 0.02, 0.05, 36));
  p.add("dark", insideOut(vcyl(T.x, T.z, g + 0.15, g + T.h - 0.02, T.r - 0.04, 32, T.r - 0.04, true)));
  p.add("blue", vcyl(T.x, T.z, g + T.h - 0.8, g + T.h - 0.76, T.r - 0.06, 32));
  const a = V(T.x, g + 0.14, T.z + T.r + 0.26);
  ladder(p, a, a.clone().setY(g + T.h + 1), V(1, 0, 0), V(0, 0, 1), 2.4);

  // booster pump on its plinth, from the tank
  const q = PUMP;
  p.add("concrete", slabM(q.x - 1.2, q.x + 1.2, g, g + 0.26, q.z - 0.7, q.z + 0.7));
  p.add("blue", new THREE.CylinderGeometry(0.18, 0.18, 0.7, 14).rotateZ(Math.PI / 2).translate(q.x + 0.4, g + 0.56, q.z));
  p.add("green", new THREE.CylinderGeometry(0.22, 0.22, 0.32, 14).rotateZ(Math.PI / 2).translate(q.x - 0.25, g + 0.56, q.z));
  p.add("galv", tube(V(T.x, g + 0.45, T.z + T.r), V(q.x + 0.75, g + 0.56, q.z), 0.06, 10));

  // the sand filters, a pair on legs, and the disc filter after them
  const f = FILTER;
  for (const dx of [-1.15, 0.15]) {
    p.add("blue", vcyl(f.x + dx, f.z, g + 0.42, g + 1.45, 0.48, 16));
    p.add("blue", new THREE.SphereGeometry(0.48, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1).translate(f.x + dx, g + 1.45, f.z));
    p.add("blue", new THREE.SphereGeometry(0.48, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.5, 1).translate(f.x + dx, g + 0.42, f.z));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.add("galvDark", tube(V(f.x + dx + sx * 0.32, g, f.z + sz * 0.32), V(f.x + dx + sx * 0.26, g + 0.5, f.z + sz * 0.26), 0.025, 5));
  }
  p.add("galv", tube(V(f.x + 1.3, g + 0.56, f.z), V(q.x - 0.4, g + 0.56, q.z), 0.06, 10));
  p.add("galv", tube(V(f.x - 2, g + 1.7, f.z + 0.6), V(f.x + 1.3, g + 1.7, f.z + 0.6), 0.06, 8));
  p.add("galv", tube(V(f.x - 2, g + 0.3, f.z + 0.6), V(f.x + 1.3, g + 0.3, f.z + 0.6), 0.06, 8));
  for (let k = 0; k < 4; k++) p.add("red", vcyl(f.x - 2.3 - k * 0.3, f.z + 1, g + 0.2, g + 0.72, 0.1, 10));
  // the backflush drain, out to a soakaway
  p.add("dark", tube(V(f.x, g + 0.3, f.z + 1), V(f.x, g + 0.1, f.z + 3.4), 0.05, 6));
  p.add("concrete", slabM(f.x - 0.8, f.x + 0.8, g + 0.07, g + 0.1, f.z + 3.2, f.z + 4.6));

  // the fertigation skid under a little roof: three stock tanks (A, B, acid) in their bund, injectors
  const s = SKID;
  const wall = (ax: number, bx: number, az: number, bz: number) => p.add("concrete", slabM(ax, bx, g, g + 0.32, az, az + 0.1), slabM(ax, bx, g, g + 0.32, bz - 0.1, bz), slabM(ax, ax + 0.1, g, g + 0.32, az, bz), slabM(bx - 0.1, bx, g, g + 0.32, az, bz));
  wall(s.x - 2.6, s.x + 2.2, s.z - 1.6, s.z + 1.2);
  for (const [dx, band] of [[-1.7, "blue"], [-0.35, "green"], [1.05, "red"]] as const) {
    p.add("white", vcyl(s.x + dx, s.z - 0.2, g + 0.08, g + 1.55, 0.58, 18));
    p.add("white", vcyl(s.x + dx, s.z - 0.2, g + 1.55, g + 1.72, 0.58, 18, 0.14));
    p.add(band, hoop(s.x + dx, s.z - 0.2, g + 1.3, 0.59, 0.14, 18));
    p.add("dark", tube(V(s.x + dx, g + 0.36, s.z + 0.38), V(s.x + dx, g + 0.95, s.z + 1.5), 0.016, 5));
  }
  p.add("galv", box3(s.x - 1.8, s.x + 1.4, g + 0.75, g + 1.4, s.z + 1.5, s.z + 1.56)); // injector board
  for (let k = 0; k < 3; k++) p.add("white", tube(V(s.x - 1.2 + k * 1.1, g + 0.9, s.z + 1.6), V(s.x - 1.2 + k * 1.1, g + 1.3, s.z + 1.6), 0.03, 8));
  p.add("white", box3(s.x + 1.7, s.x + 2.3, g + 0.6, g + 1.6, s.z + 1.5, s.z + 1.75)); // controller
  for (const dx of [-2.9, 2.5]) for (const dz of [-1.9, 2.1]) p.add("frame", vcyl(s.x + dx, s.z + dz, g, g + 2.75, 0.05, 6));
  p.add("roof", box3(s.x - 3.2, s.x + 2.8, g + 2.75, g + 2.81, s.z - 2.2, s.z + 2.4));
  // from the filters, through the injectors, out as the main (buried across the yard, surfacing at the riser)
  p.add("galv", tube(V(f.x - 2, g + 0.3, f.z + 0.6), V(s.x + 1.4, g + 0.8, s.z + 1.52), 0.05, 8));
  p.add("blue", tube(V(s.x - 1.8, g + 0.8, s.z + 1.52), V(s.x - 2.2, g + 0.1, s.z + 2.4), 0.06, 8));
  p.add("blue", tube(V(s.x - 2.2, g + 0.1, s.z + 2.4), V(s.x - 2.8, g - 0.1, s.z + 2.4), 0.055, 8));
  // the riser, from the end of the buried run, and the main along the cross alley
  p.add("dark", tube(V(-116.5, g + 0.06, headland.front), V(-116.5, g + 0.06, MAIN_Z), 0.055, 8));
  p.add("dark", tube(V(lot.x0 + 8, g + 0.08, MAIN_Z), V(-102, g + 0.08, MAIN_Z), 0.06, 8));
  // and on, buried under the cross road, down the east margin to the south orchard's alley
  const zS = southSections[1].z0 - 0.7;
  p.add("dark", tube(V(lot.x0 + 8, g + 0.08, zS), V(-99.5, g + 0.08, zS), 0.06, 8));
  p.add("dark", tube(V(-99.5, g + 0.08, -13), V(-99.5, g + 0.08, zS), 0.06, 8));
  // the valve boxes
  for (const v of valves) {
    p.add("concrete", slabM(v.x - 0.6, v.x + 0.6, g, g + 0.08, v.z - 0.45, v.z + 0.45));
    p.add("green", box3(v.x - 0.4, v.x + 0.4, g + 0.08, g + 0.7, v.z - 0.28, v.z + 0.28));
    p.add("red", vcyl(v.x, v.z, g + 0.7, g + 0.96, 0.05, 8));
    p.add("red", new THREE.CylinderGeometry(0.11, 0.11, 0.03, 10).translate(v.x, g + 0.98, v.z));
  }
}

function fanGeo() {
  const y = g + 2.55;
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) parts.push(pivoted(new THREE.BoxGeometry(0.2, 0.012, 0.05).translate(0.1, 0, 0).rotateY((k * Math.PI) / 2).translate(W.x, y, W.z), W.x, y, W.z, 0));
  return mergeGeometries(parts);
}

/** Each lateral's connection, and the sub-mains: drawn close up. */
function subMains() {
  const list: THREE.Matrix4[] = [], colors: THREE.Color[] = [];
  const c = new THREE.Color("#141516");
  const zs = [...new Set(runs.map((r) => (r.z1 <= crossAlley.z0 ? r.z1 + 0.5 : r.z0 - 0.5)))];
  for (const z of zs) {
    const on = runs.filter((r) => (r.z1 <= crossAlley.z0 ? r.z1 + 0.5 : r.z0 - 0.5) === z);
    const y = groundAt(on[0].x, z) + 0.05;
    list.push(bar(V(on[0].x, y, z), V(on[on.length - 1].x, y, z), 0.05));
    colors.push(c);
    for (const r of on) {
      list.push(bar(V(r.x + 0.04, y, z), V(r.x + 0.04, y + 0.38, r.z1 <= crossAlley.z0 ? r.z1 : r.z0), 0.02));
      colors.push(c);
    }
  }
  return { list, colors };
}

/** The damp strip under the rows: spots from each emitter merging as a shift goes on. */
function wetGeometry() {
  const pos: number[] = [], zone: number[] = [], along: number[] = [];
  for (const r of runs) {
    const w = 1.1, a = groundAt(r.x, r.z0) + 0.05, b = groundAt(r.x, r.z1) + 0.05;
    const q: [number, number, number, number][] = [
      [r.x - w, a, r.z0, 0],
      [r.x + w, a, r.z0, 1],
      [r.x + w, b, r.z1, 1],
      [r.x - w, a, r.z0, 0],
      [r.x + w, b, r.z1, 1],
      [r.x - w, b, r.z1, 0],
    ];
    for (const [x, y, z, u] of q) {
      pos.push(x, y, z);
      zone.push(r.zone);
      along.push(u);
    }
  }
  const g2 = new THREE.BufferGeometry();
  g2.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g2.setAttribute("aZone", new THREE.Float32BufferAttribute(zone, 1));
  g2.setAttribute("aU", new THREE.Float32BufferAttribute(along, 1));
  return g2;
}

function wetMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uWet: { value: orch.wet } },
    vertexShader: /* glsl */ `
      attribute float aZone, aU;
      uniform float uWet[4];
      varying float vWet, vU;
      varying vec2 vXZ;
      void main() {
        vWet = uWet[int(aZone + 0.5)];
        vU = aU;
        vXZ = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vWet, vU;
      varying vec2 vXZ;
      void main() {
        // emitters every 60 cm: round spots that spread as the shift goes on
        float dz = abs(fract(vXZ.y / 0.6) - 0.5) * 0.6;
        float dx = (vU - 0.5) * 2.2;
        float r = length(vec2(dx, dz * 1.2));
        float a = (1.0 - smoothstep(0.12 + vWet * 0.62, 0.22 + vWet * 0.8, r)) * smoothstep(0.03, 0.2, vWet);
        gl_FragColor = vec4(0.02, 0.015, 0.0, a * 0.55);
      }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
}

const motorAngle = [0];

export function flushPuffs(low: boolean): PuffSpec[] {
  const f = FILTER;
  const n = low ? 10 : 18;
  // (fixed emitters take world offsets as (z, y, x), see Puffs)
  return Array.from({ length: n }, () => ({ e: EMIT.flush, o: [f.z + 4, g + 0.2, f.x], v: [(wr() - 0.5) * 3, 0.9 + wr() * 0.9, (wr() - 0.5) * 3], life: 1.8, s0: 0.3, s1: 1.8, wind: 0.3, alpha: 0.09, tone: 2 }));
}

export function Water() {
  const fan = useMemo(fanGeo, []);
  const fanMat = useMemo(() => rotPatch(new THREE.MeshStandardMaterial({ color: "#3a3f43", roughness: 0.5 }), "y", motorAngle, "orch-well"), []);
  const subs = useMemo(subMains, []);
  const subMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.6 }), []);
  const wet = useMemo(wetGeometry, []);
  const wetMat = useMemo(wetMaterial, []);
  const lamps = useMemo<Lamp[]>(() => {
    // in the tour, a valve or the pump the platform switches shows what the recording says (story/now)
    const out: Lamp[] = valves.map((v, i) => ({ at: [v.x, g + 0.75, v.z + 0.3], color: "#48ff7a", on: () => storyOn(`orchard.v${i < 4 ? "N" : "S"}${v.zone}`) ?? orch.zone === v.zone, size: 0.05 }));
    out.push({ at: [W.x + 2.05, g + 1.3, W.z + 0.52], color: "#48ff7a", on: () => storyOn("orchard.pump") ?? orch.pumpOn, size: 0.04 });
    out.push({ at: [SKID.x + 2, g + 1.45, SKID.z + 1.77], color: "#48b6ff", on: () => orch.dosing, size: 0.04 });
    out.push({ at: [FILTER.x - 2, g + 0.85, FILTER.z + 0.9], color: "#ffc53a", on: () => orch.flushing, size: 0.05 });
    out.push({ at: FAN_LAMP(), color: "#ffb02e", on: () => true, size: 0.045 }); // the frost fan, armed and waiting
    return out;
  }, []);
  useFrame(() => {
    motorAngle[0] = orch.spin[0];
  });
  return (
    <group name="or-water">
      <Near rect={head} r={60}>
        <mesh geometry={fan} material={fanMat} frustumCulled={false} />
      </Near>
      <Near rect={lotAll} r={70}>
        <Bars list={subs.list} colors={subs.colors} material={subMat} />
        <mesh geometry={wet} material={wetMat} frustumCulled={false} renderOrder={1} />
        <Lamps list={lamps} />
      </Near>
    </group>
  );
}

