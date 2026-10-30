import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Combine } from "./Combine";
import { GrainCart } from "./GrainCart";
import { GrainStreams } from "./GrainStreams";
import { Truck } from "./Truck";
import { YardStub } from "./YardStub";
import { logisticsAt, OPENING_T } from "./logistics";
import { CutEdge } from "./CutEdge";
import { Dust } from "./Dust";
import { Maize } from "./Maize";
import { WheatCanopy } from "./WheatCanopy";
import { farmClock, tickFarm } from "./clock";
import { harvest, syncHarvest } from "./harvest";
import { combineAt } from "./route";
import { farm } from "./state";
import { MovingShadowPass } from "../kit/movingShadow";
import { sunDirection } from "../land/SkyDome";
import type { Tier } from "../perf";

farmClock.t = OPENING_T;

/** Advances the farm clock and works out where everything is, before anything draws. */
function Ticker() {
  useFrame((_, delta) => {
    tickFarm(delta);
    const st = (farm.combine = combineAt(farmClock.t));
    farm.logistics = logisticsAt(farmClock.t);
    Object.assign(harvest, st.harvest);
    syncHarvest();
  }, -3);
  return null;
}

/** Draws the machines' own shadow map once they have moved, before the frame is composed. */
function MovingShadows({ tier }: { tier: Tier }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const pass = useMemo(() => new MovingShadowPass(sunDirection(), tier === "low" ? 1024 : 2048, tier === "low" ? 2 : 1), [tier]);
  useEffect(() => () => pass.target.dispose(), [pass]);
  useFrame(() => pass.render(gl, scene), -1);
  return null;
}

/** The industrial arable farm east of the greenhouse: Field A's wheat harvest and Field B's pivot maize. */
export function Farm({ tier }: { tier: Tier }) {
  return (
    <group>
      <Ticker />
      <WheatCanopy />
      <CutEdge />
      <Maize />
      <Combine />
      <GrainCart />
      <Truck />
      <YardStub />
      <GrainStreams />
      <Dust />
      <MovingShadows tier={tier} />
    </group>
  );
}
