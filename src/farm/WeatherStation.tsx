import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { hoop, slabM, vcyl } from "./build";
import { farmClock } from "./clock";
import { weatherPlot } from "./layout";
import { box3, Parts, tube, V } from "../kit/geo";
import { chainLinkTexture, siteMaterials, type SiteFinish } from "../kit/site";
import { groundAt } from "../land/terrain";
import { gustAt, wind, WIND_DIR } from "../land/wind";
import { refreshShadows } from "../perf";

// The farm's agricultural weather station, one for the whole site, on mown grass between the
// greenhouse and the wheat, inside its own chain-link enclosure. A 10 m guyed mast carries the
// cup anemometer and wind vane on a cross-arm (lightning rod above); at 2 m, the air temperature
// and humidity sensor in its multi-plate radiation shield, the pyranometer on its levelling
// arm, a leaf-wetness sensor; the logger box with its cellular antenna and the solar panel
// facing the sun. Around it: a tipping-bucket rain gauge and a manual one, a Class-A
// evaporation pan on its slatted stand, and the marked soil-temperature plot. The cups spin
// and the vane swings with the same gusts that roll through the crops.

const { x: CX, z: CZ, size } = weatherPlot;
const half = size / 2;
const MAST = { x: CX - 1.5, z: CZ - 2 };

