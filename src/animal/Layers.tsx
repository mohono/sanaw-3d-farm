import { useMemo } from "react";
import * as THREE from "three";
import { Equipment, graphite, inox, porcelain, rubber, Plate } from "./Equipment";

import { egg } from "./Hatchery";
import { hen } from "./hen";
import { cycle, dark, Fixed, Model, Moving, ramp, sides, steel, white, type XYZ } from "./Workshop";

function Hens({ places }: { places: XYZ[] }) {
  const parts = useMemo(hen, []);
  function pose(head: boolean) {
    return (o: THREE.Object3D, i: number, t: number) => {
      o.position.set(...places[i]);
      o.rotation.set(0, -1.2 + 0.22 * Math.sin(2 * t + i), 0, "YXZ");
      if (head) {
        o.translateX(0.095);
        o.position.y += 0.19;
        o.rotation.z = -1.52 * Math.pow(Math.max(0, Math.sin(t * 3 + i * 8)), 4);
      }
    };
  }
  return (
    <>
      <Moving make={() => parts.body} count={places.length} pose={pose(false)} />
      <Moving make={() => parts.head} count={places.length} pose={pose(true)} />
    </>
  );
}
const teal = "#697b79",
  red = "#85463b",
  amber = "#969a98",
  blue = "#344447";
function inspection() {
  const m = new Equipment();
  m.box(dark, -0.5, 0.752, 0, 3.55, 0.105, 0.309);
  for (const s of sides) {
    m.box(steel, -0.57, 0.745, 0.169 * s, 3.42, 0.155, 0.03);
    m.box(teal, -0.57, 0.746, 0.187 * s, 3.42, 0.068, 0.015);
    for (const x of [-2.18, -0.34, 1.08, 2.1]) m.pipe(steel, [x, 0, 0.142 * s], [x, 0.753, 0.142 * s], 0.029);
    m.box(amber, -0.36, 1.02, 0.16 * s, 0.055, 0.527, 0.046);
  }
  // Rollaway nest boxes with perch, litter and partition curtains.
  m.box("#8d5433", -1.56, 1.213, -0.797, 1.506, 0.872, 0.056);
  m.box("#a77c49", -1.56, 0.86, -0.472, 1.5, 0.104, 0.621);
  m.box(teal, -1.56, 1.646, -0.468, 1.556, 0.07, 0.718);
  for (let i = 0; i < 4; i++) {
    const x = -2.31 + i * 0.5;
    m.box(white, x, 1.276, -0.476, 0.028, 0.689, 0.643);
    if (i === 3) continue;
    for (const side of sides) m.box("#774939", x + 0.25 + side * 0.19, 1.389, -0.141, 0.088, 0.477, 0.026);
    for (let j = 0; j < 20; j++)
      m.add(
        "#b09664",
        new THREE.BoxGeometry(0.124, 0.016, 0.028)
          .rotateY(j)
          .translate(x + 0.25 + 0.14 * Math.sin(j), 0.922, -0.412 + 0.168 * Math.cos(j * 2.7)),
      );
  }
  m.box(teal, -0.36, 1.282, 0, 0.341, 0.096, 0.45);
  m.pipe(dark, [-0.36, 1.244, 0], [-0.36, 1.13, 0], 0.065);
  m.pipe(blue, [-0.36, 1.13, 0], [-0.36, 1.12, 0], 0.052);
  m.panel(0.29, 1.173, -0.217, 0.39, 0.295, 0.178);
  m.case(graphite, 0.292, 0.62, -0.302, 0.045, 1.235, 0.055);
  m.lead(
    [
      [-0.36, 1.289, -0.216],
      [-0.23, 1.18, -0.299],
      [-0.13, 1.03, -0.317],
      [0.109, 1.088, -0.312],
    ],
    0.008,
  );
  for (const s of sides) {
    for (let i = 0; i < 14; i++) m.disc("#636865", -2.2 + i * 0.246, 0.751, s * 0.197, 0.009, 0.009);
    m.box(graphite, -0.36, 1.232, s * 0.188, 0.133, 0.029, 0.035);
  }
  m.box(steel, 0.21, 0.763, 0.425, 0.281, 0.05, 0.548);
  for (const s of sides) m.box(red, 0.21 + s * 0.14, 0.786, 0.425, 0.017, 0.087, 0.552);
  m.box(red, 0.21, 0.299, 0.748, 0.485, 0.598, 0.407);
  m.box(dark, 0.21, 0.602, 0.748, 0.423, 0.013, 0.342);
  m.box(dark, 1.73, 0.669, 0, 1.145, 0.116, 0.42);
  for (let i = 0; i < 15; i++) m.disc(steel, 1.207 + i * 0.074, 0.734, 0, 0.036, 0.41);
  m.box(teal, 1.61, 0.62, 0.22, 0.935, 0.087, 0.018);
  return m;
}
function carton() {
  const m = new Model();
  const x = 0;
  m.box("#b9ab81", x, 0.785, 0, 0.347, 0.036, 0.241);
  m.box("#e6dabb", x, 0.897, -0.137, 0.346, 0.232, 0.021);
  for (const s of sides)
    for (let j = -1; j <= 1; j++) {
      const px = x + j * 0.11;
      m.pipe("#c6b992", [px, 0.794, s * 0.058], [px, 0.843, s * 0.058], 0.039, 0.056);
    }

  return m;
}

