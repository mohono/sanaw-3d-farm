import type { Cue, DeviceId, MomentKind, Recording } from "./cues";

// The platform moments of the tour: at a stop, a real recording of the SANAW platform plays in the
// dock while the farm answers it. The recordings are of this farm (SANAW_Main_Website
// tools/platform-capture, scenes/farm.mjs on the virtual farm's fixtures), named after the stop; the
// video is public/platform/rec/<locale>/<theme>/<id>.mp4, its cue file sits beside this file under
// rec/. The copy is the main site's public wording, and nothing more.

export type MomentId =
  | "arrival"
  | "weather"
  | "grain"
  | "greenhouse"
  | "orchard"
  | "pivot"
  | "water"
  | "office"
  | "office-map"
  | "office-farms"
  | "office-dashboards"
  | "office-reports";

const LOCALE = "en";
const THEME = "dark";

const files = import.meta.glob<Recording>("./rec/*/*/*.json", { eager: true, import: "default" });

type V3 = [number, number, number];

export type Moment = {
  id: MomentId;
  kind: MomentKind;
  rec: Recording;
  video: string;
  poster: string;
  /** where on the farm, and which part of the platform */
  place: string;
  title: string;
  desc: string;
  /** what happens in the field, in order (the platform tour's chapters: what the part offers) */
  fields: string[];
  /** the devices tagged on the farm while it plays */
  tags: DeviceId[];
  /** where the cloud's tag hangs in the sky for this stop's views */
  cloud: V3;
  /** devices the farm switches as the recording says, while the tour is at this stop */
  drives?: DeviceId[];
  /** where the manager's phone is, when the recording sends a text */
  phone?: V3;
  /** the lands' outlines drawn on the ground, as the platform draws them on its map */
  lands?: boolean;
};

type Spec = Omit<Moment, "id" | "rec" | "video" | "poster"> & {
  /** the recording's device names → this farm's ids; null leaves that device's cues out at this stop */
  alias?: Record<string, DeviceId | null>;
};

/** A recording's cues in this farm's ids. */
function aliased(rec: Recording, alias: Record<string, DeviceId | null> = {}): Recording {
  const map = (d: DeviceId) => (d in alias ? alias[d] : d);
  const cues: Cue[] = [];
  for (const c of rec.cues) {
    const out = { ...c } as Record<string, unknown>;
    let keep = true;
    for (const k of ["device", "from", "to", "at"]) {
      if (typeof out[k] !== "string") continue;
      const id = map(out[k] as string);
      if (id === null) keep = false;
      else out[k] = id;
    }
    if (keep) cues.push(out as Cue);
  }
  return { duration: rec.duration, cues };
}

function moment(id: MomentId, { alias, ...spec }: Spec): Moment {
  const rec = files[`./rec/${LOCALE}/${THEME}/${id}.json`];
  if (!rec) throw new Error(`no recording for the ${id} moment`);
  return {
    id,
    rec: aliased(rec, alias),
    video: `/platform/rec/${LOCALE}/${THEME}/${id}.mp4`,
    poster: `/platform/rec/${LOCALE}/${THEME}/${id}.webp`,
    ...spec,
  };
}

/** Every Field Station on the estate, for the views that take in all of it. */
const STATIONS: DeviceId[] = ["water.station", "wheat.station", "ghA.station", "ghB.station", "orchard.station", "grain.station", "maize.station"];
/** The sky over the HQ, for the estate-wide views from the south-east. */
const SKY_HQ: V3 = [120, 70, 262];

