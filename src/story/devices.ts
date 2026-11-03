import type { DeviceId, StoryState } from "./cues";

// The devices the platform story talks about: the name the farm gives each one (as the platform
// lists it) and the SANAW product it is, from the main site's public line-up. A probe's reading
// stays inside what its public copy says it measures and its published range.

export type StoryDevice = {
  name: string;
  /** the product, as the main site names it; none for the cloud */
  product?: string;
  /** a Relay Controller's output: shows On or Off */
  isSwitch?: boolean;
  /** what it reads now, from the farm time and the story's state */
  reading?: (farmT: number, s: StoryState) => string;
};

/** A slow, steady wander, so a reading looks live without jumping. */
const wander = (t: number, k: number) => Math.sin(t * 0.13 + k) * 0.6 + Math.sin(t * 0.71 + k * 2) * 0.25;

export const STORY_DEVICES: Record<DeviceId, StoryDevice> = {
  cloud: { name: "SANAW Cloud" },
  gateway: { name: "Main gateway", product: "SANAW Gateway" },

  "water.station": { name: "Water hub", product: "SANAW Field Station" },
  "water.pump": { name: "Well pump", product: "Relay Controller", isSwitch: true },
  // the drive reports the level it runs the booster at
  "water.booster": { name: "Booster pump", product: "Variable Drive Controller", reading: (t) => `${Math.round(72 + wander(t, 1))} %` },
  // the booster's main to the pivot: within the probe's 10–300 L/min
  "water.flow": { name: "Main line flow", product: "Flow Probe", reading: (t) => `${(15.2 + wander(t, 2) * 0.4).toFixed(1)} m³/h` },
  // the reservoir fills while the well pump runs
  "water.tank": {
    name: "Reservoir",
    product: "Tank Level Probe",
    reading: (_, s) => `${(71.4 + (s.on["water.pump"] ? Math.min(s.onAgo["water.pump"] ?? 0, 600) * 0.012 : 0)).toFixed(1)} % full`,
  },
};
