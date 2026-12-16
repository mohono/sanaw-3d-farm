import {storyOn,demonstration} from "../story/now";
import { angle } from "../tour/instruments";
import { useMemo } from "react";
import * as THREE from "three";
import { lightPool, shadowPatch, softDisc } from "../kit/glow";
import { hash2 } from "../kit/scene";
import { cycle, Fan, fanCase, Fixed, Model, Moving, ramp, sides, white } from "./Workshop";
import { oval } from "./Site";
import { Equipment, graphite, inox, Plate, porcelain, rubber, Timber } from "./Equipment";

const ivory = "#ebe0b9",
  buff = "#cbb78b",
  shank = "#a07c4a";
function body() {
  const m = new Model();
  m.add(buff, oval(0, 0, 0, 0.068, 0.052, 0.044, 16).rotateZ(0.22).translate(0, 0.084, 0));
  m.ball(ivory, 0.027, 0.093, 0, 0.043, 0.053, 0.041);
  m.pipe(ivory, [0.026, 0.108, 0], [0.052, 0.137, 0], 0.035, 0.029);
  for (const s of sides) {
    m.add(
      "#d9c79e",
      oval(0, 0, 0, 0.052, 0.026, 0.014)
        .rotateZ(-0.13)
        .translate(-0.012, 0.094, 0.035 * s),
    );
    for (let i = 0; i < 5; i++)
      m.add(
        i % 2 ? buff : ivory,
        oval(0, 0, 0, 0.03, 0.006, 0.003, 6)
          .rotateZ(i * 0.09 - 0.2)
          .translate(-0.039, 0.084 + 0.006 * i, s * 0.043),
      );
    m.ball(buff, 0, 0.056, s * 0.019, 0.022, 0.03, 0.017);
  }
  return m;
}
function head() {
  const m = new Model();
  m.ball(ivory, 0, 0, 0, 0.035, 0.034, 0.032, 16);
  m.ball("#ddca9b", 0.009, -0.007, 0, 0.029, 0.022, 0.029);
  m.pipe(shank, [0.029, -0.006, 0], [0.055, -0.013, 0], 0.009, 0.0018, 9);
  for (const s of sides) m.ball("#25201c", 0.017, 0.003, s * 0.027, 0.0047, 0.0049, 0.0038);
  return m;
}
function leg() {
  const m = new Model();
  m.pipe(shank, [0, 0.047, 0], [-0.008, 0.027, 0], 0.004, 0.003);
  m.pipe(shank, [-0.008, 0.027, 0], [0, 0.004, 0], 0.003);
  for (const s of [-1, 0, 1]) m.pipe(shank, [0, 0.004, 0], [0.023, 0.002, 0.013 * s], 0.002, 0.0008, 5);
  return m;
}
const disc = () => softDisc();
type Chick = { x: number; y: number; z: number; yaw: number; walk: number; peck: number; s: number };
function Chicks({ n, at }: { n: number; at: (i: number, t: number) => Chick }) {
  const shadow = useMemo(() => shadowPatch(0.48), []);
  function pose(part: "down" | "head" | "foot" | "shadow") {
    return (o: THREE.Object3D, index: number, t: number) => {
      const i = part === "foot" ? index >> 1 : index;
      const { x, y, z, yaw, walk, peck, s } = at(i, t);
      const step = walk * Math.sin(16 * t + i * 2.7);
      o.position.set(x, y, z);
      o.rotation.set(0, yaw, 0, "YXZ");
      o.scale.setScalar(s);
      if (part === "shadow") {
        o.scale.set(0.21 * s, 1, 0.14 * s);
        o.position.y += 0.001;
      } else if (part === "foot") {
        const side = index % 2 ? 1 : -1;
        o.translateX(s * 0.022 * side * step);
        o.translateZ(s * 0.021 * side);
        o.position.y += s * 0.014 * Math.max(0, walk * side * Math.cos(16 * t + i * 2.7));
      } else {
        o.position.y += s * (0.007 * Math.abs(step) - 0.009 * peck);
        if (part === "head") {
          o.translateX(s * (0.053 + 0.044 * peck));
          o.position.y += s * (0.147 - 0.097 * peck + 0.004 * step);
          o.rotation.z = 0.07 * Math.sin(t * 5 + i) - 0.93 * peck;
          o.rotation.y += 0.22 * Math.sin(t * 3 + i) * (1 - peck);
        } else {
          o.rotation.x = 0.16 * step;
          o.rotation.z = -0.36 * peck;
        }
      }
    };
  }
  return (
    <>
      <Moving count={n} make={body} pose={pose("down")} />
      <Moving count={n} make={head} pose={pose("head")} />
      <Moving count={n * 2} make={leg} pose={pose("foot")} />
      <Moving count={n} make={disc} material={shadow} pose={pose("shadow")} />
    </>
  );
}
function brood(i: number, t: number): Chick {
  const side = i % 2 ? 1 : -1;
  // Interleave two clusters. Each bird has a small clear area around its resting point.
  const radius = 0.83 * Math.sqrt((Math.floor(i / 2) + 0.5) / 38),
    theta = Math.floor(i / 2) * 2.39996 + side;
  const a = i * 2.21 + t * (0.4 + 0.68 * hash2(i, 3));
  const u = a + 0.91 * Math.sin(a),
    speed = 0.5 + 0.5 * Math.cos(a);
  return {
    x: 0.81 * side + radius * Math.cos(theta) + 0.045 * Math.cos(u),
    z: radius * Math.sin(theta) + 0.056 * Math.sin(u),
    y: 0.004,
    yaw: Math.atan2(-0.056 * Math.cos(u), -0.045 * Math.sin(u)),
    walk: speed,
    peck: (1 - ramp(speed * 4)) * (0.5 + 0.5 * Math.cos(t * 7 + i)),
    s: 0.535 + 0.091 * hash2(i, 9),
  };
}
function pen() {
  const m = new Equipment();
  m.box("#c6ae86", 0, -0.015, 0, 3.8, 0.03, 2.52);
  for (const s of sides) {
    m.case("#a4845f", 1.866 * s, 0.135, 0, 0.048, 0.29, 2.56);
    m.case("#aa8862", 0, s < 0 ? 0.135 : 0.026, s * 1.26, 3.77, s < 0 ? 0.29 : 0.063, 0.038);
  }
  return m;
}
function canopy() {
  const m = new Equipment();
  for (const s of sides) {
    const x = 0.81 * s;
    m.pipe(inox, [x, 0, -1.225], [x, 1.87, -1.225], 0.019);
    m.pipe(inox, [x, 1.86, -1.24], [x, 1.86, 0.11], 0.02);
    m.pipe(inox, [x, 1.43, -1.225], [x, 1.85, -0.75], 0.012);
    m.lead(
      [
        [x, 1.86, -1.2],
        [x, 1.88, 0.04],
        [x + 0.065, 1.63, 0.163],
        [x + 0.072, 1.143, 0.132],
        [x, 1.016, 0],
      ],
      0.006,
    );
    for (let i = 0; i < 38; i++)
      m.add(
        graphite,
        new THREE.TorusGeometry(0.009, 0.0018, 4, 10)
          .scale(1, 1.45, 1)
          .rotateY(((i % 2) * Math.PI) / 2)
          .translate(x, 1.85 - i * 0.022, 0),
      );
    // Spun reflector with rolled edges, hanging chain and wire burn guard.
    m.pipe(graphite, [x, 0.865, 0], [x, 1.048, 0], 0.065, 0.047, 28);
    for (let k = 0; k < 6; k++) m.pipe(inox, [x, 0.912 + k * 0.016, 0], [x, 0.919 + k * 0.016, 0], 0.066, 0.066, 28);
    m.pipe("#8a8b86", [x, 0.711, 0], [x, 0.911, 0], 0.361, 0.087, 48);
    m.pipe(inox, [x, 0.689, 0], [x, 0.719, 0], 0.368, 0.359, 48);
    m.pipe("#715136", [x, 0.687, 0], [x, 0.689, 0], 0.35, 0.35, 48);
    m.pipe("#ce9360", [x, 0.652, 0], [x, 0.688, 0], 0.168, 0.168, 36);
    for (let k = 1; k <= 8; k++)
      m.add(
        graphite,
        new THREE.TorusGeometry(k * 0.041, 0.0026, 5, 48).rotateX(Math.PI / 2).translate(x, 0.608 + 0.001 * k * k, 0),
      );
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6;
      m.pipe(graphite, [x, 0.602, 0], [x + 0.361 * Math.cos(a), 0.689, 0.361 * Math.sin(a)], 0.0024);
    }
  }
  m.pipe(inox, [0, 0, -0.61], [0, 0.68, -0.61], 0.011);
  m.pipe(inox, [0, 0.5, -0.61], [0, 0.5, -0.395], 0.008);
  m.lead([
    [0, 0.498, -0.395],
    [0.01, 0.385, -0.395],
    [0, 0.233, -0.395],
  ]);
  for (let i = 0; i < 7; i++) m.pipe(porcelain, [0, 0.149 + i * 0.011, -0.395], [0, 0.157 + i * 0.011, -0.395], 0.043, 0.036, 24);
  m.pipe(graphite, [0, 0.134, -0.395], [0, 0.24, -0.395], 0.016);
  return m;
}
function litter() {
  const m = new Model();
  for (let i = 0; i < 12; i++)
    m.add(
      ["#b29669", "#e5cd99", "#a68252", "#cdb582"][i % 4],
      new THREE.BoxGeometry(0.012 + 0.026 * hash2(i, 3), 0.002, 0.005)
        .rotateY(i * 5)
        .translate(0.084 * hash2(i, 1), 0.002, 0.08 * hash2(i, 2)),
    );
  return m;
}
export function Brooder() {
  const pool = useMemo(() => lightPool("#e2a35e", 0.44), []);
  return (
    <>
      <Timber make={pen} />
      <Fixed make={canopy} />
      <Moving
        make={litter}
        count={740}
        pose={(o, i) => {
          o.position.set(hash2(i, 3) * 3.56 - 1.83, 0, hash2(i, 1) * 2.34 - 1.22);
          o.rotation.y = i * 4;
        }}
      />
      <Chicks n={76} at={brood} />
      <Moving
        make={disc}
        count={2}
        material={pool}
        pose={(o, i) => {
          o.position.set(sides[i] * 0.81, 0.004, 0);
          o.scale.setScalar(1.81);
        }}
      />
    </>
  );
}

