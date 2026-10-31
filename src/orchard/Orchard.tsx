import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Parts } from "../kit/geo";
import { siteMaterials, type SiteFinish } from "../kit/site";
import { Near, type Builders } from "../greenhouse/kit";
import { detectTier, refreshShadows } from "../perf";
import { farmClock } from "../farm/clock";
import { buildFrostFan } from "./FrostFan";
import { buildInstruments } from "./Instruments";
import { lot } from "./layout";
import { machinePuffs, Movers } from "./Movers";
import { Net } from "./Net";
import { Puffs } from "./Puffs";
import { Rows } from "./Rows";
import { Trees } from "./Trees";
import { Trellis } from "./Trellis";
import { buildWater, flushPuffs, Water } from "./Water";
import { binRound, emitFwd, emitPos, mower, orch, sprayer, tickOrchard } from "./work";
import { buildYard, Yard } from "./Yard";

// The apple orchard zone: one part per system, each its own file. Everything that stands still is
// gathered here and merged by finish, so all the buildings together are a handful of draws; what
// moves or only shows up close stays with its own system.

/** Dev only: leave parts out by name for A/B timing, e.g. `?orchoff=net,movers` or `?orchoff=all`. */
const OFF = new Set(import.meta.env.DEV ? (new URLSearchParams(location.search).get("orchoff")?.split(",") ?? []) : []);

/** Small painted parts all share one mesh: their colour rides on the vertices. */
const PAINTED: SiteFinish[] = ["red", "orange", "yellow", "green", "blue", "copper", "wood", "white", "dark", "frame", "galvDark"];
const paintMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 });

function gatherPaint(parts: Map<SiteFinish, THREE.BufferGeometry>) {
  const sm = siteMaterials();
  const list: THREE.BufferGeometry[] = [];
  for (const k of PAINTED) {
    const g = parts.get(k);
    if (!g) continue;
    const c = sm[k].color, n = g.getAttribute("position").count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    list.push(g);
    parts.delete(k);
  }
  return mergeGeometries(list);
}

function statics() {
  const b: Builders = { p: new Parts<SiteFinish>(), flat: new Parts<SiteFinish>() };
  const yard = buildYard(b);
  buildWater(b);
  const fan = buildFrostFan(b);
  const instruments = buildInstruments(b);
  const parts = b.p.build();
  const paint = gatherPaint(parts);
  return { parts, paint, flat: b.flat.build(), yardBoards: yard.boards, fieldBoards: [fan, ...instruments] };
}

function Clock() {
  useFrame((_, delta) => tickOrchard(delta), -2);
  return null;
}

if (import.meta.env.DEV)
  Object.assign(window, {
    __vf_orch: { orch, emitPos, emitFwd, sprayer, mower, binRound, now: () => farmClock.t, seek: (t: number) => void (farmClock.t = t) },
  });

export function Orchard() {
  useEffect(() => refreshShadows(), []);
  const { parts, paint, flat, yardBoards, fieldBoards } = useMemo(statics, []);
  const sm = siteMaterials();
  const puffs = useMemo(() => {
    const low = detectTier() === "low";
    return [...machinePuffs(low), ...flushPuffs(low)];
  }, []);
  if (OFF.has("all")) return null;
  const systems: [string, React.ReactNode][] = [
    ["rows", <Rows />],
    ["trellis", <Trellis />],
    ["trees", <Trees />],
    ["yard", <Yard boards={yardBoards} />],
    ["water", <Water />],
    ["net", <Net />],
    ["movers", <Movers />],
    ["puffs", <Puffs puffs={puffs} />],
  ];
  return (
    <group name="orchard">
      <Clock />
      {!OFF.has("static") && (
        <group>
          {[...parts].map(([k, g]) => (
            <mesh key={k} geometry={g} material={sm[k]} castShadow receiveShadow />
          ))}
          <mesh geometry={paint} material={paintMaterial} castShadow receiveShadow />
          {[...flat].map(([k, g]) => (
            <mesh key={k} geometry={g} material={sm[k]} receiveShadow />
          ))}
          <Near rect={lot} r={70}>
            {fieldBoards.map((b, i) => (
              <mesh key={i} geometry={b.geo}>
                <meshStandardMaterial map={b.tex} roughness={0.6} />
              </mesh>
            ))}
          </Near>
        </group>
      )}
      {systems.map(([k, el]) => !OFF.has(k) && <group key={k}>{el}</group>)}
    </group>
  );
}
