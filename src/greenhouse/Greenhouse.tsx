import {demonstration} from "../story/now";
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { refreshShadows, type Tier } from "../perf";
import { Wing } from "./Blocks";
import { co2Puffs, plumePuffs } from "./Boiler";
import { GATE, gh, jumpClimate, stepClimate } from "./climate";
import { hazePuffs } from "./Fans";
import { fogPuffs } from "./Fog";
import { blocks, blockZ, fogHeight, mistHeight, sectionOffsets, zoneRange } from "./layout";
import { Site } from "./Site";
import { Sprites, type Puff } from "./Sprites";
import { Shell } from "./Structure";
import { wellPuffs } from "./Well";

/** Dev only: leave parts out by name for A/B timing, e.g. `?ghoff=crop,fog`. */
const OFF = new Set<string>(import.meta.env.DEV ? (new URLSearchParams(location.search).get("ghoff")?.split(",") ?? []) : []);

function Climate() {
  useFrame((_, delta) => !demonstration.paused && stepClimate(Math.min(delta, 0.1), zoneRange));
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
  // The particle shader expects world coordinates, even inside a transformed wing.
  const puffs = useMemo(() => {
    const fog = fogPuffs(low);
    const mistOf: Record<number, number> = { [GATE.fog0]: GATE.mist0, [GATE.fog1]: GATE.mist1 };
    return blocks.flatMap((b) => {
      if (b.flip && OFF.has("second")) return [];
      const sources = [...hazePuffs(low)];
      if (!b.flip) sources.push(...plumePuffs(low), ...co2Puffs(low), ...wellPuffs(low));
      for (const offset of sectionOffsets(b))
        for (const p of fog) sources.push({ ...p, o: [p.o[0], p.o[1], p.o[2] + offset] });
      return sources.map((p): Puff => {
        const mist = b.flip && p.gate in mistOf;
        return {
          ...p,
          o: [p.o[0], mist ? p.o[1] + mistHeight - fogHeight : p.o[1], blockZ(b, p.o[2])],
          v: [p.v[0], p.v[1], b.flip ? -p.v[2] : p.v[2]],
          ...(mist ? { gate: mistOf[p.gate], s0: 0.7, s1: 2.4, life: 3.5 } : {}),
        };
      });
    });
  }, [low]);
  useEffect(() => refreshShadows(), []);

  return (
    <group name="greenhouse">
      <Climate />
      {!OFF.has("static") && <Site />}
      {!OFF.has("structure") && <Shell />}
      {blocks.map((block) => block.flip && OFF.has("second") ? null : (
        <group key={block.name} name={block.flip ? "gh-second" : "gh-production"}>
          <Wing block={block} off={OFF} />
        </group>
      ))}
      {!OFF.has("sprites") && <Sprites puffs={puffs} />}
    </group>
  );
}