export function egg(x = 0, y = 0, z = 0, c = white) {
  const g = oval(0, 0, 0, 0.039, 0.053, 0.039, 14);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const k = 1 - 3.2 * p.getY(i);
    p.setX(i, k * p.getX(i));
    p.setZ(i, k * p.getZ(i));
  }
  g.computeVertexNormals();
  const m = new Model();
  m.add(c, g.translate(x, y, z));
  return m;
}
function tray() {
  const m = new Equipment();
  m.case("#686c67", 0, -0.013, 0, 1.02, 0.024, 0.314);
  for (const s of sides) {
    m.box(inox, 0, 0.002, 0.156 * s, 1.04, 0.034, 0.008);
    m.box(inox, 0.514 * s, 0.003, 0, 0.008, 0.035, 0.317);
  }
  for (let i = -7; i <= 7; i++)
    for (let j = -2; j <= 2; j++) {
      const x = i * 0.067,
        z = j * 0.059;
      m.pipe("#979689", [x, -0.002, z], [x, 0.015, z], 0.021, 0.025);
      m.add(["#d5bb94", "#e8d2b1", "#cca581", "#e9dcc6"][Math.floor(hash2(i, j) * 4)], oval(x, 0.034, z, 0.022, 0.03, 0.022, 10));
    }
  return m;
}
function cabinet() {
  const m = new Equipment();
  m.case("#848780", 0, 1.07, -0.383, 2.4, 2.04, 0.085);
  m.case("#c9ccc5", 0, 0.357, 0, 2.42, 0.552, 0.816);
  m.case(porcelain, 0, 2.065, 0, 2.44, 0.113, 0.84);
  for (const s of sides) {
    m.case(porcelain, 1.16 * s, 1.313, 0, 0.096, 1.434, 0.812);
    m.case(graphite, 0.96 * s, 0.05, 0, 0.129, 0.1, 0.568);
    m.panel(0.595 * s, 0.359, 0.433, 1.16, 0.504, 0.06);
    for (let i = 0; i < 9; i++) {
      m.box("#454846", 0.592 * s, 0.222 + i * 0.033, 0.435, 0.79, 0.014, 0.003);
      m.box(inox, 0.592 * s, 0.229 + i * 0.033, 0.439, 0.797, 0.009, 0.012);
    }
  }
  m.case("#afb2ab", 0, 1.325, 0, 0.126, 1.4, 0.797);
  for (const x of [-0.582, 0.582]) {
    // Sealed inspection windows, compression latches and hinges.
    for (const s of sides) {
      m.box(rubber, x + 0.482 * s, 1.32, 0.401, 0.037, 1.38, 0.028);
      m.case(porcelain, x + s * 0.525, 1.323, 0.417, 0.086, 1.397, 0.062);
      m.case(porcelain, x, 1.32 + s * 0.661, 0.42, 1.048, 0.084, 0.065);
      m.box(rubber, x, 1.32 + s * 0.612, 0.406, 0.936, 0.022, 0.028);
      const hx = x + Math.sign(x) * 0.549;
      m.case(inox, hx, 1.32 + s * 0.482, 0.46, 0.086, 0.102, 0.016);
      m.pipe("#656661", [hx, 1.258 + s * 0.482, 0.477], [hx, 1.38 + s * 0.482, 0.477], 0.012);
      const handle = x - Math.sign(x) * 0.522;
      m.box(graphite, handle, 1.312 + s * 0.123, 0.48, 0.033, 0.031, 0.087);
    }
    const handle = x - Math.sign(x) * 0.522;
    m.case(rubber, handle, 1.312, 0.514, 0.031, 0.286, 0.031, 0.008);
  }
  for (const x of [-1.108, -0.052]) m.box(inox, x, 1.33, 0, 0.03, 1.36, 0.079);
  for (let i = 0; i < 5; i++) {
    const y = 0.832 + i * 0.244;
    m.pipe(graphite, [-1.115, y, 0], [-0.045, y, 0], 0.014);
    m.bolt(-0.043, y, 0.39, 0.01);
  }
  fanCase(m, 0.572, 1.615, -0.328, 0.285);
  m.guard(0.572, 1.615, -0.199, 0.285);
  m.panel(0.605, 1.021, -0.245, 0.758, 0.356, 0.106);
  for (let j = 0; j < 7; j++) {
    m.box(graphite, 0.605, 0.912 + 0.033 * j, -0.241, 0.619, 0.017, 0.007);
    m.box(inox, 0.605, 0.92 + 0.033 * j, -0.235, 0.62, 0.01, 0.015);
  }
  m.lead([
    [0.224, 2.022, 0.181],
    [0.2, 1.94, 0.154],
    [0.178, 1.77, 0.16],
  ]);
  m.pipe(graphite, [0.178, 1.69, 0.16], [0.178, 1.777, 0.16], 0.018);
  m.pipe(inox, [0.178, 1.57, 0.16], [0.178, 1.706, 0.16], 0.011);
  return m;
}
export function Incubator() {
  return (
    <>
      <Fixed make={cabinet} />
      <Moving
        make={tray}
        count={5}
        pose={(o, i, t) => {
          o.position.set(-0.58, 0.832 + i * 0.244, 0);
          o.rotation.x = demonstration.event?.source==="house1.incubator" ? Math.min(1,demonstration.event.t/3)*Math.PI/4 : angle(t);
        }}
      />
      <Fan r={0.285} at={[0.572, 1.615, -0.328]} angle={(t) => t * 8} />
      {sides.map((s) => (
        <mesh key={s} position={[s * 0.582, 1.32, 0.409]}>
          <planeGeometry args={[0.935, 1.227]} />
          <meshStandardMaterial transparent opacity={0.085} color="#b4d7da" roughness={0.15} depthWrite={false} />
        </mesh>
      ))}
      <Plate at={[0.605, 2.064, 0.422]} width={0.246} text="INC 01" />
    </>
  );
}

