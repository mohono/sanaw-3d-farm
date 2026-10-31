import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { gate, slabM, vcyl } from "../kit/build";
import { Near } from "../kit/scene";
import { fenceMaterials, fenceStrips, securityFence } from "../kit/fence";
import { box3, Parts, tube, V } from "../kit/geo";
import { signBoard } from "../kit/signs";
import { siteMaterials, type SiteFinish } from "../kit/site";
import { rng } from "../land/Wheat";
import { groundAt } from "../land/terrain";
import { refreshShadows } from "../perf";
import { solar, type Pt } from "./layout";

// The farm's solar plant: fixed tables of panels in rows facing south, on galvanised frames, inside
// the same chain-link as everything else on the estate that must be locked. At the west end by the
// gate, the inverter station and its transformer, feeding the estate's own network at the pole
// outside the fence.

/** Tilt from level, slope length (two panels up), height of the low edge, row pitch and the aisle left clear at the west end. */
const TILT = THREE.MathUtils.degToRad(25);
const DEPTH = 4, LOW = 0.8, PITCH = 9, AISLE = 16;
const TABLES = 3, GAP = 1;
/** One tile of the panel texture: 1.13 m across, 2 m up the slope. */
const PANEL_W = 1.13;

function panelTexture() {
  const W = 128, H = 228;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#121a30";
  g.fillRect(0, 0, W, H);
  const r = rng(31), cols = 6, rows = 10, m = 4;
  const cw = (W - m * 2) / cols, ch = (H - m * 2) / rows;
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const l = 0.9 + r() * 0.2;
      g.fillStyle = `rgb(${Math.round(24 * l)},${Math.round(36 * l)},${Math.round(70 * l)})`;
      g.fillRect(m + i * cw + 0.7, m + j * ch + 0.7, cw - 1.4, ch - 1.4);
      g.fillStyle = "rgba(190,200,215,0.25)";
      for (const k of [0.33, 0.66]) g.fillRect(m + i * cw + 0.7, m + (j + k) * ch, cw - 1.4, 0.6);
    }
  g.strokeStyle = "#b9bec2";
  g.lineWidth = 4;
  g.strokeRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function build() {
  const p = new Parts<SiteFinish>(), flat = new Parts<SiteFinish>();
  const strips = fenceStrips();
  const { x0, x1, z0, z1, gateZ } = solar;

  // the fence, its gate on the service track at the west side, leaves open inward
  const loop: Pt[] = [[x0, gateZ], [x0, z1], [x1, z1], [x1, z0], [x0, z0], [x0, gateZ]];
  securityFence(p, strips, loop, [[[x0, gateZ], 6.4]]);
  const gh = groundAt(x0, gateZ);
  gate(p, V(x0, gh, gateZ - 3.2), 3, 0.25, 1.8);
  gate(p, V(x0, gh, gateZ + 3.2), 3, -0.25, 1.8);

  // the tables
  const faces: THREE.BufferGeometry[] = [];
  const span = x1 - x0 - AISLE - 4, L = (span - GAP * (TABLES - 1)) / TABLES;
  const rise = Math.sin(TILT) * DEPTH, run = Math.cos(TILT) * DEPTH;
  for (let zr = z0 + 7; zr <= z1 - 5; zr += PITCH)
    for (let t = 0; t < TABLES; t++) {
      const a = x0 + AISLE + t * (L + GAP), cx = a + L / 2;
      const y = groundAt(cx, zr), mid = y + LOW + rise / 2;
      // the panels' face, tilted toward +z, and the frame behind it
      const face = new THREE.PlaneGeometry(L, DEPTH);
      const uv = face.getAttribute("uv");
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * L) / PANEL_W, uv.getY(i) * 2);
      faces.push(face.rotateX(TILT - Math.PI / 2).translate(cx, mid + 0.025, zr));
      p.add("galvDark", new THREE.BoxGeometry(L, 0.04, DEPTH).rotateX(TILT).translate(cx, mid, zr));
      // the posts: a low one in front and a tall one behind, every few metres, with a rail along each
      const n = Math.max(2, Math.round(L / 5));
      for (let k = 0; k <= n; k++) {
        const x = a + 0.4 + ((L - 0.8) * k) / n;
        p.add("galv", vcyl(x, zr + run / 2 - 0.25, y - 0.2, y + LOW + 0.1, 0.045, 6));
        p.add("galv", vcyl(x, zr - run / 2 + 0.25, y - 0.2, y + LOW + rise - 0.1, 0.045, 6));
      }
    }

  // the inverter station at the west end: a concrete pad, the white housing, the transformer with its cooling fins
  const sx = x0 + 3, sz = 192, g = groundAt(sx + 5, sz + 2), y = g + 0.2;
  flat.add("concrete", slabM(sx - 0.8, sx + 11.2, g - 0.3, y, sz - 0.8, sz + 4.4));
  p.add("white", box3(sx, sx + 7, y, y + 2.6, sz, sz + 3.6));
  for (let k = 0; k < 3; k++) p.add("galvDark", box3(sx + 0.6 + k * 2.2, sx + 2.2 + k * 2.2, y + 0.6, y + 2.1, sz + 3.6, sz + 3.64));
  p.add("galvDark", box3(sx + 7.8, sx + 10.4, y, y + 1.7, sz + 0.5, sz + 3));
  for (let k = 0; k < 7; k++) p.add("galv", box3(sx + 7.9 + k * 0.38, sx + 7.96 + k * 0.38, y + 0.15, y + 1.5, sz + 3, sz + 3.22));
  // the service cable up to the transformer pole outside the fence
  p.add("dark", tube(V(x0 - 2, groundAt(x0 - 2, 198) + 6.4, 198), V(sx + 0.3, y + 2.6, sz + 3.2), 0.025, 6));

  const boards = [
    signBoard(p, x0 - 1.6, gateZ + 5.6, Math.PI, { fa: "نیروگاه خورشیدی مزرعه", en: "FARM SOLAR PLANT", faLines: ["خطر برق‌گرفتگی", "ورود فقط افراد مجاز"], enLines: ["Danger: electricity", "Authorised staff only"] }, 2.2, 1.65, 0.8),
  ];
  return { parts: p.build(), flat: flat.build(), strips, faces: mergeGeometries(faces), boards };
}

export function Solar() {
  const { parts, flat, strips, faces, boards } = useMemo(build, []);
  const sm = siteMaterials();
  const fm = fenceMaterials();
  const glass = useMemo(() => new THREE.MeshPhysicalMaterial({ map: panelTexture(), roughness: 0.2, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.15 }), []);
  useEffect(() => refreshShadows(), []);
  return (
    <group name="estate-solar">
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} castShadow receiveShadow />
      ))}
      {[...flat].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} receiveShadow />
      ))}
      <mesh geometry={faces} material={glass} receiveShadow />
      {strips.chain.map((g, i) => (
        <mesh key={i} geometry={g} material={fm.chain} />
      ))}
      <Near rect={solar} r={120}>
        {boards.map((b, i) => (
          <mesh key={i} geometry={b.geo}>
            <meshStandardMaterial map={b.tex} roughness={0.6} />
          </mesh>
        ))}
      </Near>
    </group>
  );
}
