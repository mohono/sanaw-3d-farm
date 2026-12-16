import {storyOn} from "../story/now";
import { heating } from "../tour/instruments";
import { hash2 } from "../kit/scene";
import { Fixed, Moving, sides } from "./Workshop";
import { Equipment, graphite, inox, Plate, porcelain, rubber, Timber } from "./Equipment";

const pine = "#c99f70",
  shade = "#714f32";
function boxes(open: boolean) {
  const m = new Equipment();
  m.case("#927348", 0, 0.283, 0.06, 0.612, 0.046, 0.8);
  for (let i = 0; i < 3; i++) {
    const y = 0.462 + i * 0.235;
    const c = i === 1 ? "#c8af86" : open ? "#95aba4" : "#e7d2ab";
    m.box(shade, 0, y - 0.12, 0, 0.54, 0.014, 0.63);
    for (const side of sides) {
      m.case(c, 0, y, side * 0.313, 0.565, 0.228, 0.034);
      m.case(c, side * 0.266, y, 0, 0.032, 0.228, 0.593);
      for (let j = 0; j < 5; j++) {
        m.box("#ad8d65", side * 0.267, y - 0.089 + j * 0.044, 0.3303, 0.031, 0.022, 0.001);
      }
    }
    // Rebated handhold with a rain lip.
    m.case(shade, 0, y + 0.031, 0.332, 0.164, 0.03, 0.004);
    m.case("#443323", 0, y + 0.038, 0.334, 0.152, 0.014, 0.004);
    m.case(c, 0, y + 0.052, 0.343, 0.193, 0.018, 0.03);
  }
  if (open) {
    for (let i = -6; i <= 6; i++) {
      const x = i * 0.037;
      m.box(i % 3 ? pine : "#b78950", x, 1.052, 0, 0.031, 0.019, 0.604);
      m.box(shade, x, 1.033, 0, 0.027, 0.02, 0.577);
    }
    for (const s of sides) m.box("#806143", s * 0.251, 0.13, 0, 0.058, 0.26, 0.56);
  }
  return m;
}
const inspectionBody = () => boxes(true),
  monitoredBody = () => boxes(false);
function fittings() {
  const m = new Equipment();
  m.box(rubber, 0, 0.325, 0, 0.535, 0.038, 0.609);
  for (const s of sides) {
    for (let j = 0; j < 3; j++) {
      const y = 0.462 + j * 0.235;
      for (const h of [-0.08, 0, 0.08]) m.disc("#635747", s * 0.267, y + h, 0.332, 0.0027, 0.002);
      m.disc("#746652", 0.082 * s, y + 0.052, 0.359, 0.003, 0.003);
    }
    m.box("#89785a", s * 0.214, 0.325, 0.314, 0.133, 0.037, 0.035);
  }
  return m;
}
function station() {
  const m = fittings();
  // Folded metal lid, a shielded external sensor and a lead into the brood chamber.
  m.case("#888983", 0, 1.065, 0, 0.606, 0.037, 0.708);
  m.case(inox, 0, 1.111, 0, 0.637, 0.07, 0.738, 0.006);
  m.box("#6e716c", 0, 1.086, 0.371, 0.639, 0.004, 0.004);
  for (const x of [-0.29, -0.16, 0.16, 0.29]) m.bolt(x, 1.1, 0.37);
  for (let j = 0; j < 6; j++) {
    const y = 0.917 + j * 0.014;
    m.pipe(porcelain, [0.199, y, 0.377], [0.199, y + 0.009, 0.377], 0.04, 0.031, 28);
  }
  m.pipe(graphite, [0.199, 0.902, 0.377], [0.199, 1.048, 0.377], 0.012);
  m.lead([
    [0.199, 0.904, 0.377],
    [0.207, 0.867, 0.356],
    [0.265, 0.847, 0.34],
    [0.263, 0.746, 0.34],
    [0.24, 0.683, 0.34],
  ]);
  // Heater junction box, cable glands and small status indicators.
  m.panel(0.178, 0.594, 0.402, 0.163, 0.186, 0.072);
  for (const x of [0.13, 0.177, 0.224]) m.gland(x, 0.501, 0.366);
  m.case("#515a55", 0.178, 0.627, 0.404, 0.114, 0.041, 0.004);
  for (const x of [0.142, 0.178, 0.214]) m.disc(x === 0.142 ? "#728b60" : "#313631", x, 0.627, 0.408, 0.005, 0.004);
  m.lead([
    [0.13, 0.478, 0.366],
    [0.119, 0.418, 0.367],
    [0.05, 0.405, 0.355],
    [0.006, 0.4, 0.325],
  ]);
  m.lead([
    [0.177, 0.478, 0.366],
    [0.168, 0.425, 0.371],
    [0.216, 0.382, 0.37],
    [0.218, 0.329, 0.36],
    [0.266, 0.326, 0.325],
  ]);
  m.lead([
    [0.224, 0.478, 0.366],
    [0.242, 0.436, 0.364],
    [0.303, 0.412, 0.342],
    [0.315, 0.264, 0.296],
    [0.275, 0.183, 0.29],
  ]);
  // Low-profile entry sensor. Narrow channels above the landing board.
  m.case("#414744", 0, 0.329, 0.35, 0.317, 0.014, 0.071);
  for (let i = -12; i <= 12; i++) m.box("#363932", i * 0.012, 0.314, 0.35, 0.002, 0.017, 0.067);
  for (const x of [-0.15, 0.15]) m.bolt(x, 0.329, 0.386, 0.0025);
  // Contact vibration sensor and acoustic port on the lower super.
  m.disc("#555b57", -0.202, 0.483, 0.336, 0.032, 0.01);
  m.disc(inox, -0.202, 0.483, 0.346, 0.023, 0.014);
  m.disc(graphite, -0.202, 0.483, 0.355, 0.017, 0.006);
  for (let i = -2; i <= 2; i++) m.box("#7f837c", -0.202, 0.483 + 0.005 * i, 0.359, 0.021, 0.0012, 0.001);
  m.lead([
    [-0.202, 0.463, 0.348],
    [-0.194, 0.419, 0.348],
    [-0.106, 0.394, 0.337],
    [0, 0.4, 0.342],
  ]);
  // Weigh frame with four compression cells and threaded levelling feet.
  for (const s of sides) {
    m.case("#696f6c", 0, 0.102, s * 0.259, 0.606, 0.041, 0.049);
    m.case(inox, s * 0.256, 0.24, 0, 0.055, 0.04, 0.68);
    for (const d of sides) {
      const x = s * 0.256,
        z = d * 0.259;
      m.pipe(graphite, [x, 0, z], [x, 0.026, z], 0.05, 0.044, 20);
      m.pipe(inox, [x, 0.025, z], [x, 0.084, z], 0.012);
      m.pipe("#727974", [x, 0.062, z], [x, 0.081, z], 0.024, 0.024, 6);
      m.pipe("#9b9d98", [x, 0.122, z], [x, 0.218, z], 0.031, 0.031, 24);
      m.pipe(graphite, [x, 0.15, z], [x, 0.193, z], 0.033, 0.033, 24);
      for (let j = 0; j < 5; j++) m.pipe("#535b59", [x, 0.153 + j * 0.008, z], [x, 0.156 + j * 0.008, z], 0.035, 0.035, 24);
    }
    m.case(graphite, s * 0.256, 0.108, 0, 0.044, 0.032, 0.56);
    m.bolt(s * 0.256, 0.099, 0.285, 0.008);
  }
  return m;
}
function inspection() {
  const m = fittings();
  for (let i = -6; i <= 6; i++)
    for (const s of sides) m.pipe("#847760", [i * 0.037, 1.06, s * 0.286], [i * 0.037, 1.062, s * 0.286], 0.0018);
  // Stainless hive tool resting across the frame ends.
  m.box("#9e9c91", -0.061, 1.065, 0.228, 0.243, 0.005, 0.025);
  m.box("#7b4734", -0.135, 1.069, 0.228, 0.091, 0.005, 0.027);
  m.box("#888780", -0.184, 1.079, 0.228, 0.005, 0.03, 0.025);
  return m;
}

