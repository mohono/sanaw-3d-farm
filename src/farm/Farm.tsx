import { REAL } from "../real/flag";
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Combine } from "./Combine";
import { GrainCart } from "./GrainCart";
import { GrainStreams } from "./GrainStreams";
import { Truck } from "./Truck";
import { GrainYard } from "./GrainYard";
import { logisticsAt, OPENING_T } from "./logistics";
import { CutEdge } from "./CutEdge";
import { Dust } from "./Dust";
import { Maize } from "./Maize";
import { Pivot } from "./Pivot";
import { PumpStation } from "./PumpStation";
import { WaterHub } from "./WaterHub";
import { Support } from "./Support";
import { Baler } from "./Baler";
import { Plough } from "./Plough";
import { YardLights } from "./Lights";
import { FarmFences } from "./FarmFences";
import { WeatherStation } from "./WeatherStation";
import { WheatCanopy } from "./WheatCanopy";
import { farmClock, tickFarm } from "../kit/clock";
import { demonstration } from "../story/now";
import { harvest, syncHarvest } from "./harvest";
import { combineAt } from "./route";
import { balerAt } from "./baler";
import { ploughAt } from "./plough";
import { farm } from "./state";
import { MovingShadowPass } from "../kit/movingShadow";
import { sunDirection } from "../land/SkyDome";
import type { Tier } from "../perf";

farmClock.t = OPENING_T;

/** Advances the farm clock and works out where everything is, before anything draws. */
function Ticker() {
  useFrame((_, delta) => {
    if (!demonstration.paused) tickFarm(delta);
    const st = (farm.combine = combineAt(farmClock.t));
    farm.logistics = logisticsAt(farmClock.t);
    farm.baler = balerAt(farmClock.t);
    farm.plough = [ploughAt(farmClock.t, 0), ploughAt(farmClock.t, 1)];
    Object.assign(harvest, st.harvest);
    harvest.baled = farm.baler.baled;
    syncHarvest();
  }, -3);
  return null;
}

/** Draws the machines' own shadow map once they have moved, before the frame is composed. */
function MovingShadows({ tier }: { tier: Tier }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const pass = useMemo(() => new MovingShadowPass(sunDirection(), Number(new URLSearchParams(location.search).get("movmap")) || (tier === "low" ? 1024 : REAL ? 4096 : 2048)), [tier]);
  useEffect(() => () => pass.target.dispose(), [pass]);
  useFrame(() => pass.render(gl, scene), -1);
  return null;
}

/** Dev only: leave parts out by name for A/B timing, e.g. `?off=support,hub`. */
const OFF = new Set(import.meta.env.DEV ? (new URLSearchParams(location.search).get("off")?.split(",") ?? []) : []);

/** The industrial arable farm east of the greenhouse: Field A's wheat harvest and Field B's pivot maize. */
export function Farm({ tier }: { tier: Tier }) {
  const parts: [string, React.ReactNode][] = [
    ["wheat", <WheatCanopy />],
    ["edge", <CutEdge />],
    ["maize", <Maize />],
    ["pivot", <Pivot />],
    ["pump", <PumpStation />],
    ["hub", <WaterHub tier={tier} />],
    ["weather", <WeatherStation />],
    ["fences", <FarmFences />],
    ["combine", <Combine />],
    ["cart", <GrainCart />],
    ["baler", <Baler />],
    ["plough", <Plough />],
    ["truck", <Truck />],
    ["yard", <GrainYard />],
    ["support", <Support />],
    ["lights", <YardLights />],
    ["streams", <GrainStreams />],
    ["dust", <Dust />],
  ];
  return (
    <group>
      <Ticker />
      {parts.map(([k, el]) => !OFF.has(k) && <group key={k} name={`farm:${k}`}>{el}</group>)}
      <MovingShadows tier={tier} />
    </group>
  );
}