// The demonstrator belt carries three sound shells per cracked shell.
// Feed a row of three, then the second row, then index all cartons one place.
const dropTime = (1.15 + 2.25) / (0.235 * 1.25) - 3 / 1.25;
function packing(t: number) {
  const elapsed = cycle((t - dropTime) / 6.4) * 6.4;
  const shift = ramp((elapsed - 5.45) / 0.91);
  return { elapsed, shift };
}
function Packing() {
  return (
    <>
      <Moving
        make={carton}
        count={4}
        pose={(o, i, t) => {
          const { shift } = packing(t);
          o.position.set(1.36 + 0.367 * (i - 1 + shift), 0, 0);
          o.scale.setScalar(i === 0 ? shift : i === 3 ? 1 - shift : 1);
          o.position.y = 0.79 * (1 - o.scale.y);
        }}
      />
      <Moving
        make={() => egg()}
        count={18}
        pose={(o, i, t) => {
          const { shift, elapsed } = packing(t),
            k = Math.floor(i / 6),
            row = Math.floor((i % 6) / 3),
            slot = i % 3;
          const duration = elapsed - (row * 3.2 + 0.8 * slot);
          const p = k ? 1 : ramp(duration / 0.52);
          const x = 1.36 + 0.367 * (k + shift) + 0.11 * (1 - slot);
          o.position.set(1.15 + (x - 1.15) * p, 0.858 + 0.015 * p + 0.09 * Math.sin(p * Math.PI), (row ? 1 : -1) * 0.058 * p);
          o.scale.setScalar(k === 2 ? 1 - shift : !k && duration < 0 ? 0 : 1);
        }}
      />
    </>
  );
}
function cracked() {
  const m = egg();
  const pts: XYZ[] = [
    [-0.014, 0.042, 0.017],
    [0.007, 0.019, 0.036],
    [-0.01, 0.006, 0.039],
    [0.012, -0.018, 0.039],
    [0.004, -0.04, 0.031],
  ];
  for (let i = 1; i < pts.length; i++) m.pipe("#78382a", pts[i - 1], pts[i], 0.003);
  return m;
}
const belt = (i: number, t: number) => cycle((i + t * 1.25) / 16) * 3.76 - 2.25;
export function EggLine() {
  return (
    <>
      <Fixed make={inspection} />
      <Hens
        places={[
          [-2.06, 0.91, -0.485],
          [-1.56, 0.91, -0.485],
          [-1.06, 0.91, -0.485],
        ]}
      />
      <Plate at={[0.29, 1.19, -0.214]} width={0.177} text="EGG 01" />
      <Packing />
      <Moving
        make={() => {
          const m = new Model();
          m.box(steel, 0, 0, 0, 0.021, 0.014, 0.26);
          return m;
        }}
        count={16}
        pose={(o, i, t) => {
          const x = belt(i, t) - 0.082;
          o.position.set(x, 0.807, 0);
          o.scale.setScalar(x > 1.17 ? 0 : 1);
        }}
      />
      {[false, true].map((broken) => (
        <Moving
          key={String(broken)}
          make={broken ? cracked : () => egg()}
          count={broken ? 4 : 12}
          pose={(o, i, t) => {
            const u = belt(broken ? 4 * i : i + Math.floor(i / 3) + 1, t);
            const p = ramp((u - 0.086) / 0.245),
              q = ramp((u - 0.28) / 0.165);
            const x = broken ? Math.min(u, 0.211) : u;
            o.position.set(x, 0.858 - (broken ? 0.012 * p + 0.226 * q * q : 0), broken ? 0.715 * p : 0);
            o.rotation.z = -0.31 * Math.sin(u * 19);
            o.scale.setScalar(ramp((u + 2.25) * 10) * (broken ? 1 - ramp((u - 0.417) * 10) : u < 1.15 ? 1 : 0));
          }}
        />
      ))}
      <Moving
        make={() => {
          const m = new Model();
          m.box(red, 0, 0, 0, 0.133, 0.067, 0.034);
          m.pipe(steel, [0, 0, 0], [0, 0, -0.31], 0.021);
          return m;
        }}
        pose={(o, _, t) => {
          const phase = cycle((t * 1.25 - 10) / 4);
          o.position.set(0.21, 0.854, -0.098 + 0.261 * Math.sin(Math.PI * ramp((phase - 0.016) * 3.7)));
        }}
      />
    </>
  );
}
function silo() {
  const m = new Equipment();
  // Flanged sensor on the cone roof with its cable in conduit down the wall.
  m.pipe(inox, [0, 9.42, 0.651], [0, 9.74, 0.651], 0.088, 0.088, 24);
  m.pipe(graphite, [0, 9.715, 0.651], [0, 9.754, 0.651], 0.13, 0.13, 24);
  m.pipe(inox, [0, 9.75, 0.651], [0, 9.79, 0.651], 0.127, 0.127, 24);
  m.case("#707d79", 0, 9.89, 0.651, 0.194, 0.211, 0.184, 0.023);
  m.lead(
    [
      [0.087, 9.89, 0.651],
      [0.22, 9.828, 0.71],
      [0.195, 9.33, 1.29],
      [0.2, 8.883, 1.703],
    ],
    0.013,
  );
  m.pipe(inox, [0.2, 3.8, 1.703], [0.2, 8.9, 1.703], 0.021);
  for (let j = 0; j < 6; j++) m.box(graphite, 0.2, 3.89 + j * 0.953, 1.675, 0.137, 0.03, 0.127);
  m.panel(0.2, 3.63, 1.784, 0.36, 0.421, 0.164);
  return m;
}
export function SiloGauge() {
  return <Fixed make={silo} />;
}

