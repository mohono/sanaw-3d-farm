import { useMemo } from "react";
import * as THREE from "three";
import { Near } from "../kit/scene";
import { softDisc, shadowPatch } from "../kit/glow";
import { groundAt } from "../land/terrain";
import { Meter } from "../tour/Meter";
import { face, leg, torso } from "./Herd";
import { amber, blue, cycle, dark, Fan, fanCase, Fixed, Model, Moving, ramp, red, sides, steel, teal, white, type XYZ } from "./Workshop";

const ground = groundAt(460, 246);
function cows(rest = false) {
  const m = new Model();
  m.parts.push(torso("#282020", rest ? 2 : 1));
  for (const side of sides)
    for (const hind of [true, false]) {
      if (rest) {
        m.ball("#282020", hind ? -0.53 : 0.54, 0.671, side * 0.228, 0.379, 0.189, 0.15);
        m.ball(white, hind ? -0.27 : 0.684, 0.576, side * 0.205, 0.232, 0.078, 0.115);
      } else {
        m.parts.push(leg(hind).translate(hind ? -0.74 : 0.67, 0.94, side * 0.256));
        m.pipe("#ad6955", [-0.6 + 0.062 * side, 0.564, hind ? 0.07 : -0.07], [-0.6 + 0.062 * side, 0.487, hind ? 0.07 : -0.07], 0.024);
      }
    }
  return m;
}
function StationCow({ at, rest = false }: { at: XYZ; rest?: boolean }) {
  const shadow = useMemo(() => shadowPatch(0.44), []);
  return (
    <group position={at} rotation-y={rest ? -Math.PI / 2 : 0}>
      <Moving
        make={() => softDisc()}
        material={shadow}
        pose={(o) => {
          o.position.y = 0.006;
          o.scale.set(3.21, 1, 1.51);
        }}
      />
      <group position-y={rest ? -0.486 : 0}>
        <Fixed make={() => cows(rest)} />
        <Moving
          make={face}
          pose={(o, _, t) => {
            const a = at[0] * 2 + t;
            o.position.set(0.72, 1.17 + 0.009 * Math.sin(a * 3.4), 0);
            o.rotation.set(0, 0.1 * Math.sin(a), -0.094 - 0.112 * Math.sin(a * 1.3));
          }}
        />
      </group>
    </group>
  );
}
function chute() {
  const m = new Model();
  m.box(steel, 0.28, 0.091, 0, 3.54, 0.182, 1.28);
  m.box(dark, 0.28, 0.195, 0, 3.46, 0.04, 1.19);
  for (let i = 0; i < 24; i++) m.box("#425057", i * 0.139 - 1.328, 0.218, 0, 0.073, 0.012, 1.164);
  for (const side of sides) {
    const z = side * 0.589;
    for (const x of [-1.451, 1.929]) {
      m.pipe(steel, [x, 0, z], [x, 1.855, z], 0.05);
      m.pipe(amber, [x, 1.726, z], [x, 1.886, z], 0.061);
    }
    for (const y of [0.449, 0.73, 1.016]) m.pipe(steel, [-1.45, y, z], [1.92, y, z], 0.034);
    m.box(teal, 0.25, 0.123, z, 3.233, 0.079, 0.13);
  }
  m.mount(-1.61, 1.434, 0.755, 1.034);
  m.mount(2.346, 1.434, 0.527, 0.945);
  m.box(teal, 1.343, 1.522, -0.579, 0.412, 0.787, 0.131);
  for (let j = 0; j < 4; j++) m.add("#f7b939", new THREE.TorusGeometry(0.065 + j * 0.032, 0.009, 5, 28).translate(1.34, 1.492, -0.504));
  m.box(dark, 1.432, 1.137, 0.555, 0.33, 0.138, 0.178);
  return m;
}
function Weighing() {
  return (
    <>
      <Fixed make={chute} />
      <StationCow at={[0, 0.224, 0]} />
      <Meter position={[2.346, 1.434, 0.527]} width={0.945} title={["پروندهٔ دام", "RFID · 204"]} rows={["38.5 °C   OK", "10 L   D +42"]} />
      <Meter position={[-1.61, 1.434, 0.755]} width={1.034} title={["روند وزن دام", "Weight · 204"]} rows={["420 → 441 kg", "+0.70 kg/d"]} />
      <Moving
        make={() => {
          const m = new Model();
          m.add("#41dfcb", new THREE.TorusGeometry(0.076, 0.007, 5, 24));
          return m;
        }}
        count={3}
        pose={(o, i, t) => {
          const u = cycle(t + i / 3);
          o.position.set(1.399, 1.418, 0.52 - 0.117 * u);
          o.scale.setScalar(0.41 + u);
        }}
      />
    </>
  );
}
function stalls() {
  const m = new Model();
  for (let i = 0; i < 3; i++) m.mount(0.74 + 1.48 * i, 1.171, 1.561, 0.803);
  m.probe(0.743, 1.619, 1.528, 0.121);
  m.disc(red, 2.214, 1.575, 1.529, 0.101, 0.066);
  return m;
}
function Resting() {
  return (
    <>
      <Fixed make={stalls} />
      {[-2, -1, 0, 1, 2, 3].map((i) => (
        <StationCow key={i} at={[i * 1.48, 0.106, 0]} rest />
      ))}
      <Meter position={[0.74, 1.171, 1.561]} width={0.803} title={["گردنبند دام", "Collar · 218"]} rows={["REST   11 h", "CHEW  480 min"]} />
      <Meter position={[2.22, 1.171, 1.561]} width={0.803} title={["هشدار آخور", "Alert · 215"]} rows={["8 → 5 / d", "CHECK   215"]} />
      <Meter position={[3.7, 1.171, 1.561]} width={0.803} title={["تقویم زایش", "Breeding · 209"]} rows={["AI   06/04", "DUE  11/01"]} />
      <Moving
        make={() => new THREE.SphereGeometry(0.065, 12, 8)}
        material={useMemo(() => new THREE.MeshBasicMaterial({ color: "#ff4223", toneMapped: false }), [])}
        pose={(o, _, t) => {
          o.position.set(2.214, 1.575, 1.56);
          o.scale.setScalar(cycle(t * 1.5) > 0.5 ? 0 : 1);
        }}
      />
    </>
  );
}
const fanX = [-4, 0, 4, 8];
function climate() {
  const m = new Model();
  m.pipe(blue, [-6, 2.421, 0.176], [10, 2.421, 0.176], 0.049);
  for (const x of fanX) {
    fanCase(m, x, 3.407, 0, 0.746);
    for (const s of sides) {
      m.pipe(steel, [x + s * 0.61, 2.388, 0], [x + s * 0.61, 4.604, 0], 0.035);
      m.pipe(amber, [x + s * 0.61, 2.414, 0.165], [x + s * 0.61, 2.321, 0.231], 0.038, 0.059);
    }
  }
  m.box(teal, 1.865, 3.132, 0.053, 1.245, 0.984, 0.145);
  m.probe(0.976, 3.078, 0.154, 0.265);
  m.pipe(dark, [0.976, 2.854, 0.154], [0.976, 2.41, 0.138], 0.019);
  for (const x of [1.446, 2.288]) m.pipe(steel, [x, 2.388, 0], [x, 4.658, 0], 0.023);
  return m;
}
function Cooling() {
  const haze = useMemo(() => new THREE.MeshBasicMaterial({ color: "#cbfaff", transparent: true, opacity: 0.146, depthWrite: false }), []);
  return (
    <>
      <Fixed make={climate} />
      <Meter
        position={[1.865, 3.132, 0.14]}
        width={1.112}
        title={["تهویهٔ دامداری", "Barn · DHT22"]}
        rows={(t) => ["28.3 °C   58%", cycle(t / 10) < 0.4 ? "THI 77  FAN 1" : "THI 77  FAN 2"]}
      />
      {fanX.map((x, i) => (
        <Fan
          key={i}
          at={[x, 3.407, 0]}
          r={0.746}
          angle={(t) => (i % 2 ? t * 6 : Math.floor(t / 10) * 42 + Math.max(0, cycle(t / 10) * 10 - 4) * 7)}
        />
      ))}
      <Moving
        make={() => new THREE.IcosahedronGeometry(1, 0)}
        material={haze}
        count={272}
        pose={(o, i, t) => {
          const u = cycle(t * 0.82 + i * 0.618);
          const p = i % 8;
          o.position.set(
            fanX[p >> 1] + sides[p % 2] * 0.61 + u * 0.36 * Math.sin(75 * i),
            2.321 - u * (0.719 + 0.51 * u) + u * 0.159 * Math.sin(i),
            0.231 + 0.927 * u,
          );
          o.scale.setScalar((0.023 + u * 0.107) * Math.sin(u * 3.14) * (cycle(t / 10) < 0.4 ? 0 : 1));
        }}
      />
    </>
  );
}
function robot() {
  const m = new Model();
  m.box(dark, 0.312, 0.023, 0, 3.534, 0.04, 1.859);
  for (const s of sides) {
    const z = 0.915 * s;
    for (const x of [-1.328, 2.001]) m.pipe(steel, [x, 0, z], [x, 2.464, z], 0.052);
    for (const y of [0.26, 1.918, 2.166]) m.pipe(steel, [-1.328, y, z], [2, y, z], 0.041);
    m.pipe(teal, [-1.328, 1.519, z], [-1.328, 2.36, z], 0.09);
  }
  m.box(teal, -1.522, 0.999, 0.717, 0.638, 1.998, 0.497);
  m.box(steel, -1.516, 0.621, 0.983, 0.469, 1.018, 0.066);
  for (let i = 0; i < 6; i++) m.box(dark, -1.51, 0.273 + 0.056 * i, 1.021, 0.39, 0.021, 0.015);
  m.disc(dark, -1.51, 0.876, 1.03, 0.187, 0.041);
  m.disc(white, -1.51, 0.876, 1.059, 0.155, 0.026);
  m.pipe(white, [-1.51, 1.937, 0.717], [-1.51, 2.445, 0.717], 0.063);
  m.pipe(white, [-1.51, 2.445, 0.717], [-1.51, 2.445, 0], 0.063);
  // Telescoping traverse and exposed milk hose.
  m.box(amber, -0.83, 0.21, 0.913, 0.852, 0.229, 0.23);
  m.pipe(steel, [-0.6, 0.226, 0.88], [-0.6, 0.226, 0.38], 0.074);
  m.pipe(blue, [-1.234, 0.364, 0.816], [-0.411, 0.364, 0.816], 0.032);
  m.pipe(blue, [-0.411, 0.364, 0.816], [-0.411, 0.364, 0.31], 0.032);
  return m;
}
function cluster() {
  const m = new Model();
  m.box(amber, 0, 0.224, 0.258, 0.18, 0.116, 0.575);
  m.box(dark, 0, 0.312, 0, 0.221, 0.067, 0.21);
  for (const s of sides)
    for (const d of sides) {
      const x = s * 0.062,
        z = d * 0.07;
      m.pipe(steel, [x, 0.331, z], [x, 0.506, z], 0.038);
      m.pipe(dark, [x, 0.459, z], [x, 0.511, z], 0.04);
      m.pipe(blue, [x, 0.336, z], [0, 0.284, 0.211], 0.014);
    }
  m.disc(red, 0.082, 0.268, 0.127, 0.019, 0.012);
  return m;
}
const milking = (t: number) => ramp((cycle(t / 8) - 0.115) * 6) * ramp((0.904 - cycle(t / 8)) * 6);
function Milking() {
  return (
    <>
      <Fixed make={robot} />
      <StationCow at={[0, 0.044, 0]} />
      <Meter
        position={[-1.512, 1.48, 1]}
        width={0.836}
        title={["تولید شیر", "Yield · 204"]}
        rows={(t) => ["12 → 10 L", milking(t) > 0.9 ? "2.3 L/min" : "ARM   AUTO"]}
      />
      <Moving
        make={cluster}
        pose={(o, _, t) => {
          const p = milking(t);
          o.position.set(-0.6, 0.044 - 0.126 * (1 - ramp((p - 0.64) / 0.36)), 0.634 * (1 - ramp(p / 0.69)));
        }}
      />
      <Moving
        make={() => {
          const m = new Model();
          m.box(red, 0, 0.051, 0, 0.019, 0.142, 0.019);
          return m;
        }}
        pose={(o, _, t) => {
          o.position.set(-1.51, 0.876, 1.082);
          o.rotation.z = 1.48 - milking(t) * (2.261 + 0.096 * Math.sin(11 * t));
        }}
      />
      <Moving
        count={7}
        make={() => {
          const m = new Model();
          m.ball(white, 0, 0, 0, 0.03, 0.03, 0.027);
          return m;
        }}
        pose={(o, i, t) => {
          o.position.set(-0.43 - 0.78 * cycle(t + i / 7), 0.364, 0.841);
          o.scale.setScalar(milking(t) > 0.96 ? 1 : 0);
        }}
      />
    </>
  );
}
function testing() {
  const m = new Model();
  m.box(steel, 1.621, 0.808, 2.116, 1.299, 0.087, 0.614);
  for (const s of sides)
    for (const d of sides) m.pipe(steel, [1.621 + 0.554 * s, 0, 2.116 + 0.214 * d], [1.621 + 0.554 * s, 0.812, 2.116 + 0.214 * d], 0.038);
  m.mount(1.641, 1.437, 2.008, 0.946);
  m.box(teal, 1.267, 0.994, 2.247, 0.328, 0.271, 0.266);
  m.box(dark, 1.267, 1.128, 2.247, 0.217, 0.022, 0.172);
  m.box(blue, 1.873, 0.896, 2.23, 0.588, 0.088, 0.153);
  for (let i = 0; i < 4; i++) {
    const x = 1.68 + 0.127 * i;
    m.pipe(white, [x, 0.93, 2.235], [x, 1.097, 2.235], 0.044);
    m.pipe(i === 1 ? amber : teal, [x, 1.096, 2.235], [x, 1.129, 2.235], 0.049);
  }
  m.box(teal, 0, 2.51, 2.119, 1.38, 0.896, 0.139);
  m.probe(-0.941, 1.581, 1.994, 0.263);
  m.pipe(blue, [-0.94, 1.45, 1.994], [-0.94, 1.102, 1.994], 0.03);
  m.pipe(blue, [-0.94, 1.102, 1.994], [0, 1.102, 2.206], 0.03);
  m.pipe(steel, [0, 1.082, 1.847], [0, 1.082, 2.724], 0.088);
  m.add(red, new THREE.TorusGeometry(0.164, 0.03, 8, 24).rotateX(1.57).translate(0, 1.362, 2.47));
  m.pipe(dark, [0, 1.082, 2.47], [0, 1.362, 2.47], 0.029);
  for (const s of sides) m.pipe(red, [0, 1.362, 2.47], [s * 0.165, 1.362, 2.47], 0.017);
  return m;
}
function Tank() {
  return (
    <>
      <Fixed make={testing} />
      <Meter position={[0, 2.51, 2.21]} width={1.242} title={["مخزن شیر", "Milk tank"]} rows={["4.6 °C", "COOL   ON"]} />
      <Meter position={[1.641, 1.437, 2.008]} width={0.946} title={["آزمون شیر", "Milk test"]} rows={["SCC / mL", "150,000"]} />
      <Moving
        make={() => {
          const m = new Model();
          m.pipe(steel, [0, 0, 0], [0, 0.262, 0], 0.025);
          m.pipe(white, [0, -0.061, 0], [0, 0, 0], 0.009, 0.02);
          return m;
        }}
        pose={(o, _, t) => o.position.set(1.267, 1.194 + 0.05 * (1 + Math.cos(3 * t)), 2.247)}
      />
    </>
  );
}
export function DairyStations() {
  return (
    <Near rect={{ x0: 417, x1: 465, z0: 211, z1: 283 }} r={54}>
      <group position={[460, ground, 229]}>
        <Weighing />
      </group>
      <group position={[424.46, ground + 0.12, 214]}>
        <Resting />
      </group>
      <group position={[425, ground + 0.12, 224]}>
        <Cooling />
      </group>
      <group position={[430.35, ground + 0.12, 277]}>
        <Milking />
      </group>
      <group position={[422, ground, 260]} rotation-y={Math.PI}>
        <Tank />
      </group>
    </Near>
  );
}
