import { useMemo } from "react";
import * as THREE from "three";
import { beamGeometry, beamMaterial } from "../kit/glow";
import { Meter } from "../tour/Meter";
import { egg } from "./Hatchery";
import { hen } from "./hen";
import { amber, blue, cycle, dark, Fixed, Model, Moving, ramp, red, sides, steel, teal, white, type XYZ } from "./Workshop";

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
function inspection() {
  const m = new Model();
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
    for (const side of sides) m.box("#bf5241", x + 0.25 + side * 0.19, 1.389, -0.141, 0.088, 0.477, 0.026);
    for (let j = 0; j < 20; j++)
      m.add(
        "#f6cb66",
        new THREE.BoxGeometry(0.124, 0.016, 0.028)
          .rotateY(j)
          .translate(x + 0.25 + 0.14 * Math.sin(j), 0.922, -0.412 + 0.168 * Math.cos(j * 2.7)),
      );
  }
  m.box(teal, -0.36, 1.282, 0, 0.341, 0.096, 0.45);
  m.pipe(dark, [-0.36, 1.244, 0], [-0.36, 1.13, 0], 0.065);
  m.pipe(blue, [-0.36, 1.13, 0], [-0.36, 1.12, 0], 0.052);
  m.mount(0.345, 1.339, -0.264, 0.795);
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
  const beam = useMemo(() => beamMaterial("#3ceaff", 0.8), []);
  const cone = useMemo(() => beamGeometry(0.332, 0.042, 0.103).rotateZ(-Math.PI / 2), []);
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
      <Meter
        position={[0.345, 1.339, -0.264]}
        title={["درجه‌بندی", "Optical grader"]}
        width={0.795}
        rows={(t) => [cycle((t * 1.25 - 8) / 4) < 0.24 ? "CRACK   →   B" : "GRADE A · 62 g", "DAY  18 / 900   2%"]}
      />
      <mesh geometry={cone} material={beam} position={[-0.36, 1.121, 0]} />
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
  const m = new Model();
  m.box(dark, 0, 5.8, 1.667, 0.39, 5.55, 0.084);
  m.box(amber, 0, 5.238, 1.72, 0.24, 4.196, 0.036);
  for (let i = 0; i <= 19; i++) m.box(white, 0.089, 3.27 + i * 0.274, 1.752, i % 5 ? 0.104 : 0.231, 0.022, 0.021);
  m.pipe(steel, [0, 8.52, 1.74], [0, 8.52, 1.19], 0.06);
  m.pipe(teal, [0, 8.61, 1.74], [0, 8.38, 1.74], 0.141);
  m.mount(1.05, 5.826, 1.586, 1.56);
  return m;
}
export function SiloGauge() {
  return (
    <>
      <Fixed make={silo} />
      <Meter position={[1.05, 5.826, 1.586]} title={["سطح دان", "Silo distance"]} rows={["1.32 m", "FEED    76%"]} width={1.56} />
      <Moving
        make={() => {
          const m = new Model();
          m.add("#62d9f9", new THREE.TorusGeometry(0.166, 0.014, 5, 20).rotateX(Math.PI / 2));
          return m;
        }}
        count={3}
        pose={(o, i, t) => {
          const u = cycle(t + i / 3);
          o.position.set(0, 8.38 - u * 1.03, 1.843);
          o.scale.setScalar(0.38 + 0.55 * u);
        }}
      />
    </>
  );
}
function feedStation() {
  const m = new Model();
  m.pipe(teal, [-0.621, 0.52, 0], [-0.621, 1.162, 0], 0.082, 0.302, 20);
  m.pipe(steel, [-0.621, 1.16, 0], [-0.621, 1.19, 0], 0.316);
  m.pipe(red, [-0.621, 0.03, 0], [-0.621, 0.113, 0], 0.358, 0.417, 24);
  m.ball("#e6aa43", -0.621, 0.118, 0, 0.381, 0.052, 0.381, 18);
  m.pipe(blue, [0.443, 0.686, 0], [1.297, 0.686, 0], 0.045);
  for (const x of [-0.621, 0.824]) {
    m.pipe(steel, [x, 0, -0.393], [x, 1.133, -0.393], 0.026);
    m.pipe(steel, [x, 0.687, -0.405], [x, 0.687, 0], 0.029);
  }
  for (const x of [0.448, 1.259]) {
    m.pipe(red, [x, 0.682, 0], [x, 0.375, 0], 0.034);
    m.pipe(blue, [x, 0.022, 0], [x, 0.103, 0], 0.188, 0.221);
    m.pipe("#76d2ed", [x, 0.103, 0], [x, 0.111, 0], 0.203);
  }
  m.disc(steel, 0.824, 0.686, 0, 0.146, 0.168);
  m.disc(dark, 0.824, 0.686, 0.093, 0.119, 0.021);
  m.mount(0.825, 1.199, -0.304, 0.798);
  m.mount(5.996, 0.824, -0.577, 0.953);
  m.box(teal, 6, 0.067, 0, 1.056, 0.118, 0.854);
  m.box(steel, 6, 0.146, 0, 1.12, 0.041, 0.927);
  m.box(dark, 6, 0.172, 0, 0.999, 0.013, 0.831);
  for (const s of sides) for (let i = 0; i < 6; i++) m.box(amber, 6 + s * 0.522, 0.171, -0.39 + 0.154 * i, 0.049, 0.015, 0.076);
  m.pipe(dark, [4.686, 0, -0.327], [4.686, 2.33, -0.327], 0.044);
  m.mount(4.686, 1.13, -0.246, 0.915);
  m.box(white, 4.686, 2.046, -0.325, 0.341, 0.132, 0.426);
  m.mount(7.538, 0.796, 0, 1.042);
  return m;
}
function tracking() {
  const m = new Model();
  m.ball(dark, 0, 0, 0, 0.14, 0.132, 0.14);
  m.disc(steel, 0, 0, 0.101, 0.092, 0.084);
  m.disc(blue, 0, 0, 0.147, 0.066, 0.016);
  m.disc(red, 0.082, 0.068, 0.09, 0.014, 0.032);
  return m;
}
export function Feed() {
  return (
    <>
      <Fixed make={feedStation} />
      <Hens
        places={[
          [-0.729, 0, -0.597],
          [0.22, 0, -0.351],
          [1.402, 0, -0.455],
          [6, 0.18, -0.041],
          [5.193, 0, 0.22],
          [6.79, 0, 0.039],
          [7.314, 0, 0.264],
        ]}
      />
      <Meter
        position={[0.825, 1.199, -0.304]}
        width={0.798}
        title={["دبی آب", "Water line"]}
        rows={(t) => [(1.7 + 0.22 * Math.sin(t)).toFixed(2) + " L/min", "VALVE  ON"]}
      />
      <Meter position={[5.996, 0.824, -0.577]} width={0.953} title={["توزین خودکار", "Flock scale"]} rows={["1.50 kg", "CV 8%   σ 0.12"]} />
      <Meter position={[4.686, 1.13, -0.246]} width={0.915} title={["توزیع گله", "Bird tracking"]} rows={["ZONE 2", "CAM 02   REC"]} />
      <Meter position={[7.538, 0.796, 0]} width={1.042} title={["رشد و تلفات", "Feed conversion"]} rows={["1,600 / 1,000", "FCR 1.60   † 0"]} />
      <Moving
        make={tracking}
        pose={(o, _, t) => {
          o.position.set(4.686, 1.909, -0.324);
          o.rotation.set(0.61, 1.08 + 0.55 * Math.sin(t * 0.84), 0, "YXZ");
        }}
      />
      <Moving
        count={48}
        make={() => {
          const m = new Model();
          m.ball(amber, 0, 0, 0, 0.015, 0.011, 0.014, 6);
          return m;
        }}
        pose={(o, i, t) => {
          const u = cycle(t * 2.24 + i * 0.673);
          o.position.set(-0.621 + 0.069 * Math.sin(i * 9), 0.526 - 0.388 * u * u, 0.058 * Math.cos(i * 9));
        }}
      />
      <Moving
        count={10}
        make={() => {
          const m = new Model();
          m.ball("#50caff", 0, 0, 0, 0.014, 0.028, 0.014);
          return m;
        }}
        pose={(o, i, t) => o.position.set(i % 2 ? 0.448 : 1.259, 0.38 - 0.27 * cycle(i * 0.1 + t * 2.41) ** 2, 0)}
      />
      <Moving
        make={() => {
          const m = new Model();
          for (let j = 0; j < 5; j++)
            m.add("#77cfe7", new THREE.BoxGeometry(0.034, 0.083, 0.01).translate(0, 0.054, 0).rotateZ(j * Math.PI * 0.4));
          return m;
        }}
        pose={(o, _, t) => {
          o.position.set(0.824, 0.686, 0.11);
          o.rotation.z = 6 * t;
        }}
      />
    </>
  );
}
