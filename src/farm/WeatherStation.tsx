import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { hoop, slabM, vcyl } from "../kit/build";
import { weatherKit, weatherMast, weatherPlot } from "./layout";
import { box3, Parts, tube, V } from "../kit/geo";
import { siteMaterials, type SiteFinish } from "../kit/site";
import { groundAt } from "../land/terrain";
import { gustAt, wind, WIND_DIR } from "../land/wind";
import { refreshShadows } from "../perf";

// The farm's weather station, a full meteorological garden beside the office at the crossroads: a
// square of mown grass inside a white post-and-rail fence, gravel paths to each instrument, so it
// reads at once from anywhere on the farm. The 10 m guyed mast carries the cup anemometer and the
// wind vane on its cross-arm; the SANAW station, its probes, the Sensor Hubs that read the wind
// sensors and the solar panel are on the mast too (smart/Network.tsx places them). The traditional
// instruments stand beside it, the way the farm used to read the weather by hand each morning: the
// white louvred thermometer screen, the Class-A evaporation pan, the manual rain gauge and the
// soil-thermometer plot. The cups spin and the vane swings with the gusts that roll through the crops.

const { x: CX, z: CZ, size } = weatherPlot;
const half = size / 2;
const { x: MX, z: MZ } = weatherMast;
const { gate: GATE, screen: SCREEN, pan: PAN, gauge: GAUGE, soil: SOIL, sock: SOCK, hut: HUT } = weatherKit;
/** The lattice mast's legs stand this far from its axis. */
export const MAST_R = 0.22;

