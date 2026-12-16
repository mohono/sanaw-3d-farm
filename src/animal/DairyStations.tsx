import { milking } from "../tour/instruments";
import { useMemo } from "react";
import * as THREE from "three";
import { Near } from "../kit/scene";
import { softDisc, shadowPatch } from "../kit/glow";
import { groundAt } from "../land/terrain";
import { Equipment, graphite, inox, Plate, porcelain } from "./Equipment";
import { face, leg, torso } from "./Herd";
import {storyOn,storyOnFor} from "../story/now";
import { cycle, dark, Fan, fanCase, Fixed, Moving, ramp, sides, white, type XYZ } from "./Workshop";

const steel = inox,
  teal = "#686f6f",
  amber = "#a3957a",
  blue = "#424749",
  red = "#994c3c";
const ground = groundAt(460, 246);
function cows(rest = false) {
  const m = new Equipment();
  m.parts.push(torso("#282020", rest ? 2 : 1));
  for (const side of sides)
    for (const hind of [true, false]) {
      if (rest) {
        m.ball("#282020", hind ? -0.53 : 0.54, 0.671, side * 0.228, 0.379, 0.189, 0.15);
        m.ball(white, hind ? -0.27 : 0.684, 0.576, side * 0.205, 0.232, 0.078, 0.115);
      } else {
        m.parts.push(leg(hind).translate(hind ? -0.74 : 0.67, 0.94, side * 0.256));
        m.pipe(
          "#ad6955",
          [-0.6 + 0.062 * side, 0.564, hind ? 0.07 : -0.07],
          [-0.6 + 0.062 * side, 0.487, hind ? 0.07 : -0.07],
          0.024,
        );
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
  const m = new Equipment();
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
  // Weatherproof reader on the rail and a separate weigh terminal.
  for (const x of [-1.61, 2.346]) {
    m.case(steel, x, 0.697, 0.522, 0.068, 1.394, 0.068);
    m.case(graphite, x, 0.023, 0.522, 0.289, 0.046, 0.258);
    m.panel(x, 1.371, 0.674, 0.382, 0.285, 0.138);
    m.gland(x + 0.079, 1.228, 0.602);
    m.lead(
      [
        [x + 0.079, 1.206, 0.602],
        [x + 0.075, 0.976, 0.567],
        [x + 0.031, 0.827, 0.554],
        [x, 0.066, 0.552],
      ],
      0.009,
    );
    m.case(graphite, x, 1.413, 0.676, 0.307, 0.083, 0.012);
    for (let i = 0; i < 4; i++) m.disc(i === 0 ? "#496852" : graphite, x - 0.093 + i * 0.064, 1.295, 0.683, 0.016, 0.012);
  }
  m.panel(0.94, 1.375, 0.642, 0.241, 0.614, 0.116);
  m.lead(
    [
      [1.019, 1.08, 0.604],
      [1.068, 0.982, 0.605],
      [1.83, 0.994, 0.591],
      [2.307, 1.23, 0.544],
    ],
    0.009,
  );
  return m;
}
function Weighing() {
  return (
    <>
      <Fixed make={chute} />
      <StationCow at={[0, 0.224, 0]} />
      <Plate at={[2.346, 1.413, 0.684]} width={0.237} text="RFID 01" />
      <Plate at={[-1.61, 1.413, 0.684]} width={0.237} text="WT 02" />
    </>
  );
}
function stalls() {
  const m = new Equipment();
  for (let i = -2; i <= 4; i++) {
    const x = i * 1.48 - 0.74;
    m.pipe(steel, [x, 0, 1.67], [x, 1.36, 1.67], 0.033);
    m.pipe(steel, [x, 1.23, 1.67], [x, 1.23, 0.27], 0.028);
    m.pipe(steel, [x, 0.42, 0.27], [x, 1.23, 0.27], 0.028);
    m.pipe(steel, [x, 0.42, 0.27], [x, 0.42, 1.67], 0.028);
  }
  m.pipe(steel, [-3.72, 1.334, 1.67], [5.23, 1.334, 1.67], 0.036);
  for (let i = 0; i < 3; i++) m.case(graphite, 0.74 + 1.48 * i, 1.33, 1.71, 0.265, 0.083, 0.011);
  return m;
}
function Resting() {
  return (
    <>
      <Fixed make={stalls} />
      {[-2, -1, 0, 1, 2, 3].map((i) => (
        <StationCow key={i} at={[i * 1.48, 0.106, 0]} rest />
      ))}
      {["218", "215", "209"].map((id, i) => (
        <Plate key={id} text={id} at={[0.74 + 1.48 * i, 1.33, 1.718]} width={0.24} />
      ))}
    </>
  );
}
const fanX = [-4, 0, 4, 8];
function climate() {
  const m = new Equipment();
  m.pipe(blue, [-6, 2.421, 0.176], [10, 2.421, 0.176], 0.049);
  for (const x of fanX) {
    fanCase(m, x, 3.407, 0, 0.746);
    m.guard(x, 3.407, 0.303, 0.743);
    for (const side of sides) m.pipe(graphite, [x + side * 0.735, 3.407, 0], [x + side * 0.735, 3.407, 0.304], 0.013);
    for (const s of sides) {
      m.pipe(steel, [x + s * 0.61, 2.388, 0], [x + s * 0.61, 4.604, 0], 0.035);
      m.pipe(amber, [x + s * 0.61, 2.414, 0.165], [x + s * 0.61, 2.321, 0.231], 0.038, 0.059);
    }
  }
  m.panel(1.865, 3.132, 0.158, 0.57, 0.772, 0.23);
  m.gland(1.814, 2.746, 0.038);
  m.lead(
    [
      [1.814, 2.723, 0.038],
      [1.784, 2.531, 0.162],
      [1.617, 2.42, 0.176],
    ],
    0.009,
  );
  for (let i = 0; i < 8; i++) m.case(graphite, 1.833, 2.867 + i * 0.027, 0.158, 0.276, 0.01, 0.006);
  for (const x of [1.71, 2.02]) m.pipe(steel, [x, 2.388, -0.074], [x, 4.658, -0.074], 0.023);
  return m;
}
function Cooling() {
  const haze = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#cbfaff", transparent: true, opacity: 0.146, depthWrite: false }),
    [],
  );
  return (
    <>
      <Fixed make={climate} />
      <Plate at={[1.865, 3.33, 0.16]} width={0.283} text="EXF 02" />
      {fanX.map((x, i) => (
        <Fan
          key={i}
          at={[x, 3.407, 0]}
          r={0.746}
          angle={(t) => storyOn("barn1.fan")!==undefined?(storyOnFor("barn1.fan")??0)*7:(i % 2 ? t * 6 : Math.floor(t / 10) * 42 + Math.max(0, cycle(t / 10) * 10 - 4) * 7)}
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
          o.scale.setScalar((0.023 + u * 0.107) * Math.sin(u * 3.14) * Number(storyOn("barn1.fan")??cycle(t/10)>=.4));
        }}
      />
    </>
  );
}
function robot() {
  const m = new Equipment();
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
  m.panel(-1.516, 1.474, 1.036, 0.462, 0.528, 0.086);
  for (let j = 0; j < 20; j++) {
    m.add(
      graphite,
      new THREE.BoxGeometry(0.006, 0.026, 0.004)
        .translate(0, 0.132, 0)
        .rotateZ(j * 0.245 + 2.35)
        .translate(-1.51, 0.876, 1.075),
    );
  }
  for (const s of sides) m.bolt(-0.83 + s * 0.34, 0.21, 1.03, 0.024);
  // Telescoping traverse and exposed milk hose.
  m.box(amber, -0.83, 0.21, 0.913, 0.852, 0.229, 0.23);
  m.pipe(steel, [-0.6, 0.226, 0.88], [-0.6, 0.226, 0.38], 0.074);
  m.pipe(blue, [-1.234, 0.364, 0.816], [-0.411, 0.364, 0.816], 0.032);
  m.pipe(blue, [-0.411, 0.364, 0.816], [-0.411, 0.364, 0.31], 0.032);
  return m;
}
function cluster() {
  const m = new Equipment();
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

function Milking() {
  return (
    <>
      <Fixed make={robot} />
      <StationCow at={[0, 0.044, 0]} />
      <Plate at={[-1.516, 1.508, 1.039]} width={0.295} text="MILK 01" />
      <Moving
        make={cluster}
        pose={(o, _, t) => {
          const p = milking(t);
          o.position.set(-0.6, 0.044 - 0.126 * (1 - ramp((p - 0.64) / 0.36)), 0.634 * (1 - ramp(p / 0.69)));
        }}
      />
      <Moving
        make={() => {
          const m = new Equipment();
          m.box(red, 0, 0.051, 0, 0.019, 0.142, 0.019);
          return m;
        }}
        pose={(o, _, t) => {
          o.position.set(-1.51, 0.876, 1.082);
          o.rotation.z = 1.48 - milking(t) * (2.261 + 0.096 * Math.sin(11 * t));
        }}
      />
    </>
  );
}
function testing() {
  const m = new Equipment();
  m.box(steel, 1.621, 0.808, 2.116, 1.299, 0.087, 0.614);
  for (const s of sides)
    for (const d of sides)
      m.pipe(steel, [1.621 + 0.554 * s, 0, 2.116 + 0.214 * d], [1.621 + 0.554 * s, 0.812, 2.116 + 0.214 * d], 0.038);
  m.panel(1.267, 0.994, 2.375, 0.328, 0.271, 0.266);
  m.case(graphite, 1.267, 1.128, 2.247, 0.217, 0.022, 0.172);
  m.case(steel, 1.267, 1.34, 2.135, 0.059, 0.426, 0.053);
  m.case(porcelain, 1.267, 1.539, 2.207, 0.133, 0.071, 0.195);
  m.box(blue, 1.873, 0.896, 2.23, 0.588, 0.088, 0.153);
  for (let i = 0; i < 4; i++) {
    const x = 1.68 + 0.127 * i;
    m.pipe(white, [x, 0.93, 2.235], [x, 1.097, 2.235], 0.044);
    m.pipe(i === 1 ? amber : teal, [x, 1.096, 2.235], [x, 1.129, 2.235], 0.049);
  }
  m.panel(0, 2.38, 2.241, 0.513, 0.6, 0.181);
  m.lead(
    [
      [0.038, 2.088, 2.172],
      [0.045, 1.813, 2.158],
      [-0.797, 1.76, 2.053],
      [-0.925, 1.666, 2.012],
    ],
    0.009,
  );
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
      <Plate at={[0, 2.405, 2.244]} width={0.242} text="TK 01" />
      <Plate at={[1.267, 1.039, 2.378]} width={0.162} text="SCC" />
      <Moving
        make={() => {
          const m = new Equipment();
          m.pipe(steel, [0, 0, 0], [0, 0.262, 0], 0.025);
          m.pipe(white, [0, -0.061, 0], [0, 0, 0], 0.009, 0.02);
          return m;
        }}
        pose={(o, _, t) => o.position.set(1.267, 1.189 + 0.027 * (1 + Math.cos(3 * t)), 2.247)}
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