function feedStation() {
  const m = new Equipment();
  const x = -0.621;
  m.pipe(inox, [x, 0.42, 0], [x, 1.006, 0], 0.065, 0.271, 36);
  m.pipe("#8e9089", [x, 1, 0], [x, 1.034, 0], 0.286, 0.286, 36);
  m.pipe(inox, [x, 1.033, 0], [x, 1.094, 0], 0.283, 0.048, 36);
  m.pipe(graphite, [x, 0.364, 0], [x, 0.439, 0], 0.078, 0.078, 24);
  m.pipe(inox, [x, 0.019, 0], [x, 0.083, 0], 0.278, 0.336, 36);
  m.ball("#b49260", x, 0.078, 0, 0.32, 0.034, 0.32, 20);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    m.pipe(inox, [x + 0.32 * Math.cos(a), 0.067, 0.32 * Math.sin(a)], [x + 0.062 * Math.cos(a), 0.286, 0.062 * Math.sin(a)], 0.005);
  }
  for (const s of sides) {
    m.pipe(graphite, [x + s * 0.201, 0, 0], [x + s * 0.201, 0.892, 0], 0.013);
    m.pipe(inox, [x + s * 0.2, 0.885, 0], [x + s * 0.25, 0.885, 0], 0.02);
  }
  m.pipe(porcelain, [0.04, 0.362, 0], [1.566, 0.362, 0], 0.018, 0.018, 18);
  for (const x of [0.048, 1.553]) {
    m.pipe(inox, [x, 0, -0.074], [x, 0.485, -0.074], 0.014);
    m.pipe(graphite, [x, 0.362, -0.092], [x, 0.362, 0.024], 0.023);
    m.case(inox, x, 0.014, -0.074, 0.146, 0.028, 0.151);
  }
  for (const x of [0.251, 0.509, 1.098, 1.356]) {
    m.pipe("#965047", [x, 0.362, 0], [x, 0.295, 0], 0.018, 0.012);
    m.pipe(inox, [x, 0.295, 0], [x, 0.268, 0], 0.005);
    m.pipe(graphite, [x, 0.327, -0.02], [x, 0.188, -0.033], 0.004);
    m.pipe("#893f35", [x, 0.168, 0], [x, 0.205, 0], 0.028, 0.051, 24);
    m.pipe("#919596", [x, 0.205, 0], [x, 0.207, 0], 0.046, 0.046, 24);
  }
  m.case("#b2ad96", 0.824, 0.362, 0, 0.176, 0.089, 0.092, 0.012);
  m.disc(graphite, 0.824, 0.382, 0.047, 0.061, 0.041);
  m.disc(porcelain, 0.824, 0.382, 0.069, 0.053, 0.004);
  for (let j = 0; j < 20; j++) {
    const a = 0.27 + j * 0.245;
    m.add(
      graphite,
      new THREE.BoxGeometry(0.0018, 0.009, 0.002)
        .translate(0, 0.043, 0)
        .rotateZ(a + 2.35)
        .translate(0.824, 0.382, 0.073),
    );
  }
  m.pipe(rubber, [0.824, 0.382, 0.075], [0.85, 0.401, 0.075], 0.0025);
  for (const x of [0.722, 0.926]) m.pipe(inox, [x - 0.02, 0.362, 0], [x + 0.02, 0.362, 0], 0.034, 0.034, 6);
  // Load platform with rubber mat, a compact junction box and protected cable.
  m.case(graphite, 6, 0.067, 0, 1.056, 0.118, 0.854);
  m.case(inox, 6, 0.146, 0, 1.12, 0.041, 0.927);
  m.box(rubber, 6, 0.172, 0, 0.999, 0.013, 0.831);
  for (let i = 0; i < 50; i++) m.box("#373937", 5.515 + 0.0198 * i, 0.18, 0, 0.007, 0.004, 0.822);
  for (const s of sides) for (const d of sides) m.bolt(6 + s * 0.527, 0.154, d * 0.454, 0.008);
  m.pipe(inox, [5.993, 0, -0.572], [5.993, 0.866, -0.572], 0.025);
  m.panel(5.993, 0.819, -0.446, 0.311, 0.194, 0.137);
  m.gland(6.074, 0.722, -0.507);
  m.lead(
    [
      [6.074, 0.7, -0.507],
      [6.017, 0.568, -0.528],
      [6.004, 0.212, -0.542],
      [5.986, 0.064, -0.388],
    ],
    0.007,
  );
  m.pipe("#727677", [4.686, 0, -0.327], [4.686, 2.265, -0.327], 0.03);
  m.case(inox, 4.686, 0.026, -0.327, 0.228, 0.052, 0.228);
  m.panel(4.686, 1.097, -0.186, 0.198, 0.263, 0.137);
  m.case(porcelain, 4.686, 2.046, -0.216, 0.267, 0.098, 0.373, 0.019);
  m.lead(
    [
      [4.686, 1.223, -0.282],
      [4.724, 1.445, -0.311],
      [4.72, 1.948, -0.332],
      [4.686, 2.059, -0.336],
    ],
    0.006,
  );
  return m;
}
function tracking() {
  const m = new Equipment();
  m.ball("#393b3a", 0, 0, 0, 0.105, 0.112, 0.105, 24);
  m.disc(graphite, 0, 0, 0.092, 0.059, 0.054);
  m.disc(rubber, 0, 0, 0.12, 0.049, 0.008);
  m.disc("#27343b", 0, 0, 0.124, 0.031, 0.006);
  for (let i = 0; i < 8; i++)
    m.disc("#70716d", 0.04 * Math.sin((i * Math.PI) / 4), 0.04 * Math.cos((i * Math.PI) / 4), 0.126, 0.004, 0.004);
  return m;
}
function grain() {
  const m = new Model();
  m.ball("#baa075", 0, 0, 0, 0.004, 0.0028, 0.003, 6);
  return m;
}
export function Feed() {
  return (
    <>
      <Fixed make={feedStation} />
      <Plate text="WT 01" width={0.162} at={[5.993, 0.819, -0.443]} />
      <Hens
        places={[
          [6, 0.18, -0.041],
          [5.193, 0, 0.22],
          [6.79, 0, 0.039],
          [7.314, 0, 0.264],
        ]}
      />
      <Moving
        make={tracking}
        pose={(o, _, t) => {
          o.position.set(4.686, 1.915, -0.165);
          o.rotation.set(0.61, 1.08 + 0.55 * Math.sin(t * 0.84), 0, "YXZ");
        }}
      />
      <Moving
        count={86}
        make={grain}
        pose={(o, i, t) => {
          const u = cycle(t * 2.24 + i * 0.673);
          o.position.set(-0.621 + 0.048 * Math.sin(i * 9), 0.368 - 0.264 * u * u, 0.033 * Math.cos(i * 9));
        }}
      />
    </>
  );
}
