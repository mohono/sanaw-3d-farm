import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { gate, hoop, posts, slabM, stripGeometry, vcyl } from "../kit/build";
import { Aquaculture } from "./Aquaculture";
import { pondTime } from "./pondClock";
import { WIND_DIR, windGLSL } from "../land/wind";
import { pondAt } from "./pondSim";
import type { Tier } from "../perf";
import { booster, dock, hydrants, pivot, pond, pondCentre, pumpPad, reservoir, well } from "./layout";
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

// One well feeds two branches. The fish pond has its own inlet while the booster
// feeds the pivot and field hydrants directly, with chemigation on its discharge.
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
  const inset = pond.x0 - B.x0;
  for (const x of [B.x0 + 14, B.x1 - 5]) {
    p.add("yellow", tube(V(x, crest + 0.1, B.z1 + 0.3), V(x, y + B.water - 0.05, B.z1 - inset - 1.5), 0.015, 4));
    for (let k = 1; k < 4; k++) {
      const q = V(x, crest + 0.1, B.z1 + 0.3).lerp(V(x, y + B.water - 0.05, B.z1 - inset - 1.5), k / 3.4);
      p.add("orange", vcyl(q.x, q.z, q.y - 0.06, q.y + 0.06, 0.07, 8));
    }
  }
  return { earth, liner };
}

/** The water surface, inset to where the lined slope meets it. */
function waterPlane(y: number) {
  return new THREE.PlaneGeometry(pond.x1 - pond.x0, pond.z1 - pond.z0).rotateX(-Math.PI / 2)
    .translate(pondCentre.x, y + R.water, pondCentre.z);
}

/** End fence sections at the gate and each pipe, independently of the post spacing. */
function crestFence(y: number) {
  const p = new Parts<SiteFinish>();
  const c = y + R.crest;
  const west = R.x0 - 1.25, east = R.x1 + 1.25, north = R.z0 - 1.25, south = R.z1 + 1.25;
  const sections: Pt[][] = [
    [[west, dock.z - 1.8], [west, north], [east, north], [east, south], [west, south], [west, well.z + 0.4]],
    [[west, well.z - 0.4], [west, dock.z + 1.8]],
  ];
  const strips: THREE.BufferGeometry[] = [];
  for (const run of sections.flatMap((line) => posts(line, 3))) {
    const lifted = run.map((q) => q.setY(c));
    lifted.forEach((q) => p.add("galv", vcyl(q.x, q.z, c - 0.3, c + 1.8, 0.04, 8)));
    for (let i = 0; i < lifted.length - 1; i++) p.add("galv", tube(lifted[i].clone().setY(c + 1.75), lifted[i + 1].clone().setY(c + 1.75), 0.022, 6));
    strips.push(stripGeometry({ pts: lifted, h: 1.7 }));
  }
  gate(p, V(west, c, dock.z - 1.8), 3.4, -Math.PI / 2 - 0.36, 1.6);
  const sign = signBoard(p, R.x0 - 6.8, dock.z + 4, Math.PI, { fa: "پرورش ماهی", en: "AQUACULTURE", faLines: ["استخر ماهی · ۱٫۵ هکتار", "آب عمیق · شنا ممنوع"], enLines: ["Fish pond · 1.5 ha", "Deep water · No swimming"] });
  return { fence: { parts: p.build(), strips }, sign };
}

