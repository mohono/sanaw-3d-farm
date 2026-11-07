import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Parts } from "../kit/geo";
import { gatherPaint, siteMaterials, type SiteFinish } from "../kit/site";
import { SecondGreenhouse } from "./Blocks";
import { PAINTED, paintMaterial } from "./paint";
import { refreshShadows, type Tier } from "../perf";
import { buildBoiler, Boiler, co2Puffs, plumePuffs } from "./Boiler";
import { GATE, gh, jumpClimate, stepClimate } from "./climate";
import { Crew } from "./Crew";
import { Crop } from "./Crop";
import { buildFans, Fans, hazePuffs } from "./Fans";
import { buildRoom, Room } from "./Fertigation";
import { Fog, fogPuffs } from "./Fog";
import type { Builders } from "../kit/scene";
import { blocks, blockZ, zoneRange } from "./layout";
import { buildPacking, Packing } from "./Packing";
import { buildPadWall, PadWall } from "./PadWall";
import { Screens } from "./Screens";
import { ClimatePanel, SensorField } from "./Sensors";
import { buildSite, Site } from "./Site";
import { Sprites } from "./Sprites";
import { buildStructure, Structure } from "./Structure";
import { Vents } from "./Vents";
import { buildWell, Well, wellPuffs } from "./Well";

// The greenhouse zone: the first greenhouse here, one part per system, each its own file; its
// mirror image across the cross road in SecondGreenhouse. Everything that stands still is gathered
// and merged by finish, so all the buildings together are about a dozen draw calls; what moves or
// only shows up close stays with its own system.

/** Dev only: leave parts out by name for A/B timing, e.g. `?ghoff=crop,fog`. */
const OFF = new Set(import.meta.env.DEV ? (new URLSearchParams(location.search).get("ghoff")?.split(",") ?? []) : []);


function statics() {
  const b: Builders = { p: new Parts<SiteFinish>(), flat: new Parts<SiteFinish>() };
  buildStructure(b);
  buildFans(b);
  buildPadWall(b);
  buildWell(b);
  buildRoom(b);
  buildBoiler(b);
  buildPacking(b);
  const site = buildSite(b);
  const parts = b.p.build();
  const paint = gatherPaint(parts, PAINTED);
  return { parts, paint, flat: b.flat.build(), site };
}

function Climate() {
  useFrame((_, delta) => stepClimate(Math.min(delta, 0.1), zoneRange));
  return null;
}

if (import.meta.env.DEV)
  Object.assign(window, {
    __vf_gh: {
      gh,
      /** Go to climate block n (even: west cooling, odd: east cooling), tau seconds in. */
      jump: (block: number, tau: number) => jumpClimate(block, tau, zoneRange),
    },
  });

export function Greenhouse({ tier }: { tier: Tier }) {
  const low = tier === "low";
  const { parts, paint, flat, site } = useMemo(statics, []);
  const sm = siteMaterials();
  // (chosen once: rebuilding on a tier change would restart every puff)
  const puffs = useMemo(() => {
    const first = [...fogPuffs(low), ...hazePuffs(low), ...plumePuffs(low), ...co2Puffs(low), ...wellPuffs(low)];
    // and the second greenhouse's, its mirror image
    const b = blocks[1];
    // (the nursery's fog lines are its mist lines, low over the benches, switched on their own)
    const mistOf: Record<number, number> = { [GATE.fog0]: GATE.mist0, [GATE.fog1]: GATE.mist1 };
    const second = first.map((p) => {
      const mist = p.gate in mistOf;
      return { ...p, o: [p.o[0], mist ? p.o[1] - 2.9 : p.o[1], blockZ(b, p.o[2])] as [number, number, number], v: [p.v[0], p.v[1], -p.v[2]] as [number, number, number], gate: mistOf[p.gate] ?? p.gate, ...(mist ? { s0: 0.7, s1: 2.4, life: 3.5 } : {}) };
    });
    return [...first, ...second];
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => refreshShadows(), []);

  const systems: [string, React.ReactNode][] = [
    ["structure", <Structure />],
    ["crop", <Crop />],
    ["fans", <Fans />],
    ["pad", <PadWall />],
    ["vents", <Vents />],
    ["screens", <Screens />],
    ["fog", <Fog />],
    ["well", <Well />],
    ["room", <Room />],
    ["boiler", <Boiler />],
    ["sensors", <SensorField />],
    ["panel", <ClimatePanel />],
    ["packing", <Packing />],
    ["crew", <Crew />],
    ["sprites", <Sprites puffs={puffs} />],
    ["second", <SecondGreenhouse />],
  ];
  return (
    <group name="greenhouse">
      <Climate />
      {!OFF.has("static") && (
        <group>
          {[...parts].map(([k, g]) => (
            <mesh key={k} geometry={g} material={sm[k]} castShadow receiveShadow />
          ))}
          <mesh geometry={paint} material={paintMaterial} castShadow receiveShadow />
          {[...flat].map(([k, g]) => (
            <mesh key={k} geometry={g} material={sm[k]} receiveShadow />
          ))}
          <Site strips={site.strips} boards={site.boards} />
        </group>
      )}
      {systems.map(([k, el]) => !OFF.has(k) && <group key={k}>{el}</group>)}
    </group>
  );
}
