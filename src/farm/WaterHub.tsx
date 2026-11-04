import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { gate, hoop, posts, slabM, stripGeometry, vcyl } from "../kit/build";
import { emitDust } from "./Dust";
import { booster, hydrants, pivot, pumpPad, reservoir, reservoir2, well } from "./layout";
import { box3, Parts, tube, uvMeters, V } from "../kit/geo";
import { fenceMaterials } from "../kit/fence";
import { siteMaterials, type SiteFinish } from "../kit/site";
import { signBoard } from "../kit/signs";
import { groundAt } from "../land/terrain";
import { tex } from "../land/textures";
import { rippleNormals } from "../land/Water";
import { refreshShadows } from "../perf";
import { storyOn, storyOnFor } from "../story/now";
import type { Pt } from "./layout";

// The estate's field water, on the main road between the two fields, the way irrigated farms in Kermanshah run it: the well fills an embanked
// storage reservoir (استخر ذخیره) lined with black HDPE; a booster station draws from it on a
// floating intake and feeds the pivot at steady pressure through the buried main, and Field
// A's hydrants through a buried lateral. Chemigation injects on the booster's discharge.
// Fenced, with a life ring and escape ropes, as any farm pond must be. A second reservoir, the
// same, stands on the pivot's other side, filled from the main.

const R = reservoir;
const g0 = () => groundAt((pumpPad.x0 + pumpPad.x1) / 2, (pumpPad.z0 + pumpPad.z1) / 2) + 0.15;

type Basin = typeof reservoir;

/** A rectangle ring `o` metres outside a basin's crest's inner edge (negative: inside), at height y. */
const ringOf = (B: Basin, o: number, y: number) => [V(B.x0 - o, y, B.z0 - o), V(B.x1 + o, y, B.z0 - o), V(B.x1 + o, y, B.z1 + o), V(B.x0 - o, y, B.z1 + o)];

/** The band of surface between two rings, all four sides. */
function band(a: THREE.Vector3[], b: THREE.Vector3[]) {
  const pos: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a0 = a[i], a1 = a[(i + 1) % 4], b0 = b[i], b1 = b[(i + 1) % 4];
    pos.push(...a0.toArray(), ...b1.toArray(), ...b0.toArray(), ...a0.toArray(), ...a1.toArray(), ...b1.toArray());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return uvMeters(g);
}

/** A basin's berms (grass), crest track and liner, its floor, a life ring and escape ropes; its earth and liner come back as their own meshes. */
function basin(B: Basin, y: number, p: Parts<SiteFinish>) {
  const crest = y + B.crest, toeOff = 1.6 + B.crest * 1.5;
  const ring = (o: number, h: number) => ringOf(B, o, h);
  const earth = { slope: band(ring(1.6, crest), ring(toeOff, y - 0.25)), crest: band(ring(0.45, crest + 0.02), ring(1.6, crest)) };
  const liner = [band(ring(-B.slope, y + B.floor), ring(0, crest)), band(ring(0, crest + 0.03), ring(0.45, crest + 0.03))];
  p.add("dark", slabM(B.x0 + B.slope, B.x1 - B.slope, y + B.floor - 0.05, y + B.floor, B.z0 + B.slope, B.z1 - B.slope));
  // a life-ring post on the south crest, escape ropes with floats down the inner slope
  p.add("galv", vcyl(B.x0 + 8, B.z1 + 1.0, crest, crest + 1.6, 0.04, 8));
  p.add("red", new THREE.TorusGeometry(0.33, 0.07, 8, 18).translate(B.x0 + 8, crest + 1.2, B.z1 + 1.05));
  const inset = basinInset(B);
  for (const x of [B.x0 + 14, B.x1 - 5]) {
    p.add("yellow", tube(V(x, crest + 0.1, B.z1 + 0.3), V(x, y + B.water - 0.05, B.z1 - inset - 1.5), 0.015, 4));
    for (let k = 1; k < 4; k++) {
      const q = V(x, crest + 0.1, B.z1 + 0.3).lerp(V(x, y + B.water - 0.05, B.z1 - inset - 1.5), k / 3.4);
      p.add("orange", vcyl(q.x, q.z, q.y - 0.06, q.y + 0.06, 0.07, 8));
    }
  }
  return { earth, liner };
}

/** How far in from the crest's edge the water meets the lined slope. */
const basinInset = (B: Basin) => (B.slope * (B.crest - B.water)) / (B.crest - B.floor);

