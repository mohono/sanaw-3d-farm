import { useMemo } from "react";
import * as THREE from "three";
import { Parts } from "../kit/geo";
import { Frame, type Builders } from "../kit/scene";
import { gatherPaint, siteMaterials, type SiteFinish } from "../kit/site";
import { Boiler, buildBoiler } from "./Boiler";
import { Crew } from "./Crew";
import { Crop } from "./Crop";
import { Nursery } from "./Nursery";
import { buildFans, Fans } from "./Fans";
import { buildRoom, Room } from "./Fertigation";
import { Fog } from "./Fog";
import { house, sectionOffsets, type Block } from "./layout";
import { buildPacking, Packing } from "./Packing";
import { buildPadWall, PadWall } from "./PadWall";
import { PAINTED, paintMaterial } from "./paint";
import { Screens } from "./Screens";
import { ClimatePanel, SensorField } from "./Sensors";
import { buildHouseTrim } from "./Site";
import { buildStructure, Structure } from "./Structure";
import { Vents } from "./Vents";
import { buildWell, Well } from "./Well";

// Both wings use local coordinates, with their pad walls facing the common intake.
function build(block: Block) {
  const zone: Builders = { p: new Parts<SiteFinish>(), flat: new Parts<SiteFinish>() };
  buildStructure(zone, block);
  buildFans(zone);
  buildPadWall(zone, block.padZ - house.z0);
  buildHouseTrim(zone);
  if (!block.flip) {
    buildWell(zone);
    buildRoom(zone);
    buildBoiler(zone);
    buildPacking(zone);
  }
  const parts = zone.p.build();
  const paint = gatherPaint(parts, PAINTED);
  return { parts, paint, flat: zone.flat.build() };
}

export function Wing({ block, off }: { block: Block; off: Set<string> }) {
  const nursery = block.flip;
  // Each Frame supplies the local camera to its detail meshes as well as placing them.
  const sections = useMemo(() => sectionOffsets(block).map((offset) => {
    const sign = block.flip ? -1 : 1;
    return new THREE.Matrix4().makeScale(1, 1, sign).setPosition(0, 0, block.dz + sign * offset);
  }), [block]);
  const { parts, paint, flat } = useMemo(() => build(block), [block]);
  const sm = siteMaterials();
  return (
    <>
      <Frame matrix={sections[0]}>
        {!off.has("static") && (
          <group>
            {[...parts].map(([k, g]) => (
              <mesh key={k} geometry={g} material={sm[k]} castShadow receiveShadow />
            ))}
            <mesh geometry={paint} material={paintMaterial} castShadow receiveShadow />
            {[...flat].map(([k, g]) => (
              <mesh key={k} geometry={g} material={sm[k]} receiveShadow />
            ))}
          </group>
        )}
        {!off.has("structure") && <Structure padZ={block.padZ} />}
        {!off.has("fans") && <Fans />}
        {!nursery && !off.has("room") && <Room />}
        {!nursery && !off.has("boiler") && <Boiler />}
        {!nursery && !off.has("well") && <Well />}
        {!nursery && !off.has("panel") && <ClimatePanel />}
        {!nursery && !off.has("crew") && <Crew />}
        {!nursery && !off.has("packing") && <Packing />}
      </Frame>
      {sections.map((matrix, i) => (
        <Frame key={i} matrix={matrix}>
          {!off.has("crop") && (nursery ? <Nursery /> : <Crop />)}
          {i === sections.length - 1 && !off.has("pad") && <PadWall />}
          {!off.has("vents") && <Vents />}
          {!off.has("screens") && <Screens />}
          {!off.has("fog") && <Fog nursery={nursery} />}
          {!off.has("sensors") && <SensorField />}
        </Frame>
      ))}
    </>
  );
}