function control() {
  const m = new Equipment();
  m.case("#9c9e97", -0.572, 0.86, 0, 1.29, 1.721, 0.283);
  fanCase(m, -0.572, 0.965, 0.151, 0.527);
  m.guard(-0.572, 0.965, 0.374, 0.548);
  for (const s of sides) {
    const x = -0.572 + s * 0.519;
    m.pipe(inox, [x, 0.445, 0.151], [x, 0.445, 0.382], 0.012);
    m.pipe(inox, [x, 1.484, 0.151], [x, 1.484, 0.382], 0.012);
    for (const y of [0.445, 1.484]) m.bolt(x, y, 0.385, 0.011);
    m.pipe(graphite, [x, 0.445, 0.38], [x, 1.484, 0.38], 0.01);
    m.pipe(graphite, [-1.091, 0.965 + s * 0.519, 0.38], [-0.053, 0.965 + s * 0.519, 0.38], 0.01);
    for (let j = 0; j < 4; j++) m.box(graphite, -0.572, 0.094 + j * 0.046, 0.144, 0.984, 0.019, 0.009);
  }
  for (const x of [0.235, 0.835]) m.case("#848781", x, 0.898, -0.077, 0.058, 1.796, 0.06);
  m.panel(0.54, 1.273, 0.213, 0.789, 0.961, 0.294);
  for (const y of [1.01, 1.56]) {
    m.case(inox, 0.155, y, 0.227, 0.028, 0.101, 0.027);
    m.bolt(0.158, y, 0.244, 0.006);
  }
  for (const x of [0.625, 0.695, 0.765]) {
    m.disc(graphite, x, 1.575, 0.221, 0.024, 0.022);
    m.disc(x === 0.625 ? "#486b4f" : x === 0.695 ? "#8e6834" : "#8c3831", x, 1.575, 0.237, 0.018, 0.014);
  }
  for (let i = 0; i < 8; i++) {
    m.box("#454947", 0.427, 1.008 + 0.024 * i, 0.216, 0.306, 0.01, 0.004);
    m.box("#aaaea8", 0.427, 1.014 + 0.024 * i, 0.221, 0.316, 0.008, 0.012);
  }
  m.disc(rubber, 0.781, 1.16, 0.22, 0.059, 0.026);
  m.case("#4c4e49", 0.781, 1.16, 0.25, 0.024, 0.094, 0.035);
  m.panel(0.54, 0.476, 0.136, 0.711, 0.157, 0.18);
  for (const x of [0.279, 0.49, 0.695]) {
    m.gland(x, 0.794, 0.112);
    m.lead(
      [
        [x, 0.771, 0.112],
        [x - 0.03, 0.679, 0.094],
        [x, 0.554, 0.078],
      ],
      0.007,
    );
    m.gland(x, 0.397, 0.077);
    m.pipe(inox, [x, 0.224, 0.077], [x, 0.375, 0.077], 0.022, 0.016, 24);
    for (let j = 0; j < 8; j++) m.pipe(graphite, [x, 0.238 + j * 0.012, 0.077], [x, 0.242 + j * 0.012, 0.077], 0.022);
  }
  m.lead(
    [
      [0.81, 0.414, 0.079],
      [0.889, 0.174, 0.26],
      [0.691, 0.021, 0.363],
      [0.377, 0.003, 0.411],
    ],
    0.006,
  );
  m.pipe(inox, [0.37, 0.012, 0.411], [0.145, 0.012, 0.411], 0.01);
  return m;
}
export function Ventilation() {
  return (
    <>
      <Fixed make={control} />
      <Plate at={[0.405, 1.546, 0.216]} width={0.243} text="EXF 01" />
      <Plate at={[0.527, 0.48, 0.139]} width={0.213} text="CO2 / NH3" />
      <Fan r={0.527} at={[-0.572, 0.965, 0.151]} angle={(t) => storyOn("house1.fan")===false?0:Math.floor(t / 10) * 56 + Math.min(7, t % 10) * 8} />
      <Moving
        make={() => {
          const m = new Model();
          m.disc("#e75e3b", 0, 0, 0, 0.016, 0.004);
          return m;
        }}
        pose={(o, _, t) => {
          o.position.set(0.765, 1.575, 0.246);
          o.scale.setScalar((storyOn("house1.fan")===false?(demonstration.event?.t??0)>=9:t%10>=7) && cycle(t * 2) < 0.5 ? 1 : 0);
        }}
      />
    </>
  );
}
