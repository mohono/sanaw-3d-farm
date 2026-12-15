import { useMemo } from "react";
import * as THREE from "three";
import { beamGeometry, beamMaterial, lightPool, shadowPatch, softDisc } from "../kit/glow";
import { hash2 } from "../kit/scene";
import { Meter } from "../tour/Meter";
import { amber, blue, cycle, dark, Fan, fanCase, Fixed, Model, Moving, ramp, red, sides, steel, teal, white } from "./Workshop";
import { oval } from "./Site";

const down = "#ffcf32",
  butter = "#ffeb7d",
  foot = "#ea8120";
function body() {
  const m = new Model();
  m.ball(down, 0, 0.066, 0, 0.074, 0.058, 0.051, 14);
  m.ball(butter, 0.024, 0.059, 0, 0.05, 0.044, 0.048);
  for (const side of sides) {
    m.add(
      "#f7b12b",
      oval(-0.008, 0, side * 0.042, 0.049, 0.029, 0.015)
        .rotateZ(-0.25)
        .translate(0, 0.067, 0),
    );
    for (let j = 0; j < 3; j++)
      m.add(
        butter,
        oval(-0.026, j * 0.009, side * 0.053, 0.026, 0.008, 0.006, 7)
          .rotateZ(-0.28)
          .translate(0, 0.052, 0),
      );
  }
  m.pipe(butter, [-0.05, 0.076, 0], [-0.086, 0.11, 0], 0.021, 0.003);
  return m;
}
function head() {
  const m = new Model();
  m.ball(down, 0, 0, 0, 0.051, 0.049, 0.047, 16);
  m.ball(butter, 0.012, -0.018, 0, 0.044, 0.033, 0.046);
  m.pipe(foot, [0.043, -0.008, 0], [0.078, -0.01, 0], 0.016, 0.002, 5);
  m.pipe("#bb5122", [0.045, -0.016, 0], [0.071, -0.014, 0], 0.011, 0.001, 5);
  for (const s of sides) {
    m.ball("#2d170e", 0.028, 0.006, s * 0.038, 0.0095, 0.011, 0.0075);
    m.ball(white, 0.031, 0.011, s * 0.044, 0.003, 0.003, 0.002, 6);
    m.pipe(butter, [0.006, 0.042, s * 0.008], [-0.012, 0.061, s * 0.009], 0.009, 0.0005);
  }
  return m;
}
function leg() {
  const m = new Model();
  m.pipe(foot, [0, 0.057, 0], [-0.008, 0.022, 0], 0.006, 0.004);
  m.pipe(foot, [-0.008, 0.022, 0], [0, 0.004, 0], 0.004);
  for (const s of [-1, 0, 1]) m.pipe(foot, [0, 0.004, 0], [0.021, 0.003, 0.011 * s], 0.003, 0.0015, 5);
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
          o.translateX(s * (0.055 + 0.039 * peck));
          o.position.y += s * (0.128 - 0.059 * peck + 0.004 * step);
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
  const row = i >> 3,
    j = i % 8;
  const a = i * 2.4 + t * (0.8 + 0.28 * hash2(i, 7));
  const u = a + 0.59 * Math.sin(a),
    speed = 0.64 + 0.36 * Math.cos(a);
  const yaw = Math.atan2(-0.094 * Math.cos(u), -0.134 * Math.sin(u));
  return {
    x: (j - 3.5) * 0.37 + 0.134 * Math.cos(u),
    y: 0,
    z: (row - 3.5) * 0.28 + 0.094 * Math.sin(u),
    yaw,
    walk: speed,
    peck: (1 - ramp((speed - 0.31) * 3)) * (0.5 + 0.5 * Math.cos(t * 9 + i)),
    s: 0.82 + 0.2 * hash2(i, 9),
  };
}
function broodPen() {
  const m = new Model();
  m.box("#ceab6d", 0, -0.01, 0, 3.55, 0.02, 2.52);
  for (const s of sides) {
    m.box("#935c38", 1.77 * s, 0.13, 0, 0.05, 0.28, 2.56);
    m.box("#a26839", 0, s < 0 ? 0.14 : 0.03, s * 1.26, 3.56, s < 0 ? 0.28 : 0.06, 0.04);
    const x = 0.81 * s;
    m.pipe(steel, [x, 0, -1.23], [x, 1.56, -1.23], 0.024);
    m.pipe(steel, [x, 1.55, -1.23], [x, 1.55, 0], 0.024);
    m.pipe(dark, [x, 1.55, 0], [x, 0.83, 0], 0.009);
    m.pipe(red, [x, 0.66, 0], [x, 0.88, 0], 0.385, 0.072, 32);
    m.pipe(amber, [x, 0.645, 0], [x, 0.661, 0], 0.38, 0.38, 32);
    m.ball("#fff6a1", x, 0.645, 0, 0.103, 0.069, 0.103);
  }
  for (let i = 0; i < 510; i++) {
    const x = hash2(i, 2) * 3.42 - 1.71,
      z = hash2(i, 3) * 2.42 - 1.21;
    m.add(i % 4 ? "#ecd391" : "#a1713c", new THREE.BoxGeometry(0.033, 0.003, 0.006).rotateY(i * 5).translate(x, 0.002, z));
    if (i % 3 === 0) m.ball("#ed982b", x, 0.004, z, 0.008, 0.006, 0.007, 5);
  }
  m.mount(0, 0.85, -1.16, 0.83);
  return m;
}
export function Brooder() {
  const pool = useMemo(() => lightPool("#ff981a", 0.64), []);
  const beam = useMemo(() => beamMaterial("#fe9421", 0.18), []);
  const cone = useMemo(() => beamGeometry(0.64, 0.16, 0.78).rotateZ(-Math.PI / 2), []);
  return (
    <>
      <Fixed make={broodPen} />
      <Chicks n={64} at={brood} />
      <Moving
        make={disc}
        material={pool}
        count={2}
        pose={(o, i, t) => {
          o.position.set(sides[i] * 0.81, 0.004, 0);
          o.scale.setScalar(1.82 + 0.08 * Math.sin(t * 2));
        }}
      />
      {sides.map((side) => (
        <mesh key={side} geometry={cone} material={beam} position={[0.81 * side, 0.64, 0]} />
      ))}
      <Meter position={[0, 0.85, -1.16]} width={0.83} title={["مادر مصنوعی", "Brooder · D 03"]} rows={["32 °C    RH 58%", "20 lx   18 h"]} />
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
  const m = new Model();
  m.box(teal, 0, -0.025, 0, 1.06, 0.044, 0.396);
  for (let i = -4; i <= 4; i++)
    for (let j = -1; j <= 1; j++) {
      const x = i * 0.115,
        z = j * 0.12;
      m.pipe("#a0b7bc", [x, -0.01, z], [x, 0.032, z], 0.05, 0.046);
      m.parts.push(...egg(x, 0.062, z, (i + j) % 3 ? white : "#e7b582").parts);
    }
  return m;
}
function cabinet() {
  const m = new Model();
  m.box(steel, 0, 0.36, 0, 2.61, 0.72, 0.74);
  m.box(dark, 0, 1.33, -0.342, 2.64, 1.3, 0.07);
  m.box(white, 0, 1.98, 0, 2.68, 0.083, 0.792);
  m.box(teal, 0, 0.729, 0, 2.68, 0.08, 0.792);
  for (const x of [-1.29, -0.1, 1.29]) m.box(white, x, 1.34, 0, 0.057, 1.21, 0.74);
  for (const y of [1.01, 1.37, 1.73]) {
    m.pipe(steel, [-1.3, y, 0], [-0.06, y, 0], 0.021);
    m.disc(amber, -0.1, y, 0.383, 0.044, 0.034);
  }
  for (const x of [-0.7, 0.7]) {
    m.box(white, x, 0.36, 0.38, 1.18, 0.61, 0.039);
    for (let i = 0; i < 6; i++) m.box(steel, x, 0.184 + 0.064 * i, 0.405, 0.85, 0.025, 0.02);
  }
  m.box("#e6bc76", 0.58, 0.79, 0, 1.29, 0.047, 0.69);
  m.probe(0.04, 1.43, -0.23, 0.139);
  m.pipe(amber, [0.04, 1.31, -0.23], [0.04, 0.82, -0.23], 0.009);
  fanCase(m, 0.32, 1.5, -0.206, 0.16);
  m.mount(0.916, 1.51, -0.14, 0.593);
  for (const x of [0.08, 0.32, 0.56, 0.8, 1.04]) {
    for (const z of [-0.19, -0.05]) m.parts.push(...egg(x, 0.867, z).parts);
  }
  return m;
}
const hatch = (i: number, t: number) => cycle(t / 7 + i * 0.417);
const rise = (u: number) => ramp((u - 0.17) * 3);
const size = (u: number) => ramp((u - 0.24) * 3.8) * ramp((1 - u) * 7);
function shell(top: boolean) {
  const m = new Model();
  const geo = new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, top ? 0 : Math.PI * 0.5, Math.PI * 0.5);
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const factor = 0.048 - 0.008 * y;
    pos.setXYZ(i, pos.getX(i) * factor, 0.063 * y + (Math.abs(y) < 0.01 ? ((i % 25) % 2 ? 0.008 : -0.008) : 0), pos.getZ(i) * factor);
  }
  geo.computeVertexNormals();
  m.add("#fff3cc", geo);
  const inner = geo.clone().scale(0.93, 0.93, 0.93);
  const idx = inner.index!;
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    idx.setX(i, idx.getX(i + 1));
    idx.setX(i + 1, a);
  }
  inner.computeVertexNormals();
  m.add("#bf9979", inner);
  return m;
}
const angle = (t: number) => (Math.PI / 4) * Math.sin(t * 1.23);
export function Incubator() {
  return (
    <>
      <Fixed make={cabinet} />
      <Moving
        make={tray}
        count={3}
        pose={(o, i, t) => {
          o.position.set(-0.7, 1.01 + 0.36 * i, 0);
          o.rotation.x = angle(t);
        }}
      />
      <Fan r={0.16} at={[0.32, 1.5, -0.206]} angle={(t) => t * 8} />
      <Meter
        position={[0.916, 1.51, -0.14]}
        width={0.593}
        title={["چرخش تخم", "Incubator"]}
        rows={(t) => ["37.5 °C  RH 55%", Math.round((angle(t) * 180) / Math.PI) + "°   FAN  ON"]}
      />
      {[false, true].map((top) => (
        <Moving
          key={String(top)}
          count={4}
          make={() => shell(top)}
          pose={(o, i, t) => {
            const u = hatch(i, t),
              p = rise(u) * (1 - ramp((u - 0.9) * 10));
            o.position.set(0.13 + i * 0.31 + (top ? -0.085 * p : 0), 0.876 + (top ? 0.09 * Math.sin(p * 3.14) - 0.019 * p : 0), 0.165);
            o.rotation.z = (top ? p * 2.77 : 0) + 0.16 * Math.sin(u * 60) * (1 - p);
          }}
        />
      ))}
      <Chicks
        n={4}
        at={(i, t) => {
          const u = hatch(i, t),
            step = ramp((u - 0.45) * 2.4);
          return {
            x: 0.13 + i * 0.31 + 0.067 * step,
            y: 0.857 + 0.042 * Math.sin(Math.PI * step) - 0.043 * step,
            z: 0.165 + 0.114 * step,
            yaw: -0.75,
            s: size(u) * 0.7,
            walk: step,
            peck: 0.15 * Math.sin(7 * t + i),
          };
        }}
      />
    </>
  );
}
export function Ventilation() {
  const angleAt = (t: number) => Math.floor(t / 10) * 56 + Math.min(7, cycle(t / 10) * 10) * 8;
  return (
    <>
      <Fixed make={control} />
      <Fan r={0.505} at={[-0.6, 1.16, 0.126]} angle={angleAt} />
      <Meter
        position={[0.6, 1.47, 0.22]}
        width={0.922}
        title={["هشدار فن", "Fan feedback"]}
        rows={(t) => ["FAN 1   CMD ON", cycle(t / 10) < 0.7 ? "RUN    760 rpm" : "ALARM    0 rpm"]}
      />
      <Meter position={[0.6, 0.79, 0.22]} width={0.922} title={["کیفیت هوا", "Air & litter"]} rows={["CO₂   436 ppm", "NH₃     8 ppm"]} />
      <Moving
        make={() => new THREE.CylinderGeometry(0.075, 0.078, 0.152, 16)}
        material={useMemo(() => new THREE.MeshBasicMaterial({ color: "#ff2412", toneMapped: false }), [])}
        pose={(o, _, t) => {
          o.position.set(0.88, 2.098, 0);
          o.scale.setScalar(cycle(t / 10) > 0.7 && cycle(t * 3) < 0.5 ? 1 : 0);
        }}
      />
    </>
  );
}
function control() {
  const m = new Model();
  m.box(steel, 0, 1, 0, 2.48, 2, 0.27);
  fanCase(m, -0.6, 1.16, 0.126, 0.505);
  m.box(teal, 0.6, 1, 0.157, 1.17, 1.94, 0.08);
  m.pipe(dark, [0.88, 1.99, 0], [0.88, 2.15, 0], 0.065);
  for (let i = 0; i < 3; i++) {
    const x = 0.29 + i * 0.32;
    m.disc(dark, x, 0.262, 0.198, 0.087, 0.045);
    m.disc([red, blue, amber][i], x, 0.262, 0.236, 0.065, 0.043);
  }
  for (const s of sides) {
    const x = -0.6 + s * 0.263;
    m.probe(x, 0.299, 0.25, 0.188, s < 0 ? teal : amber);
    m.pipe(dark, [x, 0.135, 0.25], [x, 0.018, 0.448], 0.011);
    m.pipe(steel, [x, 0.018, 0.448], [x, 0.018, 0.728], 0.019);
  }
  return m;
}
