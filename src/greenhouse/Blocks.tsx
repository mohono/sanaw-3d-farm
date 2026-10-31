import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { gate } from "../kit/build";
import { fenceMaterials, fenceStrips, securityFence } from "../kit/fence";
import { lampPost } from "../kit/furniture";
import { Parts, V, type Pt } from "../kit/geo";
import { Frame, Near, type Builders } from "../kit/scene";
import { signBoard, type SignText } from "../kit/signs";
import { gatherPaint, siteMaterials, type SiteFinish } from "../kit/site";
import { Boiler, buildBoiler } from "./Boiler";
import { Crew } from "./Crew";
import { Crop } from "./Crop";
import { buildFans, Fans } from "./Fans";
import { buildRoom, Room } from "./Fertigation";
import { Fog } from "./Fog";
import { blocks, blockZ, frontFence as F, frontLot, house } from "./layout";
import { buildPacking, Packing } from "./Packing";
import { buildPadWall, PadWall } from "./PadWall";
import { PAINTED, paintMaterial } from "./paint";
import { Screens } from "./Screens";
import { SensorField } from "./Sensors";
import { buildHouseTrim, lampSpots, SIGNS } from "./Site";
import { buildStructure, Structure } from "./Structure";
import { Vents } from "./Vents";
import { buildWell, Well } from "./Well";

// The second greenhouse: the whole of the first, mirrored across the cross road, so the two stand
// face to face with their fans and service yards on the road between them. Its house, its packing
// hall, fertigation room, tanks, well and boiler, and its crew and tugs at work, are the first's own
// systems drawn again in a mirrored frame; both run on the one climate controller.

const B = blocks[1];
const MIRROR = new THREE.Matrix4().makeScale(1, 1, -1).setPosition(0, 0, B.dz);

/** A merged geometry mirrored: its corners swap order so its faces still face outward. */
function mirrored(geo: THREE.BufferGeometry) {
  const g = geo.clone().applyMatrix4(MIRROR);
  for (const a of Object.values(g.attributes)) {
    const n = a.itemSize, arr = a.array as Float32Array;
    for (let i = 0; i + 2 < a.count; i += 3)
      for (let k = 0; k < n; k++) {
        const p = (i + 1) * n + k, q = (i + 2) * n + k, t = arr[p];
        arr[p] = arr[q];
        arr[q] = t;
      }
  }
  return g;
}

const DIGITS = "۰۱۲۳۴۵۶۷۸۹";

function build() {
  // everything that stands still in the first greenhouse's zone, mirrored
  const zone: Builders = { p: new Parts<SiteFinish>(), flat: new Parts<SiteFinish>() };
  buildStructure(zone);
  buildFans(zone);
  buildPadWall(zone);
  buildHouseTrim(zone);
  buildWell(zone);
  buildRoom(zone);
  buildBoiler(zone);
  buildPacking(zone);
  const parts = new Map([...zone.p.build()].map(([k, g]) => [k, mirrored(g)] as const));
  const flat = new Map([...zone.flat.build()].map(([k, g]) => [k, mirrored(g)] as const));

  // its lot's fence, gate, lamps and signs, built where they stand (so the writing reads the right way)
  const site = new Parts<SiteFinish>();
  const strips = fenceStrips();
  const line: Pt[] = [[F.gate, F.z0], [F.x1, F.z0], [F.x1, F.z1], [F.x0, F.z1], [F.x0, F.z0], [F.gate, F.z0]];
  securityFence(site, strips, line, [[[F.gate, F.z0], F.gateWidth]]);
  const Y = house.y, half = F.gateWidth / 2;
  gate(site, V(F.gate - half, Y, F.z0), 5.2, Math.PI / 2 + 0.1, 1.8);
  gate(site, V(F.gate + half, Y, F.z0), 5.2, Math.PI / 2 - 0.1, 1.8);
  for (const [x, z] of lampSpots) lampPost(site, x, blockZ(B, z), Y, -1);
  const boards = SIGNS.map((s) => {
    // the first greenhouse's two house numbers become this one's
    const n = s.t.en.match(/^HOUSE (\d)/);
    const t: SignText = n ? { ...s.t, fa: s.t.fa.replace(/[۰-۹]/, DIGITS[+n[1] + 2]), en: s.t.en.replace(/\d/, String(+n[1] + 2)) } : s.t;
    return signBoard(site, s.at[0], blockZ(B, s.at[1]), -s.facing, t, s.w, s.h, s.low);
  });
  for (const [k, g] of site.build()) parts.set(k, parts.has(k) ? mergeGeometries([parts.get(k)!, g]) : g);
  const paint = gatherPaint(parts, PAINTED);
  return { parts, paint, flat, chain: strips.chain, boards };
}

export function SecondGreenhouse() {
  const { parts, paint, flat, chain, boards } = useMemo(build, []);
  const sm = siteMaterials();
  return (
    <group name="gh-second">
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} castShadow receiveShadow />
      ))}
      <mesh geometry={paint} material={paintMaterial} castShadow receiveShadow />
      {[...flat].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} receiveShadow />
      ))}
      {chain.map((g, i) => (
        <mesh key={i} geometry={g} material={fenceMaterials().chain} />
      ))}
      <Frame matrix={MIRROR}>
        <Structure />
        <Crop />
        <Fans />
        <PadWall />
        <Vents />
        <Screens />
        <Fog />
        <SensorField />
        <Well />
        <Room />
        <Boiler />
        <Packing />
        <Crew />
      </Frame>
      <Near rect={frontLot} r={110}>
        {boards.map((b, i) => (
          <mesh key={i} geometry={b.geo}>
            <meshStandardMaterial map={b.tex} roughness={0.6} />
          </mesh>
        ))}
      </Near>
    </group>
  );
}
