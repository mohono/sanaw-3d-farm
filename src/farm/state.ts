import * as THREE from "three";
import type { Logistics } from "./logistics";
import type { CombineState } from "./route";
import type { BalerState } from "./baler";
import type { PloughState } from "./plough";

/** What the farm's machines are doing this frame, worked out once and read by everything that draws them. */
export const farm: { combine: CombineState | null; logistics: Logistics | null; baler: BalerState | null; plough: [PloughState, PloughState] | null } = { combine: null, logistics: null, baler: null, plough: null };

/** Where grain is falling this frame: spouts (world), whether they run, and the heaps they land on. */
export const streams = {
  combineSpout: new THREE.Vector3(),
  combineFlow: false,
  cartHeapTop: new THREE.Vector3(),
  cartSpout: new THREE.Vector3(),
  cartFlow: false,
  truckHeapTop: new THREE.Vector3(),
  /** the trailer's two hopper gates, and whether they are open */
  gates: [new THREE.Vector3(), new THREE.Vector3()],
  gateFlow: false,
};