/** The water surface, inset to where the lined slope meets it. */
function waterPlane(B: Basin, y: number) {
  const inset = basinInset(B);
  return new THREE.PlaneGeometry(B.x1 - B.x0 - inset * 2, B.z1 - B.z0 - inset * 2).rotateX(-Math.PI / 2).translate((B.x0 + B.x1) / 2, y + B.water, (B.z0 + B.z1) / 2);
}

/** The crest fence round a basin, with `gaps` (a pipe crossing, the gate), the gate itself, and the warning sign by it. */
function crestFence(B: Basin, y: number, gaps: [Pt, number][], gateAt: Pt, name: { fa: string; en: string }) {
  const p = new Parts<SiteFinish>();
  const o = 1.25, c = y + B.crest;
  const line: Pt[] = [[B.x0 - o, B.z0 - o], [B.x1 + o, B.z0 - o], [B.x1 + o, B.z1 + o], [B.x0 - o, B.z1 + o], [B.x0 - o, B.z0 - o]];
  const strips: THREE.BufferGeometry[] = [];
  for (const run of posts(line, 3, gaps)) {
    const lifted = run.map((q) => q.setY(c));
    lifted.forEach((q) => p.add("galv", vcyl(q.x, q.z, c - 0.3, c + 1.8, 0.04, 8)));
    for (let i = 0; i < lifted.length - 1; i++) p.add("galv", tube(lifted[i].clone().setY(c + 1.75), lifted[i + 1].clone().setY(c + 1.75), 0.022, 6));
    strips.push(stripGeometry({ pts: lifted, h: 1.7 }));
  }
  gate(p, V(gateAt[0], c, gateAt[1]), 3.4, -0.5, 1.6);
  const sign = signBoard(p, gateAt[0] + 5.3, B.z0 - 6.3, -Math.PI / 2, { ...name, faLines: ["شنا و ورود ممنوع · آب عمیق", "عمق ۳ متر"], enLines: ["No swimming · deep water", "3 m deep · keep out"] });
  return { fence: { parts: p.build(), strips }, sign };
}

/** The reservoirs' surfaces: grassed berms, the crest track, the black liner, the water. */
function useBasinMaterials() {
  return useMemo(() => {
    const grass = tex("leafy_grass", "diff").clone();
    grass.repeat.set(0.25, 0.25);
    grass.needsUpdate = true;
    const normals = rippleNormals();
    normals.repeat.set(4, 4);
    return {
      grass: new THREE.MeshStandardMaterial({ map: grass, color: "#b9c79a", roughness: 0.95, side: THREE.DoubleSide }),
      track: new THREE.MeshStandardMaterial({ color: "#8f8270", roughness: 0.95, side: THREE.DoubleSide }),
      liner: new THREE.MeshStandardMaterial({ color: "#16181a", roughness: 0.38, metalness: 0.05, side: THREE.DoubleSide }),
      water: new THREE.MeshPhysicalMaterial({ color: "#2c4447", roughness: 0.06, metalness: 0, clearcoat: 1, normalMap: normals, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.1 }),
      fall: new THREE.MeshBasicMaterial({ color: "#e8eff0", transparent: true, opacity: 0.55, depthWrite: false }),
    };
  }, []);
}

