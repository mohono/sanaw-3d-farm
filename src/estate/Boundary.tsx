import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { gate, slabM, vcyl } from "../kit/build";
import { box3, Parts } from "../kit/geo";
import { fenceMaterials, fenceStrips, fieldFence } from "../kit/fence";
import { board, nameTexture, signBoard } from "../kit/signs";
import { siteMaterials, type SiteFinish } from "../kit/site";
import { groundAt } from "../land/terrain";
import { refreshShadows } from "../perf";
import { hedgeGeometry, hedgeMaterial } from "./hedge";
import { fenceLoop, hedgeLoop, lorryGate, mainGate } from "./layout";
import { mapTexture } from "./mapBoard";
import type { Pt } from "./layout";

// The estate's edge: one fence and one hedge all the way round, and only two ways in. The main
// gate on the front edge: yellow-brick pillars with lamps on their caps, the double tube gate
// standing open, and over it a steel arch in the estate's teal carrying the farm's name; beside
// it, outside, the site map. At the back, on the farm road, the lorry gate, kept shut.

const PILLAR = 5.6; // pillar centres either side of the road
const ARCH = 6.9; // arch columns, just outside the pillars
const ARCH_Y = 6.6; // underside of the arch beam

function build() {
  const p = new Parts<SiteFinish>();
  const strips = fenceStrips();
  const { x: gx, z: gz } = mainGate;

  // the fence, open at the two gates
  const gaps: [Pt, number][] = [
    [[gx, gz], mainGate.w + 1.4],
    [[lorryGate.x, lorryGate.z], lorryGate.w],
  ];
  fieldFence(p, strips, fenceLoop, gaps);

  // the main gate: the pillars, their caps and lamps
  const gy = (x: number) => groundAt(x, gz);
  for (const s of [-1, 1]) {
    const x = gx + s * PILLAR, y = gy(x);
    p.add("concrete", slabM(x - 0.65, x + 0.65, y - 0.3, y + 0.15, gz - 0.65, gz + 0.65));
    p.add("masonry", slabM(x - 0.5, x + 0.5, y + 0.15, y + 2.7, gz - 0.5, gz + 0.5));
    p.add("concrete", slabM(x - 0.62, x + 0.62, y + 2.7, y + 2.86, gz - 0.62, gz + 0.62));
    p.add("galvDark", vcyl(x, gz, y + 2.86, y + 3.0, 0.16, 12));
    p.add("lamp", vcyl(x, gz, y + 3.0, y + 3.36, 0.13, 12));
    p.add("galvDark", vcyl(x, gz, y + 3.36, y + 3.44, 0.17, 12));
    // the arch's column, in the estate's teal
    const ax = gx + s * ARCH;
    p.add("teal", box3(ax - 0.18, ax + 0.18, gy(ax) - 0.3, gy(ax) + ARCH_Y + 0.45, gz - 0.18, gz + 0.18));
  }
  // the arch beam and the name board on it (the board's face is added apart)
  const by = gy(gx) + ARCH_Y;
  p.add("teal", box3(gx - ARCH - 0.18, gx + ARCH + 0.18, by, by + 0.45, gz - 0.2, gz + 0.2));
  const NB = { w: 11, h: 1.92, y: by + 0.45 + 0.08 + 0.96 };
  p.add("teal", box3(gx - NB.w / 2 - 0.08, gx + NB.w / 2 + 0.08, NB.y - NB.h / 2 - 0.08, NB.y + NB.h / 2 + 0.08, gz - 0.12, gz + 0.06));
  const nameFace = { geo: new THREE.PlaneGeometry(NB.w, NB.h).translate(gx, NB.y, gz + 0.065), tex: nameTexture() };
  // the gate leaves, standing open inward
  gate(p, new THREE.Vector3(gx - PILLAR + 0.55, gy(gx - PILLAR), gz), 4.5, -Math.PI / 2 - 0.35, 1.8);
  gate(p, new THREE.Vector3(gx + PILLAR - 0.55, gy(gx + PILLAR), gz), 4.5, -Math.PI / 2 + 0.35, 1.8);

  // the lorry gate on the farm road at the back: two leaves, shut
  const lx = lorryGate.x, lz = lorryGate.z, half = lorryGate.w / 2;
  gate(p, new THREE.Vector3(lx - half, groundAt(lx - half, lz), lz), half - 0.05, 0, 1.6);
  gate(p, new THREE.Vector3(lx + half, groundAt(lx + half, lz), lz), half - 0.05, Math.PI, 1.6);

  // the boards: the site map outside the main gate, facing those arriving; the lorry gate's sign facing the country road
  const boards = [
    board(p, gx - 10.5, gz + 4.2, Math.PI / 2, mapTexture(), 3.3, 2.25, 0.8),
    signBoard(p, lx - half - 3.2, lz - 2.4, -Math.PI / 2, { fa: "ورودی کامیون و ماشین‌آلات", en: "LORRY & MACHINERY GATE", faLines: ["فقط با هماهنگی دفتر انبار غله"], enLines: ["By arrangement with the grain office"] }, 2.2, 1.65, 0.8),
  ];
  return { parts: p.build(), strips, boards: [...boards, nameFace] };
}

export function Boundary() {
  const { parts, strips, boards } = useMemo(build, []);
  const hedge = useMemo(
    () =>
      hedgeGeometry(hedgeLoop, 1.85, 1.35, [
        [[mainGate.x, hedgeLoop[0][1]], mainGate.w + 4.5],
        [[lorryGate.x, hedgeLoop[2][1]], lorryGate.w + 3],
      ]),
    [],
  );
  const sm = siteMaterials();
  const fm = fenceMaterials();
  useEffect(() => refreshShadows(), []);
  return (
    <group name="estate-boundary">
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} castShadow receiveShadow />
      ))}
      {strips.woven.map((g, i) => (
        <mesh key={i} geometry={g} material={fm.woven} receiveShadow />
      ))}
      <mesh geometry={hedge} material={hedgeMaterial()} castShadow receiveShadow />
      {boards.map((b, i) => (
        <mesh key={"b" + i} geometry={b.geo}>
          <meshStandardMaterial map={b.tex} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}