/** The reservoir's surfaces: grassed berms, the crest track, the black liner, the water. */
function useBasinMaterials() {
  return useMemo(() => {
    const grass = tex("leafy_grass", "diff").clone();
    grass.repeat.set(0.25, 0.25);
    grass.needsUpdate = true;
    const normals = rippleNormals();
    normals.repeat.set((R.x1 - R.x0) / 5.5, (R.z1 - R.z0) / 5);
    const waterTime = { value: 0 };
    const water = new THREE.MeshPhysicalMaterial({
      color: "#336165", transparent: true, opacity: 0.6, roughness: 0.12,
      normalMap: normals, normalScale: new THREE.Vector2(0.44, 0.44), envMapIntensity: 1.26,
      clearcoat: 0.84, clearcoatRoughness: 0.12,
    });
    // Broad gusts change the tint and break up the sky reflection. The finer
    // ripples move downwind, independently of the paddlewheel wakes.
    water.onBeforeCompile = shader => {
      shader.uniforms.uPondTime = waterTime;
      shader.vertexShader = "varying vec2 vPond;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>", "#include <begin_vertex>\nvPond = position.xz;");
      shader.fragmentShader = "varying vec2 vPond;\nuniform float uPondTime;\n" + windGLSL + "\n" + shader.fragmentShader
        .replace("#include <color_fragment>", `
          #include <color_fragment>
          float breeze = gustAt(vPond, uPondTime * .36);
          float tint = .5 + .32*breeze + .18*sin(dot(vPond,vec2(.093,-.064)));
          diffuseColor.rgb *= mix(vec3(.78, .93, 1.18), vec3(1., 1.17, .85), tint);
        `)
        .replace("#include <clearcoat_normal_fragment_maps>", `
          #include <clearcoat_normal_fragment_maps>
          clearcoatNormal = normalize(mix(clearcoatNormal, normal, .52 + .32*breeze));
        `);
    };
    return {
      grass: new THREE.MeshStandardMaterial({ map: grass, color: "#b9c79a", roughness: 0.95, side: THREE.DoubleSide }),
      track: new THREE.MeshStandardMaterial({ color: "#8f8270", roughness: 0.95, side: THREE.DoubleSide }),
      liner: new THREE.MeshStandardMaterial({ color: "#16181a", roughness: 0.38, metalness: 0.05, side: THREE.DoubleSide }),
      water, waterTime,
      fall: new THREE.MeshBasicMaterial({ color: "#e8eff0", transparent: true, opacity: 0.55, depthWrite: false }),
    };
  }, []);
}

function build() {
  const p = new Parts<SiteFinish>();
  const y = g0();
  const { earth, liner } = basin(R, y, p);

  // ── the booster station: skid, two end-suction pumps, headers, pressure vessel, panel ──
  const { x: bx, z: bz } = booster;
  p.add("concrete", slabM(bx - 5, bx + 5.4, y - 0.3, y + 0.15, bz - 3.4, bz + 3.5));
  const by = y + 0.15;
  const sz = bz + 2.5, dz = bz + 1.2, py = by + 0.75;
  p.add("galv", tube(V(bx - 4.2, py, sz), V(well.x + 8.6, py, sz), 0.15, 14)); // suction header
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

export function WaterHub({ tier }: { tier: Tier }) {
  const { parts, earth, liner } = useMemo(build, []);
  const sm = siteMaterials();
  const y = g0();
  const mats = useBasinMaterials();
  const water = useMemo(() => waterPlane(y), [y]);
  const { fence, sign } = useMemo(() => crestFence(y), [y]);
  const fallRef = useRef<THREE.Mesh>(null);
  const top = y + R.crest + 0.18 - 0.55;
  useEffect(() => refreshShadows(), []);

  useFrame(() => {
    const time = pondTime();
    mats.waterTime.value = time;
    mats.water.normalMap!.offset.set(-time * 0.026 * WIND_DIR[0], time * 0.026 * WIND_DIR[1]);
    // the well's outfall: a column of water dropping into the reservoir, foaming where it lands. The
    // platform story may hold the well pump off; switched on, the water reaches the outfall after a
    // couple of seconds and the column falls from the pipe's mouth.
    const on = storyOn("pond.inlet")??storyOn("water.pump");
    const since = storyOnFor("pond.inlet")??storyOnFor("water.pump");
    const fill = on === undefined ? Number(pondAt(time).inlet) : !on || since === undefined ? 0 : THREE.MathUtils.smoothstep(since, 1.6, 3.2);
    const f = fallRef.current;
    if (f) {
      f.visible = fill > 0.001;
      f.scale.x = f.scale.z = 1 + Math.sin(time * 20) * 0.06;
      f.scale.y = Math.max(fill, 0.001);
      f.position.y = top - ((top - y - R.water) * fill) / 2;
    }
    churnMaterial.uniforms.uTime.value = time;
    churnMaterial.uniforms.uAmt.value = THREE.MathUtils.smoothstep(fill, 0.6, 1);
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
      {/* An opaque layer below the swimming fish keeps the terrain out of the water. */}
      <mesh geometry={water} position-y={-1.05}>
        <meshBasicMaterial color="#173a40" />
      </mesh>
      <Aquaculture base={y} tier={tier} />
      <mesh name="reservoir-water" geometry={water} material={mats.water} receiveShadow />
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
    </group>
  );
}