function build() {
  const p = new Parts<SiteFinish>();
  const y = g0();
  const crest = y + R.crest, toeOff = 1.6 + R.crest * 1.5;
  const { earth, liner } = basin(R, y, p);

  // ── the booster station: skid, two end-suction pumps, headers, pressure vessel, panel ──
  const { x: bx, z: bz } = booster;
  p.add("concrete", slabM(bx - 5, bx + 5.4, y - 0.3, y + 0.15, bz - 3.4, bz + 3.5));
  const by = y + 0.15;
  const sz = bz + 2.5, dz = bz + 1.2, py = by + 0.75;
  p.add("galv", tube(V(bx - 4.2, py, sz), V(bx + 5.0, py, sz), 0.15, 14)); // suction header
  for (const px of [bx - 2, bx + 2]) {
    p.add("galvDark", slabM(px - 0.4, px + 0.4, by, by + 0.2, bz - 1.4, bz + 1.6));
    p.add("blue", new THREE.CylinderGeometry(0.36, 0.36, 0.32, 18).rotateX(Math.PI / 2).translate(px, py, dz)); // volute
    p.add("galv", tube(V(px, py, sz), V(px, py, dz + 0.16), 0.12, 12)); // suction to the eye
    p.add("yellow", box3(px - 0.18, px + 0.18, py - 0.18, py + 0.18, dz - 0.62, dz - 0.16)); // coupling guard
    p.add("blue", tube(V(px, py, dz - 0.62), V(px, py, dz - 1.55), 0.3, 18)); // motor
    for (let k = 0; k < 6; k++) p.add("blue", hoop(0, 0, 0, 0.32, 0.03, 18).rotateX(Math.PI / 2).translate(px, py, dz - 0.75 - k * 0.14));
    p.add("galv", tube(V(px, py + 0.3, dz), V(px, by + 1.65, dz), 0.1, 12)); // discharge riser
    p.add("dark", vcyl(px, dz, by + 1.05, by + 1.3, 0.16, 12)); // its check valve
    p.add("red", new THREE.TorusGeometry(0.12, 0.018, 6, 14).rotateX(Math.PI / 2).translate(px + 0.25, by + 1.42, dz));
  }
  p.add("galv", tube(V(bx - 4.2, by + 1.7, dz), V(bx + 5.0, by + 1.7, dz), 0.15, 14)); // discharge header
  // to the pivot: down into a thrust block at the east end; to the hydrants: down at the west end
  p.add("galv", tube(V(bx + 5.0, by + 1.7, dz), V(bx + 5.0, by + 0.05, dz), 0.15, 14));
  p.add("concrete", slabM(bx + 4.5, bx + 5.6, y - 0.3, by + 0.4, dz - 0.55, dz + 0.55));
  p.add("galv", tube(V(bx - 4.2, by + 1.7, dz), V(bx - 4.2, by + 0.05, dz), 0.1, 12));
  p.add("concrete", slabM(bx - 4.7, bx - 3.7, y - 0.3, by + 0.4, dz - 0.45, dz + 0.45));
  p.add("blue", vcyl(bx - 3.2, bz - 2.3, by + 0.3, by + 1.9, 0.45, 18)); // pressure vessel
  p.add("blue", vcyl(bx - 3.2, bz - 2.3, by + 1.9, by + 2.05, 0.45, 18, 0.2));
  for (const [dx, dzz] of [[-0.3, -0.3], [0.3, -0.3], [0, 0.35]]) p.add("galvDark", tube(V(bx - 3.2 + dx, by, bz - 2.3 + dzz), V(bx - 3.2 + dx, by + 0.35, bz - 2.3 + dzz), 0.03, 6));
  p.add("galv", tube(V(bx - 3.2, by + 1.2, bz - 1.9), V(bx - 3.2, by + 1.7, dz - 0.1), 0.04, 8));
  p.add("white", box3(bx + 1.8, bx + 2.0, by + 1.95, by + 2.15, dz - 0.05, dz + 0.05)); // pressure transmitter
  // the booster's VFD panel on its frame, under a sun hood
  const vx = bx + 3.6, vz = bz - 3.0;
  for (const dx of [-0.9, 0.9]) p.add("galv", tube(V(vx + dx, by, vz), V(vx + dx, by + 2.8, vz), 0.05, 8));
  p.add("white", box3(vx - 0.8, vx + 0.8, by + 0.55, by + 2.4, vz + 0.06, vz + 0.5));
  p.add("dark", box3(vx - 0.02, vx + 0.02, by + 0.6, by + 2.35, vz + 0.505, vz + 0.515));
  p.add("dark", box3(vx - 0.55, vx - 0.2, by + 1.7, by + 2.0, vz + 0.505, vz + 0.52));
  p.add("galv", new THREE.BoxGeometry(2.2, 0.05, 1.2).rotateX(0.25).translate(vx, by + 2.75, vz + 0.3));
  // chemigation: the poly tank in its bund, the injection pump, the hose to the discharge header
  const tx = bx - 8.2, tz = bz - 1.5;
  p.add("concrete", slabM(tx - 1.3, tx + 1.3, y - 0.2, by + 0.05, tz - 1.3, tz + 1.3));
  for (const [x0, x1, z0, z1] of [[tx - 1.3, tx + 1.3, tz - 1.3, tz - 1.2], [tx - 1.3, tx + 1.3, tz + 1.2, tz + 1.3], [tx - 1.3, tx - 1.2, tz - 1.3, tz + 1.3], [tx + 1.2, tx + 1.3, tz - 1.3, tz + 1.3]])
    p.add("concrete", slabM(x0, x1, by, by + 0.4, z0, z1));
  p.add("white", vcyl(tx, tz, by + 0.05, by + 1.8, 0.75, 22));
  p.add("white", vcyl(tx, tz, by + 1.8, by + 1.95, 0.75, 22, 0.22));
  p.add("blue", box3(tx + 1.5, tx + 2.1, by, by + 0.45, tz - 0.3, tz + 0.3));
  p.add("dark", tube(V(tx + 2.1, by + 0.3, tz), V(bx - 3.6, by + 1.7, dz), 0.02, 6));

  // ── the floating intake and its hose over the north crest down to the suction header ──
  const fx = R.x0 + 3.2, fz = R.z0 + 3.2;
  const hose: [number, number, number][] = [[fx, y + R.water + 0.1, fz], [fx, crest + 0.15, R.z0 - 0.2], [fx, crest + 0.1, R.z0 - 1.5], [fx - 2, y + 0.6, R.z0 - toeOff + 1], [bx + 5.0, py, sz]];
  for (let i = 0; i < hose.length - 1; i++) p.add("dark", tube(V(...hose[i]), V(...hose[i + 1]), 0.11, 10));

  // ── the buried main to the pivot point, and the lateral to Field A's hydrants: marker posts ──
  const marker = (x: number, z: number) => {
    const gy = groundAt(x, z);
    p.add("yellow", vcyl(x, z, gy, gy + 1.25, 0.05, 8));
    p.add("red", box3(x - 0.15, x + 0.15, gy + 1.0, gy + 1.22, z - 0.02, z + 0.02));
  };
  const along = (line: Pt[], every: number, from = every / 2) => {
    let carry = from;
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i], [bx2, bz2] = line[i + 1], len = Math.hypot(bx2 - ax, bz2 - az);
      for (let d = carry; d < len; d += every) marker(ax + ((bx2 - ax) * d) / len, az + ((bz2 - az) * d) / len);
      carry = (carry - len) % every;
      if (carry < 0) carry += every;
    }
  };
  // the main leaves the header's east end, clears the pad on its north side and runs straight west to
  // the pivot point; the lateral leaves the west end, runs north to the pivot road, east under the
  // main road, and up Field A's west edge to the hydrants
  const trenchZ = hydrants.z[hydrants.z.length - 1] + 14;
  along([[bx + 5, dz], [bx + 5, pumpPad.z0 - 3], [pivot.x + 6, pivot.z]], 25, 10);
  along([[bx - 5, dz], [bx - 5, trenchZ], [hydrants.x, trenchZ], [hydrants.x, hydrants.z[0]]], 40, 12);
  // and on past the pivot point to the second reservoir's inlet, on its east side
  along([[pivot.x - 6, pivot.z], [reservoir2.x1 + 1.6 + reservoir2.crest * 1.5 + 1, (reservoir2.z0 + reservoir2.z1) / 2]], 25, 12);
  // the hydrants: a valve box at the ground, the riser, the coupling head with its red handle
  for (const z of hydrants.z) {
    const x = hydrants.x, gy = groundAt(x, z);
    p.add("green", box3(x - 0.22, x + 0.22, gy - 0.05, gy + 0.22, z - 0.22, z + 0.22));
    p.add("galv", vcyl(x, z, gy + 0.22, gy + 0.85, 0.05, 10));
    p.add("galvDark", vcyl(x, z, gy + 0.85, gy + 1.0, 0.09, 12));
    p.add("red", box3(x - 0.02, x + 0.02, gy + 1.0, gy + 1.12, z - 0.16, z + 0.16));
  }
  return { parts: p.build(), earth, liner };
}