function build(g: number) {
  const p = new Parts<SiteFinish>();
  const { x: mx, z: mz } = MAST;
  // the mast: hinged base plate on its footing, the tube, three guys to anchors
  p.add("concrete", slabM(mx - 0.5, mx + 0.5, g - 0.3, g + 0.1, mz - 0.5, mz + 0.5));
  p.add("galvDark", slabM(mx - 0.25, mx + 0.25, g + 0.1, g + 0.16, mz - 0.25, mz + 0.25));
  p.add("galv", vcyl(mx, mz, g + 0.16, g + 10, 0.05, 12, 0.04));
  p.add("galv", vcyl(mx, mz, g + 10, g + 11.0, 0.008, 6)); // lightning rod
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.3, ax = mx + Math.cos(a) * 3.4, az = mz + Math.sin(a) * 3.4;
    p.add("dark", tube(V(mx, g + 6.5, mz), V(ax, g + 0.15, az), 0.006, 3));
    p.add("galvDark", vcyl(ax, az, g - 0.1, g + 0.15, 0.06, 8));
  }
  // cross-arm at 10 m (the instruments on it turn)
  p.add("galv", tube(V(mx - 0.7, g + 9.7, mz), V(mx + 0.7, g + 9.7, mz), 0.025, 8));
  for (const dx of [-0.7, 0.7]) p.add("galv", vcyl(mx + dx, mz, g + 9.7, g + 9.95, 0.015, 8));
  // at 2 m: the radiation shield (a stack of white plates) on an arm to the south
  p.add("galv", tube(V(mx, g + 2.0, mz), V(mx, g + 2.0, mz + 0.55), 0.02, 6));
  for (let k = 0; k < 9; k++) p.add("white", new THREE.CylinderGeometry(0.075, 0.09, 0.02, 16).translate(mx, g + 1.85 + k * 0.033, mz + 0.62));
  p.add("galv", vcyl(mx, mz + 0.62, g + 1.8, g + 2.18, 0.008, 6));
  // the pyranometer on its levelling arm, a little higher, also facing south
  p.add("galv", tube(V(mx, g + 2.4, mz), V(mx + 0.45, g + 2.4, mz + 0.35), 0.018, 6));
  p.add("white", vcyl(mx + 0.47, mz + 0.37, g + 2.4, g + 2.47, 0.075, 18));
  p.add("glass", new THREE.SphereGeometry(0.035, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(mx + 0.47, g + 2.47, mz + 0.37));
  // leaf-wetness sensor, a small plate at 30°
  p.add("galv", tube(V(mx, g + 1.5, mz), V(mx - 0.4, g + 1.5, mz + 0.3), 0.012, 6));
  p.add("dark", new THREE.BoxGeometry(0.1, 0.006, 0.06).rotateX(-0.52).translate(mx - 0.42, g + 1.5, mz + 0.32));
  // the logger box, its antenna, and the solar panel above it
  p.add("white", box3(mx - 0.25, mx + 0.25, g + 1.1, g + 1.7, mz + 0.06, mz + 0.3));
  p.add("dark", vcyl(mx + 0.18, mz + 0.18, g + 1.7, g + 2.15, 0.012, 6));
  p.add("galv", tube(V(mx, g + 2.8, mz), V(mx, g + 2.8, mz + 0.25), 0.02, 6));
  const panel = new THREE.BoxGeometry(0.62, 0.03, 0.52).rotateX(0.6).translate(mx, g + 2.9, mz + 0.42);
  p.add("blue", panel);
  p.add("galv", new THREE.BoxGeometry(0.66, 0.02, 0.56).rotateX(0.6).translate(mx, g + 2.88, mz + 0.42));
  p.add("dark", tube(V(mx, g + 1.1, mz + 0.2), V(mx, g + 0.1, mz + 0.2), 0.012, 4)); // cable down
  // tipping-bucket rain gauge on its post, and the manual gauge
  const rx = CX + 2.6, rz = CZ + 1.8;
  p.add("galv", vcyl(rx, rz, g, g + 0.7, 0.04, 8));
  p.add("white", vcyl(rx, rz, g + 0.7, g + 1.05, 0.13, 20));
  p.add("dark", vcyl(rx, rz, g + 1.045, g + 1.055, 0.115, 20));
  p.add("galv", vcyl(rx + 1.0, rz + 0.8, g, g + 0.5, 0.035, 8));
  p.add("copper", vcyl(rx + 1.0, rz + 0.8, g + 0.5, g + 0.85, 0.08, 16));
  // the Class-A evaporation pan on its slatted wooden stand, water inside, the stilling well
  const ex = CX + 1.6, ez = CZ - 2.6;
  for (let k = -0.6; k <= 0.61; k += 0.2) p.add("wood", slabM(ex - 0.72, ex + 0.72, g, g + 0.15, ez + k - 0.07, ez + k + 0.07));
  p.add("galv", vcyl(ex, ez, g + 0.15, g + 0.4, 0.605, 36, 0.605, true));
  p.add("galv", vcyl(ex, ez, g + 0.15, g + 0.16, 0.605, 36));
  p.add("water", vcyl(ex, ez, g + 0.15, g + 0.35, 0.6, 36));
  p.add("galv", hoop(ex, ez, g + 0.4, 0.61, 0.02, 36));
  p.add("galv", vcyl(ex + 0.35, ez, g + 0.15, g + 0.42, 0.05, 10, 0.05, true));
  // the soil-temperature plot: bare soil, four marker stakes, the conduit to the logger
  const sx = CX - 3.4, sz = CZ + 3;
  p.add("dark", slabM(sx - 0.5, sx + 0.5, g - 0.02, g + 0.02, sz - 0.5, sz + 0.5));
  for (const [dx, dz] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) p.add("yellow", vcyl(sx + dx, sz + dz, g, g + 0.3, 0.015, 6));
  p.add("dark", tube(V(sx, g + 0.03, sz - 0.5), V(mx, g + 0.03, mz + 0.2), 0.02, 4));
  // the enclosure: galvanised posts and top rail (the mesh is its own textured strip)
  const c = [V(CX - half, g, CZ - half), V(CX + half, g, CZ - half), V(CX + half, g, CZ + half), V(CX - half, g, CZ + half)];
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4];
    const n = Math.round(a.distanceTo(b) / 2.5);
    for (let k = 0; k <= n; k++) {
      const q = a.clone().lerp(b, k / n);
      p.add("galv", vcyl(q.x, q.z, g - 0.2, g + 1.85, k === 0 || k === n ? 0.045 : 0.03, 8));
    }
    p.add("galv", tube(a.clone().setY(g + 1.8), b.clone().setY(g + 1.8), 0.02, 6));
  }
  return p.build();
}

