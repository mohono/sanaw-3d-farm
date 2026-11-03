import type { DeviceId, StoryState } from "./cues";
import { hectares, SECTIONS } from "./lands";

// The devices the platform story talks about: the name the farm gives each one (the same as on the
// platform's cards in the recordings, SANAW_Main_Website tools/platform-capture fixtures.mjs, virtual
// farm) and the SANAW product it is, from the main site's public line-up. A probe's reading stays
// inside what its public copy says it measures and its published range, and starts from what the
// platform shows; when a recording's reading cue carries a value, the tag shows that.

export type StoryDevice = {
  name: string;
  /** the product, as the main site names it; none for the cloud and the phone */
  product?: string;
  /** a Relay Controller's output: shows On or Off */
  isSwitch?: boolean;
  /** what it reads now, from the farm time and the story's state */
  reading?: (farmT: number, s: StoryState) => string;
};

/** A slow, steady wander, so a reading looks live without jumping. */
const wander = (t: number, k: number) => Math.sin(t * 0.13 + k) * 0.6 + Math.sin(t * 0.71 + k * 2) * 0.25;

/** A climate probe's air: the recording's last value if it sent one, else a steady one. */
const air = (id: DeviceId, c: number, rh: number) => (t: number, s: StoryState) => s.value[id] ?? `${(c + wander(t, c) * 0.2).toFixed(1)} °C · ${Math.round(rh)} %`;

const relay = (name: string): StoryDevice => ({ name, product: "Relay Controller", isSwitch: true });
const station = (name: string): StoryDevice => ({ name, product: "SANAW Field Station" });

export const STORY_DEVICES: Record<DeviceId, StoryDevice> = {
  cloud: { name: "SANAW Cloud" },
  gateway: { name: "Main gateway", product: "SANAW Gateway" },
  phone: { name: "Farm manager", product: "Phone" },

  // the water hub
  "water.station": station("Water hub station"),
  "water.pump": relay("Well pump"),
  "water.valve": relay("Pivot main valve"),
  // the drive reports the level it runs the booster at
  "water.booster": { name: "Booster pump", product: "Variable Drive Controller", reading: (t) => `${Math.round(65 + wander(t, 1))} %` },
  // the booster's main to the pivot: within the probe's 10–300 L/min
  "water.flow": { name: "Main line flow", product: "Flow Probe", reading: (t) => `${(2.6 + wander(t, 2) * 0.1).toFixed(1)} m³/h` },
  // the reservoir fills while the well pump runs
  "water.tank": {
    name: "Reservoir",
    product: "Tank Level Probe",
    reading: (_, s) => `${(75.8 + (s.on["water.pump"] ? Math.min(s.onAgo["water.pump"] ?? 0, 600) * 0.012 : 0)).toFixed(1)} % full`,
  },

  // Field A, the wheat
  "wheat.station": station("Field A station"),
  "wheat.climate": { name: "Field A air", product: "Climate Probe", reading: air("wheat.climate", 19.3, 66) },
  "wheat.solar": { name: "Solar unit · Field A", product: "Solar Power Unit" },

  // Field B, the maize pivot, on its own Cellular Station
  "maize.station": { name: "Field B cellular station", product: "SANAW Cellular Station" },
  "maize.pivot": relay("Pivot · Field B"),
  "maize.climate": { name: "Field B air", product: "Climate Probe", reading: air("maize.climate", 29.6, 33) },
  "maize.solar": { name: "Solar unit · Field B", product: "Solar Power Unit" },

  // Greenhouse A (its west compartment's fans are the three stages the platform switches)
  "ghA.station": station("Greenhouse A station"),
  "ghA.climate": { name: "Greenhouse A climate", product: "Climate Probe", reading: air("ghA.climate", 27.4, 61) },
  "ghA.light": { name: "Greenhouse A light", product: "Light Probe", reading: (t) => `${(31.5 + wander(t, 4) * 0.5).toFixed(1)} klx` },
  "ghA.fan1": relay("Greenhouse A fans · stage 1"),
  "ghA.fan2": relay("Greenhouse A fans · stage 2"),
  "ghA.fan3": relay("Greenhouse A fans · stage 3"),
  "ghB.station": station("Greenhouse B station"),
  "ghB.climate": { name: "Greenhouse B climate", product: "Climate Probe", reading: air("ghB.climate", 25.8, 64) },

  // the orchard's well head
  "orchard.station": station("Orchard station"),
  "orchard.pump": relay("Orchard well pump"),
  "orchard.valve": relay("Drip valve · North orchard"),
  "orchard.valve4": relay("Drip valve · South orchard"),
  // the drip main: 1.4 m³/h (23 L/min) while a block is open
  "orchard.flow": { name: "Drip main flow", product: "Flow Probe", reading: (t, s) => `${(s.on["orchard.valve"] ? 1.4 + wander(t, 5) * 0.05 : 0).toFixed(1)} m³/h` },

  // the grain store
  "grain.station": station("Grain store station"),
  "grain.climate": { name: "Grain store air", product: "Climate Probe", reading: air("grain.climate", 23.7, 58) },
  "grain.hub": { name: "Grain store hub", product: "Sensor Hub" },
  "grain.fan": relay("Bin 1 aeration fan"),

  // the lands' sections, as the platform's map names them, with their areas
  ...Object.fromEntries(SECTIONS.map((l) => [l.id, { name: l.name, product: hectares(l.rect) }])),
};