export const MOMENTS: Record<MomentId, Moment> = {
  arrival: moment("arrival", {
    kind: "add",
    place: "The whole farm",
    title: "Add & discover",
    desc: "Scan a gateway's QR code, then let it search the field: stations and the modules behind them are found automatically and registered in one step.",
    fields: ["The gateway asks every field station to report in.", "Each station finds the modules on its bus and lists them.", "Confirming registers the whole batch at once."],
    tags: [...STATIONS, "gateway", "cloud"],
    cloud: SKY_HQ,
  }),

  weather: moment("weather", {
    kind: "monitor",
    // the recording updates the whole dashboard; at Field A only its own probe's readings are drawn
    alias: { climate: "wheat.climate", tank: null, flow: null },
    place: "Field A",
    title: "Monitor",
    desc: "Widgets show every probe and module as it reports, with its connection state, so you see the farm as it is right now.",
    fields: ["Probes send readings up through their hub and station.", "Every link is health-checked every few seconds.", "A widget turns red the moment a device goes quiet."],
    tags: ["wheat.climate", "wheat.solar", "wheat.station", "cloud"],
    cloud: [150, 34, -70],
  }),

  grain: moment("grain", {
    kind: "alert",
    place: "Grain store",
    title: "Alert",
    desc: "When a device drops off, the platform logs it, shows it on screen and can text, call or message the right person through a rule chain.",
    fields: ["A disconnected probe is flagged within seconds.", "The alarm travels up to the cloud.", "When the probe is back, the log says so too."],
    tags: ["grain.climate", "grain.fan", "grain.station", "cloud", "phone"],
    cloud: [170, 40, -205],
    // the manager, in the pickup on the margin of Field A
    phone: [99.8, 2.2, -108.6],
  }),

  greenhouse: moment("greenhouse", {
    kind: "automate",
    place: "Greenhouse A",
    title: "Automate",
    desc: "Build climate logic as a rule chain: as the air warms, a condition on the climate probe switches the exhaust fans on stage by stage.",
    fields: ["Chains marked “Runs offline” execute on the gateway itself.", "Each fan stage starts when the air passes its setpoint.", "The readings show the air turning as the fans pull it through."],
    tags: ["ghA.climate", "ghA.light", "ghA.fan1", "ghA.fan2", "ghA.fan3", "ghA.station", "cloud"],
    cloud: [10, 30, -40],
    drives: ["ghA.fan1", "ghA.fan2", "ghA.fan3"],
  }),

  orchard: moment("orchard", {
    kind: "automate",
    alias: { pump: "orchard.pump", valve: "orchard.valve" },
    place: "Orchard",
    title: "Automate",
    desc: "Build irrigation logic as a rule chain: a timer, an evapotranspiration scheduler and a condition decide when a valve opens and for how long.",
    fields: ["Chains marked “Runs offline” execute on the gateway itself.", "The valve opens for exactly the computed time.", "The result is recorded for reports and the next run."],
    tags: ["orchard.pump", "orchard.valve", "orchard.valve4", "orchard.flow", "orchard.station", "cloud"],
    cloud: [-130, 34, -10],
    drives: ["orchard.pump", "orchard.valve"],
  }),

  pivot: moment("pivot", {
    kind: "control",
    place: "Field B",
    title: "Control",
    desc: "Switch the pivot from the dashboard. Its Cellular Station takes the command straight from SANAW Cloud, with no gateway and no cable back to the office.",
    fields: ["The command travels straight down to the field's cellular station.", "The relay answers, and only then does the switch show On.", "The field's own probes report in the same way."],
    tags: ["maize.pivot", "maize.climate", "maize.station", "cloud"],
    cloud: [-75, 45, 205],
    drives: ["maize.pivot"],
  }),

  water: moment("water", {
    kind: "control",
    alias: { pump: "water.pump", valve: "water.valve" },
    place: "Water hub",
    title: "Control",
    desc: "Switch a pump from the dashboard. You get a few seconds to cancel, the switch waits for the device to confirm, and a schedule can turn it off for you later.",
    fields: ["The command travels down to the relay that drives the pump.", "The relay answers, and only then does the switch show On.", "The timer runs on the device itself, even through a power cut."],
    tags: ["water.pump", "water.valve", "water.booster", "water.flow", "water.tank", "water.station", "gateway", "cloud"],
    cloud: [126, 34, 262],
    drives: ["water.pump", "water.valve"],
  }),

  office: moment("office", {
    kind: "offline",
    alias: { pump: "water.pump", climate: "ghA.climate", tank: "water.tank" },
    place: "Farm office",
    title: "Keep running offline",
    desc: "If the internet goes down, the farm doesn't. Log in to the gateway's on-site console, and offline rule chains keep watering on schedule.",
    fields: ["The gateway keeps running the farm on its own.", "Commands start at the gateway instead of the cloud.", "When the link returns, the cloud catches up automatically."],
    tags: ["gateway", "cloud", "water.station", "water.pump"],
    cloud: [118, 30, 240],
    drives: ["water.pump"],
  }),

  "office-map": moment("office-map", {
    kind: "monitor",
    place: "The whole farm",
    title: "Map & satellite",
    desc: "See devices, irrigation and crop condition on one map.",
    fields: ["Every device on the map, filtered by status and type", "Irrigation overlay that colours sections from recent readings", "Find places by name or coordinates"],
    tags: [...STATIONS, "gateway", "cloud"],
    cloud: SKY_HQ,
  }),

  "office-farms": moment("office-farms", {
    kind: "monitor",
    place: "The whole farm",
    title: "Farms & agronomy",
    desc: "Describe each land once; irrigation decisions use it every day.",
    fields: ["Draw lands and sections on the map; areas in hectares", "Crop calendar presets, soil water, salinity and growing-degree days", "Irrigation systems per section: ET-based, leaf temperature or soil moisture"],
    tags: ["land.A", "land.B", "land.C", "land.D"],
    cloud: SKY_HQ,
    lands: true,
  }),

  "office-dashboards": moment("office-dashboards", {
    kind: "monitor",
    place: "The whole farm",
    title: "Dashboards & charts",
    desc: "Arrange live widgets into pages and plot any reading over time.",
    fields: ["Widget pages per gateway, or a public page that mixes any devices", "Live charts with several axes: line, bar, scatter or step", "Open any widget for its full history"],
    tags: ["water.tank", "wheat.climate", "ghA.climate", "ghB.climate", "grain.climate", "maize.climate", "gateway", "cloud"],
    cloud: SKY_HQ,
  }),

  "office-reports": moment("office-reports", {
    kind: "monitor",
    place: "The whole farm",
    title: "Reports",
    desc: "Turn any period into a table or chart, and share it.",
    fields: ["Devices, storage nodes, irrigation state, rule-chain and system logs", "Table or line and bar charts for any date range", "Export to PDF with your logo, CSV or Excel, or print"],
    tags: ["gateway", "cloud"],
    cloud: SKY_HQ,
  }),
};

/** How long a moment's recording runs, seconds: the length of the camera moves it plays over. */
export const momentLength = (id: MomentId) => MOMENTS[id].rec.duration;
