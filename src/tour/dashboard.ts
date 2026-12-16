import type { Station } from "./instruments";

// Only physical sensors and actuators belong here. A prototype includes at
// least one tour-specific design, even when paired with a released widget.
export const deviceWidgets = {
  filter: "platform", soil: "platform", climate: "platform", hiveAir: "platform",
  relay: "platform", zone: "platform", brooder: "platform", lights: "platform",
  demand: "prototype", drain: "prototype", motor: "prototype", fan: "prototype",
  incubator: "prototype", air: "prototype", drinker: "prototype", silo: "prototype",
  pond: "prototype", inlet: "prototype", hive: "prototype", heater: "prototype", cold: "prototype",
} as const satisfies Partial<Record<Station, "platform" | "prototype">>;

export const recordings = {
  "office-farms": ["مدیریت مزرعه‌ها", "Farm management"],
  "office-map": ["نقشهٔ مزرعه", "Farm map"],
  "office-dashboards": ["داشبورد و نمودارها", "Dashboard charts"],
  "office-reports": ["گزارش‌ها", "Reports"],
  arrival: ["کشف دستگاه‌ها", "Device discovery"],
  orMonitor: ["داشبورد باغ", "Orchard dashboard"],
  water: ["تجهیزات آب", "Water devices"],
};

type Media = keyof typeof deviceWidgets | keyof typeof recordings;

// Each row follows the camera order. Empty views use the scene, explanation
// and any relevant report. No step-wide fallback to unrelated recordings.
export const playlists: Partial<Record<string, Media[][]>> = {
  overview: [["office-map"], []],
  platform: [
    ["office-farms", "office-map", "office-dashboards", "office-reports"],
    ["office-map", "office-farms"],
    ["office-dashboards", "office-reports"],
    ["arrival", "office-dashboards"],
  ],
  hardware: [["arrival"], ["relay"], [], [], []],
  "greenhouse-irrigation": [["filter", "water"], ["demand"], ["zone", "water"], []],
  fertigation: [[], ["drain"]],
  climate: [[], ["climate"], [], ["lights"]],
  energy: [[], ["motor"]],
  "orchard-irrigation": [["orMonitor"], ["soil"], []],
  "poultry-climate": [["brooder"], [], ["air"], ["incubator"], [], ["fan"]],
  feed: [["drinker"], ["silo"]],
  pond: [["pond", "inlet"], [], ["inlet"]],
  aeration: [["inlet"], [], []],
  hive: [["hive"], ["hiveAir"], ["heater"]],
  storage: [[], [], ["cold"], [], [], [], []],
};