function build(g: number) {
  const p = new Parts<SiteFinish>();

  // ── the mast: a triangular lattice on its footing, three guys to anchors, the cross-arm on top ──
  p.add("concrete", slabM(MX - 0.7, MX + 0.7, g - 0.3, g + 0.12, MZ - 0.7, MZ + 0.7));
  const legs = [0, 1, 2].map((k) => {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 2;
    return [MX + Math.cos(a) * MAST_R, MZ + Math.sin(a) * MAST_R] as const;
  });
  for (const [lx, lz] of legs) p.add("galv", vcyl(lx, lz, g + 0.12, g + 10, 0.022, 8));
  // the zig-zag bracing up each face
  for (let i = 0; i < 3; i++) {
    const [ax, az] = legs[i], [bx, bz] = legs[(i + 1) % 3];
    for (let y = 0.12, k = 0; y < 9.9; y += 0.45, k++) {
      const [x0, z0, x1, z1] = k % 2 ? [ax, az, bx, bz] : [bx, bz, ax, az];
      p.add("galv", tube(V(x0, g + y, z0), V(x1, g + Math.min(y + 0.45, 10), z1), 0.009, 4));
    }
  }
  p.add("galv", vcyl(MX, MZ, g + 10, g + 10.25, 0.05, 10));
  p.add("galv", vcyl(MX, MZ, g + 10.25, g + 11.4, 0.012, 6)); // lightning rod
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.3, ax = MX + Math.cos(a) * 4.2, az = MZ + Math.sin(a) * 4.2;
    p.add("dark", tube(V(MX, g + 7, MZ), V(ax, g + 0.15, az), 0.007, 3));
    p.add("galvDark", vcyl(ax, az, g - 0.1, g + 0.18, 0.08, 8));
  }
  p.add("galv", tube(V(MX - 1.1, g + 9.7, MZ), V(MX + 1.1, g + 9.7, MZ), 0.035, 8));
  for (const dx of [-1.1, 1.1]) p.add("galv", vcyl(MX + dx, MZ, g + 9.7, g + 10.05, 0.02, 8));
  // the wind sensors' cables down the mast to the hubs
  p.add("dark", tube(V(MX + 0.08, g + 9.6, MZ + 0.08), V(MX + 0.08, g + 2.6, MZ + 0.08), 0.012, 4));

  // ── the thermometer screen: a white louvred box on its stand, a double roof, its door facing north ──
  {
    const { x, z } = SCREEN, w = 0.8, d = 0.6, y0 = g + 1.1, h = 0.75;
    for (const [dx, dz] of [[-0.32, -0.22], [0.32, -0.22], [-0.32, 0.22], [0.32, 0.22]]) p.add("white", box3(x + dx - 0.035, x + dx + 0.035, g, y0, z + dz - 0.035, z + dz + 0.035));
    p.add("white", box3(x - w / 2, x + w / 2, y0, y0 + 0.04, z - d / 2, z + d / 2)); // floor
    // the louvres: slats round all four sides
    for (let k = 0; k < 11; k++) {
      const y = y0 + 0.07 + k * 0.062;
      p.add("white", box3(x - w / 2, x + w / 2, y, y + 0.03, z - d / 2 - 0.01, z - d / 2 + 0.025));
      p.add("white", box3(x - w / 2, x + w / 2, y, y + 0.03, z + d / 2 - 0.025, z + d / 2 + 0.01));
      p.add("white", box3(x - w / 2 - 0.01, x - w / 2 + 0.025, y, y + 0.03, z - d / 2, z + d / 2));
      p.add("white", box3(x + w / 2 - 0.025, x + w / 2 + 0.01, y, y + 0.03, z - d / 2, z + d / 2));
    }
    for (const [dx, dz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) p.add("white", box3(x + dx - 0.03, x + dx + 0.03, y0, y0 + h, z + dz - 0.03, z + dz + 0.03));
    p.add("white", box3(x - w / 2 - 0.06, x + w / 2 + 0.06, y0 + h, y0 + h + 0.04, z - d / 2 - 0.06, z + d / 2 + 0.06));
    p.add("white", new THREE.BoxGeometry(w + 0.2, 0.04, d + 0.24).rotateX(0.12).translate(x, y0 + h + 0.1, z));
    p.add("galvDark", box3(x - 0.02, x + 0.02, y0 + 0.3, y0 + 0.45, z - d / 2 - 0.03, z - d / 2 - 0.01)); // door catch
  }

  // ── the Class-A evaporation pan on its slatted wooden stand, water inside, the stilling well ──
  {
    const { x, z } = PAN, r = 0.605;
    for (let k = -0.6; k <= 0.61; k += 0.2) p.add("wood", slabM(x - 0.72, x + 0.72, g, g + 0.15, z + k - 0.07, z + k + 0.07));
    p.add("galv", vcyl(x, z, g + 0.15, g + 0.4, r, 36, r, true));
    p.add("galv", vcyl(x, z, g + 0.15, g + 0.16, r, 36));
    p.add("water", vcyl(x, z, g + 0.15, g + 0.35, r - 0.005, 36));
    p.add("galv", hoop(x, z, g + 0.4, r + 0.005, 0.02, 36));
    p.add("galv", vcyl(x + 0.35, z, g + 0.15, g + 0.42, 0.05, 10, 0.05, true));
  }

  // ── the manual rain gauge: a copper funnel can on its post, read by measuring cylinder each morning ──
  {
    const { x, z } = GAUGE;
    p.add("concrete", slabM(x - 0.35, x + 0.35, g - 0.1, g + 0.05, z - 0.35, z + 0.35));
    p.add("galv", vcyl(x, z, g, g + 0.6, 0.04, 8));
    p.add("copper", vcyl(x, z, g + 0.6, g + 1.0, 0.1, 18));
    p.add("dark", vcyl(x, z, g + 0.995, g + 1.005, 0.09, 18));
  }

  // ── the soil-thermometer plot: bare soil, the thermometer heads in a row, four marker stakes ──
  {
    const { x, z } = SOIL;
    p.add("dark", slabM(x - 1, x + 1, g - 0.02, g + 0.025, z - 1, z + 1));
    for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.add("yellow", vcyl(x + dx, z + dz, g, g + 0.35, 0.02, 6));
    for (let k = 0; k < 4; k++) p.add("white", vcyl(x - 0.6 + k * 0.4, z, g, g + 0.12 + k * 0.08, 0.018, 6));
  }

  // ── the fence: white posts and two rails round the square, the gate gap in the west side ──
  const corners = [V(CX - half, g, CZ - half), V(CX + half, g, CZ - half), V(CX + half, g, CZ + half), V(CX - half, g, CZ + half)];
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    const n = Math.round(a.distanceTo(b) / 2);
    for (let k = 0; k <= n; k++) {
      const q = a.clone().lerp(b, k / n);
      if (i === 3 && Math.abs(q.z - GATE.z) < GATE.w / 2) continue;
      p.add("white", box3(q.x - 0.06, q.x + 0.06, g - 0.3, g + 1.3, q.z - 0.06, q.z + 0.06));
    }
    for (const h of [0.55, 1.1]) {
      if (i === 3) {
        // the west side, either side of the gate (it runs from the south-west corner to the north-west)
        p.add("white", tube(V(a.x, g + h, a.z), V(a.x, g + h, GATE.z + GATE.w / 2), 0.03, 6));
        p.add("white", tube(V(a.x, g + h, GATE.z - GATE.w / 2), V(b.x, g + h, b.z), 0.045, 6));
      } else p.add("white", tube(a.clone().setY(g + h), b.clone().setY(g + h), 0.045, 6));
    }
  }
  // ── the windsock's pole in the north-east corner (the sock itself turns with the wind) ──
  p.add("concrete", slabM(SOCK.x - 0.35, SOCK.x + 0.35, g - 0.2, g + 0.1, SOCK.z - 0.35, SOCK.z + 0.35));
  p.add("white", vcyl(SOCK.x, SOCK.z, g, g + SOCK.h, 0.06, 10, 0.045));
  p.add("galvDark", hoop(SOCK.x, SOCK.z, g + SOCK.h - 0.1, 0.07, 0.025, 12));

  // ── the observer's hut outside the gate, where the readings were written up: white walls, a dark roof ──
  {
    const { x, z } = HUT, w = 2.6, d = 2.0, h = 2.3;
    p.add("concrete", slabM(x - w / 2 - 0.2, x + w / 2 + 0.2, g - 0.2, g + 0.15, z - d / 2 - 0.2, z + d / 2 + 0.2));
    p.add("white", box3(x - w / 2, x + w / 2, g + 0.15, g + h, z - d / 2, z + d / 2));
    p.add("dark", new THREE.BoxGeometry(w + 0.4, 0.08, d + 0.5).rotateX(-0.08).translate(x, g + h + 0.12, z));
    p.add("dark", box3(x + w / 2, x + w / 2 + 0.02, g + 0.15, g + 2.0, z - 0.45, z + 0.45)); // door, toward the plot
    p.add("glass", box3(x - 0.5, x + 0.5, g + 1.2, g + 1.8, z - d / 2 - 0.02, z - d / 2)); // window, north
  }

  // the gate posts, a little taller
  for (const dz of [-GATE.w / 2, GATE.w / 2]) p.add("white", box3(CX - half - 0.07, CX - half + 0.07, g - 0.3, g + 1.45, GATE.z + dz - 0.07, GATE.z + dz + 0.07));
  return p.build();
}