/** Where the well's water lands: churned white water with rings spreading out, as strong as `uAmt`. */
const churnMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uTime: { value: 0 }, uAmt: { value: 1 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform float uTime, uAmt;
    varying vec2 vUv;
    float hash(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p), a = atan(p.y, p.x);
      if (r > 1.0) discard;
      float wob = 0.07 * sin(a * 5.0 + uTime * 3.1) + 0.05 * sin(a * 9.0 - uTime * 4.3);
      // the boil where it lands, and rings running out across the surface
      float core = 1.0 - smoothstep(0.12, 0.55 + wob, r);
      float crest = pow(0.5 + 0.5 * sin(r * 22.0 - uTime * 7.0 + wob * 10.0), 6.0) * (1.0 - smoothstep(0.35, 1.0, r));
      float fleck = step(0.55, hash(floor(p * 26.0 + vec2(uTime * 3.0, -uTime * 2.0))));
      // broken water doesn't mirror the sky: darker and greener, with white foam on top
      float foam = clamp(core * (0.25 + 0.75 * fleck) + crest, 0.0, 1.0);
      vec3 col = mix(vec3(0.27, 0.33, 0.32), vec3(0.97), foam);
      float alpha = clamp(core * 0.95 + crest * 0.7 + (1.0 - r) * 0.25, 0.0, 1.0) * (1.0 - smoothstep(0.82, 1.0, r)) * uAmt;
      gl_FragColor = vec4(col, alpha);
    }`,
});

export function WaterHub() {
  const { parts, earth, liner } = useMemo(build, []);
  const sm = siteMaterials();
  const y = g0();
  const mats = useBasinMaterials();
  const water = useMemo(() => waterPlane(R, y), [y]);
  // the crest fence (gap where the well's pipe crosses, a gate on the north side), and the sign at the gate
  const { fence, sign } = useMemo(
    () => crestFence(R, y, [[[R.x0 - 1.25, well.z], 1.6], [[R.x0 + 6, R.z0 - 1.25], 3.6]], [R.x0 + 4.2, R.z0 - 1.25], { fa: "استخر ذخیره آب", en: "WATER STORAGE RESERVOIR" }),
    [y],
  );
  const fallRef = useRef<THREE.Mesh>(null);
  const top = y + R.crest + 0.18 - 0.55;
  useEffect(() => refreshShadows(), []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const n = mats.water.normalMap!;
    n.offset.x += dt * 0.004;
    n.offset.y += dt * 0.0025;
    // the well's outfall: a column of water dropping into the reservoir, foaming where it lands. The
    // platform story may hold the well pump off; switched on, the water reaches the outfall after a
    // couple of seconds and the column falls from the pipe's mouth.
    const on = storyOn("water.pump");
    const since = storyOnFor("water.pump");
    const fill = on === undefined ? 1 : since === undefined ? 0 : THREE.MathUtils.smoothstep(since, 1.6, 3.2);
    const f = fallRef.current;
    if (f) {
      f.visible = fill > 0.001;
      f.scale.x = f.scale.z = 1 + Math.sin(performance.now() * 0.02) * 0.06;
      f.scale.y = Math.max(fill, 0.001);
      f.position.y = top - ((top - y - R.water) * fill) / 2;
    }
    churnMaterial.uniforms.uTime.value += dt;
    churnMaterial.uniforms.uAmt.value = THREE.MathUtils.smoothstep(fill, 0.6, 1);
    if (fill > 0.98 && Math.random() < dt * 9) emitDust(R.x0 + 1.25 + (Math.random() - 0.5) * 0.8, y + R.water + 0.15, well.z + (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.4, 0.25, (Math.random() - 0.5) * 0.4, 1.6, 0.4, 1.4, 2);
  });

  return (
    <group name="water-hub">
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} castShadow receiveShadow />
      ))}
      {[...fence.parts].map(([k, g]) => (
        <mesh key={"f" + k} geometry={g} material={sm[k]} castShadow receiveShadow />
      ))}
      {fence.strips.map((g, i) => (
        <mesh key={"s" + i} geometry={g} material={fenceMaterials().chain} />
      ))}
      <mesh geometry={earth.slope} material={mats.grass} receiveShadow />
      <mesh geometry={earth.crest} material={mats.track} receiveShadow />
      {liner.map((g, i) => (
        <mesh key={"l" + i} geometry={g} material={mats.liner} receiveShadow />
      ))}
      <mesh geometry={water} material={mats.water} receiveShadow />
      <mesh ref={fallRef} position={[R.x0 + 1.25, (top + y + R.water) / 2, well.z]} material={mats.fall}>
        <cylinderGeometry args={[0.12, 0.2, top - y - R.water, 10, 1, true]} />
      </mesh>
      {/* the water landing from the outfall */}
      <mesh position={[R.x0 + 2.1, y + R.water + 0.02, well.z]} rotation-x={-Math.PI / 2} material={churnMaterial} renderOrder={2}>
        <circleGeometry args={[2.6, 48]} />
      </mesh>
      <mesh geometry={sign.geo}>
        <meshStandardMaterial map={sign.tex} roughness={0.6} />
      </mesh>
      {/* the booster panel's lamps: pump 1 running, pump 2 on standby, no fault */}
      {[["#3dff7a", 1], ["#ffb020", 1], ["#ff3030", 0]].map(([c, on], i) => (
        <mesh key={i} position={[booster.x + 3.75 + i * 0.16, y + 0.15 + 2.2, booster.z - 3.0 + 0.52]}>
          <sphereGeometry args={[0.035, 10, 8]} />
          <meshStandardMaterial color={c as string} emissive={c as string} emissiveIntensity={on ? 2.2 : 0.05} />
        </mesh>
      ))}
      {/* the intake's float */}
      <mesh position={[R.x0 + 3.2, y + R.water + 0.1, R.z0 + 3.2]} material={sm.yellow}>
        <cylinderGeometry args={[0.45, 0.45, 0.4, 16]} />
      </mesh>
    </group>
  );
}

/**
 * The second storage reservoir, on Field B's west strip: the first one's twin across the pivot, filled
 * through the main, which runs on past the pivot point and comes up over its east berm.
 */
export function SecondReservoir() {
  const B = reservoir2;
  const y = groundAt((B.x0 + B.x1) / 2, (B.z0 + B.z1) / 2) + 0.15;
  const sm = siteMaterials();
  const mats = useBasinMaterials();
  const built = useMemo(() => {
    const p = new Parts<SiteFinish>();
    const { earth, liner } = basin(B, y, p);
    // the inlet: the main comes up out of the ground at the east toe, over the crest, and down to the water
    const crest = y + B.crest, toe = 1.6 + B.crest * 1.5, iz = (B.z0 + B.z1) / 2;
    const inlet: [number, number, number][] = [[B.x1 + toe + 1, y - 0.2, iz], [B.x1 + toe + 1, y + 0.4, iz], [B.x1 + 0.8, crest + 0.25, iz], [B.x1 - 0.6, crest + 0.2, iz], [B.x1 - 1.2, y + B.water + 0.25, iz]];
    for (let i = 0; i < inlet.length - 1; i++) p.add("dark", tube(V(...inlet[i]), V(...inlet[i + 1]), 0.1, 10));
    p.add("concrete", slabM(B.x1 + toe + 0.4, B.x1 + toe + 1.6, y - 0.3, y + 0.25, iz - 0.6, iz + 0.6));
    return { parts: p.build(), earth, liner };
  }, [B, y]);
  const water = useMemo(() => waterPlane(B, y), [B, y]);
  const { fence, sign } = useMemo(
    () => crestFence(B, y, [[[B.x1 + 1.25, (B.z0 + B.z1) / 2], 1.6], [[B.x0 + 6, B.z0 - 1.25], 3.6]], [B.x0 + 4.2, B.z0 - 1.25], { fa: "استخر ذخیره آب ۲", en: "WATER STORAGE RESERVOIR 2" }),
    [B, y],
  );
  useEffect(() => refreshShadows(), []);
  useFrame((_, delta) => {
    const n = mats.water.normalMap!;
    n.offset.x += Math.min(delta, 0.1) * 0.004;
    n.offset.y += Math.min(delta, 0.1) * 0.0025;
  });
  return (
    <group name="reservoir-2">
      {[...built.parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} castShadow receiveShadow />
      ))}
      {[...fence.parts].map(([k, g]) => (
        <mesh key={"f" + k} geometry={g} material={sm[k]} castShadow receiveShadow />
      ))}
      {fence.strips.map((g, i) => (
        <mesh key={"s" + i} geometry={g} material={fenceMaterials().chain} />
      ))}
      <mesh geometry={built.earth.slope} material={mats.grass} receiveShadow />
      <mesh geometry={built.earth.crest} material={mats.track} receiveShadow />
      {built.liner.map((g, i) => (
        <mesh key={"l" + i} geometry={g} material={mats.liner} receiveShadow />
      ))}
      <mesh geometry={water} material={mats.water} receiveShadow />
      <mesh geometry={sign.geo}>
        <meshStandardMaterial map={sign.tex} roughness={0.6} />
      </mesh>
    </group>
  );
}
