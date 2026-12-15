import { useMemo } from "react";
import * as THREE from "three";
import { hash2 } from "../kit/scene";
import { Meter } from "../tour/Meter";
import { amber, blue, cycle, dark, Fixed, Model, Moving, red, sides, steel, teal, white } from "./Workshop";
import { oval } from "./Site";

function station() {
  const m = new Model();
  m.box(dark, 0, 0.097, 0, 0.683, 0.084, 0.722);
  m.box(steel, 0, 0.231, 0, 0.696, 0.058, 0.744);
  for (const side of sides)
    for (const d of sides) {
      const x = side * 0.266,
        z = d * 0.294;
      m.pipe(steel, [x, 0, z], [x, 0.073, z], 0.05);
      m.pipe(teal, [x, 0.138, z], [x, 0.212, z], 0.051);
      m.pipe(amber, [x, 0.164, z], [x, 0.187, z], 0.056);
    }
  m.box(teal, 0.342, 0.166, 0.423, 0.355, 0.235, 0.047);
  m.pipe(dark, [0.136, 0.16, 0.298], [0.2, 0.16, 0.438], 0.009);
  // Separate inside and ambient probes, wired along the lid.
  m.probe(0.306, 1.043, 0.338, 0.107);
  m.probe(-0.12, 0.956, 0.336, 0.085, amber);
  m.pipe(amber, [-0.12, 0.901, 0.344], [-0.12, 0.901, 0.243], 0.01);
  m.pipe(blue, [0.306, 0.95, 0.341], [0.306, 0.778, 0.341], 0.008);
  m.box(dark, 0.099, 0.882, 0.361, 0.355, 0.221, 0.038);
  m.box(teal, -0.157, 0.671, 0.369, 0.272, 0.171, 0.035);
  m.disc(steel, -0.206, 0.809, 0.366, 0.059, 0.071);
  m.disc(dark, -0.206, 0.809, 0.407, 0.05, 0.024);
  for (let i = 0; i < 5; i++) m.box(steel, -0.206, 0.783 + 0.013 * i, 0.421, 0.077, 0.004, 0.005);
  m.box(blue, -0.241, 0.548, 0.349, 0.067, 0.039, 0.037);
  m.pipe(dark, [-0.241, 0.548, 0.369], [-0.241, 0.622, 0.37], 0.006);
  m.box(dark, 0.324, 0.568, 0.37, 0.352, 0.243, 0.043);
  // Slotted heating guard and relay.
  m.box(dark, 0.069, 0.51, 0.362, 0.154, 0.231, 0.051);
  for (let i = 0; i < 5; i++) m.box(steel, 0.069, 0.435 + i * 0.039, 0.401, 0.154, 0.009, 0.012);
  m.box(teal, 0.405, 0.364, 0.35, 0.139, 0.138, 0.07);
  m.pipe(dark, [0.337, 0.363, 0.351], [0.059, 0.405, 0.35], 0.007);
  m.box(teal, 0, 0.379, 0.412, 0.402, 0.026, 0.097);
  for (let i = 0; i < 7; i++) {
    const x = -0.177 + i * 0.059;
    m.box(dark, x, 0.35, 0.411, 0.009, 0.059, 0.097);
    m.disc(amber, x, 0.382, 0.461, 0.006, 0.003);
  }
  m.box(dark, -0.098, 0.214, 0.445, 0.296, 0.166, 0.024);
  return m;
}
function bee(queen = false) {
  const m = new Model();
  const length = queen ? 0.026 : 0.014;
  m.ball("#653013", -length * 0.75, 0, 0, length, 0.009, 0.008);
  for (let i = 1; i <= 3; i++) m.ball("#edaa15", -length * 0.48 * i, 0, 0, 0.0027, 0.0092 - i * 0.0005, 0.0085 - i * 0.0005);
  m.ball("#694119", 0.005, 0, 0, 0.009, 0.01, 0.009);
  m.ball("#231713", 0.016, 0.002, 0, 0.006, 0.007, 0.007);
  for (const s of sides) {
    m.add("#ede8c5", oval(-0.008, 0.011, s * 0.007, 0.013, 0.003, 0.006, 7).rotateY(0.41 * s));
    m.pipe(dark, [0.017, 0.006, s * 0.003], [0.026, 0.012, s * 0.007], 0.001, 0.0006, 4);
    for (let j = 0; j < 3; j++) m.pipe("#372012", [j * 0.005 - 0.004, 0, 0.006 * s], [j * 0.008 - 0.009, -0.012, 0.013 * s], 0.001, 0.0006, 4);
  }
  if (queen) m.ball("#ec4a32", 0.006, 0.011, 0, 0.006, 0.003, 0.006);
  return m;
}
function coil() {
  const m = new Model();
  for (let i = 0; i < 5; i++) {
    const x = 0.017 + i * 0.026;
    m.pipe(red, [x, 0.421, 0.395], [x, 0.601, 0.395], 0.008);
    if (i < 4) {
      const y = i % 2 ? 0.421 : 0.601;
      m.pipe(red, [x, y, 0.395], [x + 0.026, y, 0.395], 0.008);
    }
  }
  return m;
}
const heating = (t: number) => cycle(t / 8) < 0.5;
function SmartHive() {
  const heat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ff6a1a", toneMapped: false }), []);
  return (
    <>
      <Fixed make={station} />
      <Meter position={[0.342, 0.166, 0.452]} width={0.337} title={["ترازوی کندو", "Scale · H136"]} rows={["43.2 kg", "+1.2 kg"]} />
      <Meter position={[0.099, 0.882, 0.388]} width={0.316} title={["داخل و بیرون", "Hive / air"]} rows={["34°C  59%", "28.3°C  58%"]} />
      <Meter
        position={[0.324, 0.568, 0.397]}
        width={0.328}
        title={["ترموستات", "Heater"]}
        rows={(t) => [heating(t) ? "ON  33.6 °C" : "OFF 34.0 °C"]}
      />
      <Meter position={[-0.157, 0.671, 0.391]} width={0.259} title={["صدا و لرزش", "Vibration"]} rows={["220 Hz  +6 dB"]} />
      <Meter position={[-0.098, 0.214, 0.464]} width={0.262} title={["شمارنده", "Entry / h"]} rows={["120 → 80"]} />
      <Moving make={coil} material={heat} pose={(o, _, t) => o.scale.setScalar(heating(t) ? 1 : 0)} />
      <Moving
        make={() => {
          const m = new Model();
          m.box("#59d89d", 0, 0, 0, 0.008, 0.036, 0.004);
          return m;
        }}
        count={17}
        pose={(o, i, t) => {
          o.position.set(-0.263 + i * 0.013, 0.607, 0.395);
          o.scale.y = 0.17 + 0.47 * Math.sin(i * 2.7 + t * 6) ** 2;
        }}
      />
      <Moving
        count={12}
        make={() => bee()}
        pose={(o, i, t) => {
          const a = t * 0.98 + i * 2.31;
          const u = (1 - Math.cos(a)) * 0.5;
          o.position.set(-0.148 + (i % 6) * 0.059 + 0.319 * u * Math.cos(i * 8 + a), 0.342 + 0.448 * u * u, 0.374 + 0.957 * u);
          o.rotation.y = Math.sin(a) > 0 ? -1.57 : 1.57;
        }}
      />
    </>
  );
}
function frame() {
  const m = new Model();
  for (const side of sides) {
    m.box("#ad622e", 0, 1.295 + side * 0.192, 0.06, 0.561, 0.032, 0.054);
    m.box("#d18a3d", 0.254 * side, 1.295, 0.06, 0.028, 0.393, 0.05);
  }
  m.box("#f7bc34", 0, 1.295, 0.062, 0.479, 0.355, 0.019);
  // Flat-top hexagons leave narrow wax walls between open and capped cells.
  for (let i = -8; i <= 8; i++)
    for (let j = -5; j <= 5; j++) {
      const x = i * 0.027,
        y = j * 0.031176 + (i % 2) * 0.015588;
      if (Math.abs(y) > 0.16) continue;
      const c = hash2(i, j);
      m.add(
        c > 0.74 ? "#fff0ad" : c > 0.42 ? "#cf7417" : "#9d450c",
        new THREE.CylinderGeometry(0.0162, 0.0162, 0.008, 6)
          .rotateX(Math.PI / 2)
          .rotateZ(Math.PI / 6)
          .translate(x, 1.295 + y, 0.074 + (c > 0.74 ? 0.002 : 0)),
      );
    }
  m.box(teal, 0.066, 0.911, 0.361, 0.448, 0.275, 0.047);
  m.box("#ae612a", 0.429, 0.666, 0.119, 0.344, 0.043, 0.389);
  m.box(teal, 0.427, 0.721, 0.119, 0.273, 0.067, 0.271);
  m.pipe(white, [0.424, 0.754, 0.125], [0.424, 0.816, 0.125], 0.078, 0.102);
  m.pipe("#d38c22", [0.424, 0.812, 0.125], [0.424, 1.042, 0.125], 0.107, 0.107, 24);
  m.pipe(white, [0.424, 1.136, 0.125], [0.424, 1.17, 0.125], 0.113);
  m.pipe(amber, [0.446, 0.717, 0.256], [0.446, 0.717, 0.317], 0.022);
  m.pipe(teal, [0.446, 0.607, 0.334], [0.446, 0.634, 0.334], 0.065);
  m.box(dark, 0.432, 0.608, 0.27, 0.112, 0.014, 0.181);
  return m;
}
function Honeycomb() {
  return (
    <>
      <Fixed make={frame} />
      <mesh position={[0.424, 0.966, 0.125]}>
        <cylinderGeometry args={[0.112, 0.112, 0.322, 24]} />
        <meshStandardMaterial transparent opacity={0.27} color="#c5e7ee" depthWrite={false} />
      </mesh>
      <Meter position={[0.066, 0.911, 0.39]} width={0.419} title={["پروندهٔ کندو", "H135 · 14/06"]} rows={["QUEEN  OK", "HONEY  8.2 kg"]} />
      <Moving
        make={() => bee(true)}
        pose={(o, _, t) => {
          o.position.set(0.043 * Math.sin(t * 0.7), 1.308 + 0.025 * Math.cos(t * 0.7), 0.098);
          o.rotation.set(1.571, -t * 0.7, 0);
          o.scale.setScalar(1.7);
        }}
      />
      <Moving
        make={() => bee()}
        count={17}
        pose={(o, i, t) => {
          const a = i * 2.4,
            tick = t * 0.7 + i;
          const r = 0.121 + 0.089 * hash2(i, 82);
          o.position.set(r * Math.cos(a) + 0.014 * Math.sin(tick), 1.295 + 0.667 * r * Math.sin(a) + 0.016 * Math.cos(tick), 0.093);
          o.rotation.set(1.57, -tick, 0);
          o.scale.setScalar(1.13);
        }}
      />
      <Moving
        make={() => {
          const m = new Model();
          m.ball(amber, 0, 0, 0, 0.009, 0.014, 0.009);
          return m;
        }}
        pose={(o, _, t) => o.position.set(0.446, 0.699 - 0.06 * cycle(t * 2.3) ** 2, 0.317)}
      />
    </>
  );
}
function trailer() {
  const m = new Model();
  m.box(teal, 0, 0.46, 0, 1.862, 0.147, 1.675);
  m.pipe(steel, [0, 0.352, -0.64], [0, 0.352, 0.64], 0.074);
  m.pipe(steel, [-0.62, 0.382, 0], [-1.733, 0.382, 0], 0.068);
  m.pipe(steel, [-1.403, 0.398, 0], [-1.403, 0.014, 0], 0.046);
  for (const s of sides) {
    m.disc(dark, 0, 0.339, s * 0.876, 0.346, 0.204);
    m.disc(steel, 0, 0.339, s * 0.876, 0.193, 0.219);
    for (const d of sides) {
      const x = s * 0.417,
        z = d * 0.396;
      m.box("#9b6338", x, 0.569, z, 0.746, 0.079, 0.741);
      for (let i = 0; i < 3; i++) m.box(i === 1 ? white : s < 0 ? amber : blue, x, 0.726 + i * 0.249, z, 0.651, 0.233, 0.674);
      m.box(steel, x, 1.377, z, 0.713, 0.079, 0.73);
      m.box(red, x, 1.421, z, 0.073, 0.018, 0.753);
      m.box(red, x, 0.933, z + d * 0.371, 0.071, 0.991, 0.023);
    }
  }
  m.mount(1.28, 1.16, 0.684, 0.894);
  return m;
}
export function HiveStations({ x, y, z }: { x: number; y: number; z: number }) {
  return (
    <>
      <group position={[x + 1.65, y, z]}>
        <SmartHive />
      </group>
      <group position={[x, y, z]}>
        <Honeycomb />
      </group>
      <group position={[449.82, y, 55.316]}>
        <Fixed make={trailer} />
        <Meter
          position={[1.28, 1.16, 0.684]}
          width={0.894}
          title={["اولویت بازدید", "Inspect first"]}
          rows={["1  H136   ↓ IN", "2  H112   ↓ kg", "3  H084   ↑ T"]}
        />
      </group>
    </>
  );
}