/** The cup anemometer: three arms and cups round a hub (spins about y). A full-size professional sensor. */
function cupsGeometry() {
  const parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.045, 0.045, 0.09, 12)];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    parts.push(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 4).rotateZ(Math.PI / 2).translate(0.1, 0, 0).rotateY(a));
    parts.push(new THREE.SphereGeometry(0.055, 12, 8, 0, Math.PI).rotateY(Math.PI / 2).translate(0.21, 0, 0).rotateY(a));
  }
  return parts;
}

/** The windsock: five bands, orange and white, narrowing from its hoop to its tail along +x. */
function sockGeometry() {
  const bands: { geo: THREE.BufferGeometry; orange: boolean }[] = [];
  const L = 2.2, r0 = 0.3, r1 = 0.12;
  for (let k = 0; k < 5; k++) {
    const a = k / 5, b = (k + 1) / 5;
    const ra = r0 + (r1 - r0) * a, rb = r0 + (r1 - r0) * b;
    bands.push({ geo: new THREE.CylinderGeometry(ra, rb, L / 5, 18, 1, true).rotateZ(Math.PI / 2).translate((L * (a + b)) / 2, 0, 0), orange: k % 2 === 0 });
  }
  return bands;
}

export function WeatherStation() {
  const g = groundAt(CX, CZ);
  const parts = useMemo(() => build(g), [g]);
  const sm = siteMaterials();
  const cups = useMemo(cupsGeometry, []);
  const cupsRef = useRef<THREE.Group>(null);
  const vane = useRef<THREE.Group>(null);
  const sock = useRef<THREE.Group>(null);
  const sockBands = useMemo(sockGeometry, []);
  const sockMat = useMemo(() => ({ orange: new THREE.MeshStandardMaterial({ color: "#e8641c", roughness: 0.8, side: THREE.DoubleSide }), white: new THREE.MeshStandardMaterial({ color: "#f1efe9", roughness: 0.8, side: THREE.DoubleSide }) }), []);
  useEffect(() => refreshShadows(), []);

  useFrame((_, delta) => {
    const t = wind.uniforms.uTime.value;
    const gust = gustAt(MX, MZ, t);
    // a light breeze of 3–6 m/s; a cup anemometer turns at about 1.3 rev/s per 10 m/s
    const speed = 4.5 + gust * 1.6;
    if (cupsRef.current) cupsRef.current.rotation.y += Math.min(delta, 0.1) * speed * 0.8;
    // the vane points into the wind (where it comes from), hunting a little in the gusts
    if (vane.current) vane.current.rotation.y = -Math.atan2(-WIND_DIR[1], -WIND_DIR[0]) + Math.sin(t * 0.7) * 0.12 + gust * 0.1;
    // the windsock streams downwind, drooping more as the gust dies away
    if (sock.current) {
      sock.current.rotation.set(0, -Math.atan2(WIND_DIR[1], WIND_DIR[0]) + Math.sin(t * 0.9) * 0.08, -(0.38 - gust * 0.22));
    }
  });

  return (
    <group name="weather-station">
      {[...parts].map(([k, geo]) => (
        <mesh key={k} geometry={geo} material={sm[k as SiteFinish]} castShadow receiveShadow />
      ))}
      <group ref={cupsRef} position={[MX + 1.1, g + 10.12, MZ]}>
        {cups.map((geo, i) => (
          <mesh key={i} geometry={geo} material={sm.white} castShadow />
        ))}
      </group>
      <group ref={sock} position={[SOCK.x, g + SOCK.h - 0.1, SOCK.z]} rotation-order="YZX">
        {sockBands.map((b, i) => (
          <mesh key={i} geometry={b.geo} material={b.orange ? sockMat.orange : sockMat.white} castShadow />
        ))}
      </group>
      <group ref={vane} position={[MX - 1.1, g + 10.12, MZ]}>
        <mesh material={sm.white} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.012, 0.012, 1.0, 6]} />
        </mesh>
        <mesh material={sm.white} position={[-0.45, 0.06, 0]}>
          <boxGeometry args={[0.28, 0.2, 0.008]} />
        </mesh>
        <mesh material={sm.dark} position={[0.48, 0, 0]}>
          <sphereGeometry args={[0.04, 10, 8]} />
        </mesh>
      </group>
    </group>
  );
}