function worker() {
  const m = new Equipment();
  m.ball("#3a281b", -0.003, 0, 0, 0.0045, 0.0021, 0.002, 8);
  for (let j = 0; j < 3; j++)
    m.ball("#946435", -0.001 - j * 0.00165, 0, 0, 0.00048, 0.00218 - j * 0.00011, 0.0021 - j * 0.00011, 7);
  m.ball("#69502d", 0.0026, 0.0004, 0, 0.0027, 0.0024, 0.0023, 8);
  m.ball("#251e17", 0.0059, 0, 0, 0.0016, 0.00165, 0.0016, 7);
  for (const s of sides) {
    m.ball("#a49774", -0.001, 0.002, s * 0.0017, 0.0049, 0.00028, 0.00136, 6);
    for (let j = 0; j < 3; j++)
      m.pipe("#372012", [j * 0.0015, 0, 0.001 * s], [j * 0.002 - 0.002, -0.0026, 0.0032 * s], 0.00025, 0.00011, 4);
  }
  return m;
}

export function HiveStations({ x, y, z }: { x: number; y: number; z: number }) {
  return (
    <>
      <group position={[x + 1.65, y, z]}>
        <Timber make={monitoredBody} />
        <Fixed make={station} />
        <Plate at={[-0.16, 0.93, 0.332]} width={0.125} text="H136" />
        <Plate at={[0.178, 0.561, 0.404]} width={0.088} text="HEAT" />
        <Moving
          make={() => {
            const m = new Equipment();
            m.disc("#d39243", 0, 0, 0, 0.004, 0.002);
            return m;
          }}
          pose={(o, _, t) => {
            o.position.set(0.214, 0.627, 0.411);
            o.scale.setScalar((storyOn("hive.heat")??heating(t)) ? 1 : 0);
          }}
        />
        <Moving
          make={worker}
          count={26}
          pose={(o, i, t) => {
            const a = t * (1.6 + hash2(i, 4)) + i * 2.39,
              u = (1 - Math.cos(a)) * 0.5;
            o.position.set(
              ((i % 19) - 9) * 0.012 + 0.17 * u * Math.cos(i * 8 + a),
              0.309 + 0.327 * u * u,
              0.362 + (0.49 + hash2(i, 1) * 0.52) * u,
            );
            o.rotation.set(0, Math.sin(a) > 0 ? -1.57 : 1.57, Math.sin(a) * 0.32);
          }}
        />
      </group>
      <group position={[x, y, z]}>
        <Timber make={inspectionBody} />
        <Fixed make={inspection} />
        <Plate at={[-0.16, 0.93, 0.332]} width={0.125} text="H135" />
        <Moving
          make={worker}
          count={81}
          pose={(o, i, t) => {
            const a = t * 0.66 + i * 2.4;
            o.position.set(((i % 13) - 6) * 0.037 + 0.009 * Math.sin(a), 1.064, 0.452 * (hash2(i, 3) - 0.5) + 0.043 * Math.cos(a));
            o.rotation.y = Math.atan2(0.043 * Math.sin(a), 0.009 * Math.cos(a));
          }}
        />
      </group>
    </>
  );
}