/** The enclosure's chain-link: a strip round the square, with the gate gap on the south side (toward the camera). */
function meshGeometry(g: number) {
  const pts = [V(CX + 0.6, g, CZ + half), V(CX + half, g, CZ + half), V(CX + half, g, CZ - half), V(CX - half, g, CZ - half), V(CX - half, g, CZ + half), V(CX - 0.6, g, CZ + half)];
  const pos: number[] = [], uv: number[] = [];
  let u = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], l = a.distanceTo(b);
    const quad = [[a, 0, u], [b, 0, u + l], [b, 1.8, u + l], [a, 0, u], [b, 1.8, u + l], [a, 1.8, u]] as const;
    for (const [q, h, uu] of quad) {
      pos.push(q.x, g + 0.05 + h, q.z);
      uv.push(uu, h);
    }
    u += l;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** The cup anemometer: three arms and cups round a hub (spins about y). */
function cupsGeometry() {
  const parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10)];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    parts.push(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 4).rotateZ(Math.PI / 2).translate(0.07, 0, 0).rotateY(a));
    parts.push(new THREE.SphereGeometry(0.035, 10, 6, 0, Math.PI).rotateY(Math.PI / 2).translate(0.15, 0, 0).rotateY(a));
  }
  return parts;
}

export function WeatherStation() {
  const g = groundAt(CX, CZ);
  const parts = useMemo(() => build(g), [g]);
  const meshGeo = useMemo(() => meshGeometry(g), [g]);
  const sm = siteMaterials();
  const fenceMat = useMemo(() => new THREE.MeshStandardMaterial({ map: chainLinkTexture(), alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5, color: "#c9cdd0" }), []);
  const cups = useMemo(cupsGeometry, []);
  const cupsRef = useRef<THREE.Group>(null);
  const vane = useRef<THREE.Group>(null);
  const led = useMemo(() => new THREE.MeshStandardMaterial({ color: "#30ff70", emissive: "#30ff70", emissiveIntensity: 0 }), []);
  useEffect(() => refreshShadows(), []);

  useFrame((_, delta) => {
    const t = wind.uniforms.uTime.value;
    const gust = gustAt(MAST.x, MAST.z, t);
    // a light breeze of 3–6 m/s; a cup anemometer turns at about 1.3 rev/s per 10 m/s
    const speed = 4.5 + gust * 1.6;
    if (cupsRef.current) cupsRef.current.rotation.y += Math.min(delta, 0.1) * speed * 0.8;
    // the vane points into the wind (where it comes from), hunting a little in the gusts
    if (vane.current) vane.current.rotation.y = -Math.atan2(-WIND_DIR[1], -WIND_DIR[0]) + Math.sin(t * 0.7) * 0.12 + gust * 0.1;
    // the logger's LED: a blink every few seconds as it logs
    led.emissiveIntensity = farmClock.t % 5 < 0.15 ? 3 : 0;
  });

  return (
    <group name="weather-station">
      {[...parts].map(([k, geo]) => (
        <mesh key={k} geometry={geo} material={sm[k as SiteFinish]} castShadow receiveShadow />
      ))}
      <mesh geometry={meshGeo} material={fenceMat} castShadow />
      <group ref={cupsRef} position={[MAST.x + 0.7, g + 10.0, MAST.z]}>
        {cups.map((geo, i) => (
          <mesh key={i} geometry={geo} material={sm.white} />
        ))}
      </group>
      <group ref={vane} position={[MAST.x - 0.7, g + 10.0, MAST.z]}>
        <mesh material={sm.white} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.008, 0.008, 0.6, 6]} />
        </mesh>
        <mesh material={sm.white} position={[-0.27, 0.04, 0]}>
          <boxGeometry args={[0.16, 0.12, 0.006]} />
        </mesh>
        <mesh material={sm.dark} position={[0.29, 0, 0]}>
          <sphereGeometry args={[0.025, 10, 8]} />
        </mesh>
      </group>
      <mesh material={led} position={[MAST.x + 0.18, g + 1.6, MAST.z + 0.305]}>
        <sphereGeometry args={[0.012, 8, 6]} />
      </mesh>
    </group>
  );
}
