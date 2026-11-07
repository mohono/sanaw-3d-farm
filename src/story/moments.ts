import { fanGroups, fanId } from "../smart/ghFans";
import type { Cue, DeviceId, MomentKind, Recording } from "./cues";
import { LANG, t, THEME, type Tx } from "./lang";
import { PARENT } from "./network";

// The platform moments of the tour: at a stop, a real recording of the SANAW platform plays in the
// dock while the farm answers it. The recordings are of this farm (SANAW_Main_Website
// tools/platform-capture, scenes/farm.mjs on the virtual farm's fixtures); the video is
// public/platform/rec/<locale>/<theme>/<recording>.mp4, its cue file sits beside this file under rec/.
// The copy is the main site's public wording, and nothing more.
//
// The tour was redesigned on 2026-11-03 (from traditional to IoT farming, the greenhouse and the
// garden first). Until its own recordings are made (only when the user asks), each moment plays the
// nearest existing recording, its devices mapped onto this stop's by `alias`.

export type MomentId =
  | "switchon"
  | "ghMonitor"
  | "ghCool"
  | "ghAlert"
  | "orAuto"
  | "orMonitor"
  | "orOffline"
  | "wxMonitor"
  | "pivot"
  | "water"
  | "finale";

/** A recording's name: its file under rec/<locale>/<theme>/ (tools/platform-capture scenes/farm.mjs names them). */
type RecordingName = string;

const files = import.meta.glob<Recording>("./rec/*/*/*.json", { eager: true, import: "default" });

/** The recording to play: the visitor's language and theme if it was made, else the nearest that was (Persian and light first: the recordings since round 4 are made only so). */
function pick(name: RecordingName) {
  const other = THEME === "light" ? "dark" : "light";
  for (const [l, th] of [[LANG, THEME], [LANG, other], ["fa", "light"], ["fa", "dark"], ["en", THEME], ["en", other]]) {
    const rec = files[`./rec/${l}/${th}/${name}.json`];
    if (rec) return { rec, dir: `/platform/rec/${l}/${th}/${name}` };
  }
  return null;
}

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
  /** what happens in the field, in order (a platform chapter: what the part offers) */
  fields: string[];
  /** the devices tagged on the farm while it plays */
  tags: DeviceId[];
  /** where the cloud's tag hangs in the sky for this stop's views */
  cloud: V3;
  /** devices the farm switches as the recording says, while the tour is at this stop */
  drives?: DeviceId[];
  /** where the person being texted is, when the recording sends a text */
  phone?: V3;
  /** the lands' outlines drawn on the ground, as the platform draws them on its map */
  lands?: boolean;
};

type Spec = Omit<Moment, "id" | "rec" | "video" | "poster" | "place" | "title" | "desc" | "fields"> & {
  /** the recording this moment plays; until it is made, `script` stands in for it */
  recording?: RecordingName;
  /** what the farm does while no recording exists yet: hand-written cues on the frame clock (story/scripts.ts) */
  script?: Recording;
  place: Tx;
  title: Tx;
  desc: Tx;
  fields: Tx[];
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

/** The office's tiers: the gateway searches the field, but the rule chains run on the on-site server, so their commands and the readings they wait for start and end there. */
function tiers(rec: Recording): Recording {
  const isStation = (d: DeviceId) => PARENT[d] === "gateway";
  const cues = rec.cues.map((c) => {
    if (c.name === "run" && c.at === "gateway") return { ...c, at: "server" };
    if (c.name === "cmd" && c.from === "gateway" && !isStation(c.to)) return { ...c, from: "server" };
    if (c.name === "data" && c.to === "gateway") return { ...c, to: "server" };
    return c;
  });
  return { ...rec, cues };
}

/** The stages the recordings switch, as the hardware has them: each fan's own relay. */
const GROUPS: Record<DeviceId, DeviceId[]> = { ...fanGroups("ghA"), ...fanGroups("ghB") };
/** How far apart a stage's relays are told, s: the command runs out along the wall from relay to relay. */
const FAN_OUT = 0.12;

/** A stage's cues copied to each of its fans' relays (the stage's own stay, for the farm's machines). */
function grouped(rec: Recording): Recording {
  const cues: Cue[] = [];
  for (const c of rec.cues) {
    cues.push(c);
    const target = c.name === "cmd" ? c.to : "device" in c ? c.device : undefined;
    const members = target ? GROUPS[target] : undefined;
    if (!members) continue;
    members.forEach((m, i) => {
      const dt = c.name === "cmd" || c.name === "state" ? i * FAN_OUT : 0;
      cues.push(c.name === "cmd" ? { ...c, to: m, t: c.t + dt } : ({ ...c, device: m, t: c.t + dt } as Cue));
    });
  }
  return { ...rec, cues: cues.sort((a, b) => a.t - b.t) };
}

/** A discovery recording made before the farm had all its stations and modules: every one it doesn't name is found with the others. */
function completed(rec: Recording, kind: MomentKind): Recording {
  if (kind !== "add") return rec;
  const named = new Set<DeviceId>();
  for (const c of rec.cues) for (const k of ["device", "to"] as const) {
    const v = (c as unknown as Record<string, unknown>)[k];
    if (typeof v === "string") named.add(v);
  }
  const like = (template: DeviceId, d: DeviceId) => rec.cues.filter((c) => ("device" in c && c.device === template) || (c.name === "cmd" && c.to === template)).map((c) => (c.name === "cmd" ? { ...c, to: d } : ({ ...c, device: d } as Cue)));
  const cues = [...rec.cues];
  for (const d of Object.keys(PARENT)) {
    if (named.has(d) || ["gateway", "server", "modem", "cloud"].includes(d) || d.startsWith("maize.") || GROUPS[d]) continue;
    cues.push(...like(PARENT[d] === "gateway" ? "water.station" : "water.pump", d));
  }
  return { ...rec, cues: cues.sort((a, b) => a.t - b.t) };
}

function moment(id: MomentId, { recording, script, alias, place, title, desc, fields, ...spec }: Spec): Moment {
  // its own recording (named after the moment) once it is made; until then the stand-in recording it names, or its script, or a short silent hold
  const found = pick(id) ?? (recording ? pick(recording) : null);
  if (!found && !script) console.error(`no recording for the ${id} moment`);
  const base = found ? aliased(found.rec, alias) : script ?? { duration: 4, cues: [] };
  return {
    id,
    rec: completed(grouped(tiers(base)), spec.kind),
    video: found ? `${found.dir}.mp4` : "",
    poster: found ? `${found.dir}.webp` : "",
    place: t(place),
    title: t(title),
    desc: t(desc),
    fields: fields.map(t),
    ...spec,
  };
}

/** Every station on the estate, for the views that take in all of it. */
const STATIONS: DeviceId[] = ["water.station", "wheat.station", "ghA.station", "ghA.station2", "ghB.station", "ghB.station2", "orchard.station", "grain.station", "weather.station", "maize.station"];

/** The main site's copy for its six farm chapters, and the platform's map, shared by several moments. */
const COPY = {
  add: {
    title: { en: "Add & discover", fa: "افزودن و کشف" },
    desc: { en: "Scan a gateway's QR code, then let it search the field: stations and the modules behind them are found automatically and registered in one step.", fa: "کد QR گیت‌وی را اسکن کنید و بگذارید مزرعه را جست‌وجو کند: ایستگاه‌ها و ماژول‌های پشت آن‌ها خودکار پیدا و در یک گام ثبت می‌شوند." },
    fields: [
      { en: "The gateway asks every field station to report in.", fa: "گیت‌وی از همهٔ ایستگاه‌های میدانی می‌خواهد خود را معرفی کنند." },
      { en: "Each station finds the modules on its bus and lists them.", fa: "هر ایستگاه ماژول‌های روی باس خود را پیدا و فهرست می‌کند." },
      { en: "Confirming registers the whole batch at once.", fa: "با تأیید، کل مجموعه یک‌جا ثبت می‌شود." },
    ],
  },
  monitor: {
    title: { en: "Monitor", fa: "پایش" },
    desc: { en: "Widgets show every probe and module as it reports, with its connection state, so you see the farm as it is right now.", fa: "ویجت‌ها هر پروب و ماژول را همان لحظه که گزارش می‌دهد، همراه با وضعیت اتصالش نشان می‌دهند؛ مزرعه را همان‌طور که الان هست می‌بینید." },
    fields: [
      { en: "Probes send readings up through their hub and station.", fa: "پروب‌ها خوانش‌ها را از طریق هاب و ایستگاه بالا می‌فرستند." },
      { en: "Every link is health-checked every few seconds.", fa: "سلامت هر ارتباط هر چند ثانیه بررسی می‌شود." },
      { en: "A widget turns red the moment a device goes quiet.", fa: "به‌محض ساکت‌شدن یک دستگاه، ویجتش قرمز می‌شود." },
    ],
  },
  alert: {
    title: { en: "Alert", fa: "هشدار" },
    desc: { en: "When a device drops off, the platform logs it, shows it on screen and can text, call or message the right person through a rule chain.", fa: "وقتی دستگاهی قطع می‌شود، سکو آن را ثبت می‌کند، روی صفحه نشان می‌دهد و می‌تواند از طریق یک زنجیرهٔ قواعد به فرد مناسب پیامک، تماس یا پیام بفرستد." },
    fields: [
      { en: "A disconnected probe is flagged within seconds.", fa: "قطع‌شدن یک پروب در چند ثانیه اعلام می‌شود." },
      { en: "The alarm travels up to the cloud.", fa: "هشدار تا ابر بالا می‌رود." },
      { en: "When the probe is back, the log says so too.", fa: "وقتی پروب برگردد، گزارش آن هم ثبت می‌شود." },
    ],
  },
  offline: {
    title: { en: "Keep running offline", fa: "کار بدون اینترنت" },
    desc: { en: "If the internet goes down, the farm doesn't. Log in to the gateway's on-site console, and offline rule chains keep watering on schedule.", fa: "اگر اینترنت قطع شود، مزرعه از کار نمی‌افتد. وارد کنسول محلی گیت‌وی شوید؛ زنجیره‌های آفلاین طبق برنامه آبیاری را ادامه می‌دهند." },
    fields: [
      { en: "The gateway keeps running the farm on its own.", fa: "گیت‌وی مزرعه را به‌تنهایی اداره می‌کند." },
      { en: "Commands start at the gateway instead of the cloud.", fa: "فرمان‌ها به‌جای ابر از گیت‌وی شروع می‌شوند." },
      { en: "When the link returns, the cloud catches up automatically.", fa: "با برگشت ارتباط، ابر خودکار همگام می‌شود." },
    ],
  },
  offlineChains: { en: "Chains marked “Runs offline” execute on the gateway itself.", fa: "زنجیره‌های «قابل اجرا به‌صورت آفلاین» روی خود گیت‌وی اجرا می‌شوند." },
  relayAnswers: { en: "The relay answers, and only then does the switch show On.", fa: "رله پاسخ می‌دهد و فقط آن‌وقت کلید «روشن» نشان داده می‌شود." },
} satisfies Record<string, unknown>;

const PLACE = {
  whole: { en: "The whole farm", fa: "کل مزرعه" },
  gh: { en: "Greenhouse A", fa: "گلخانهٔ الف" },
  garden: { en: "The garden", fa: "باغ" },
  weather: { en: "Weather station", fa: "ایستگاه هواشناسی" },
  fieldB: { en: "Field B", fa: "مزرعهٔ ب" },
  water: { en: "Water hub", fa: "تأسیسات آب" },
};

/** The sky over the office at the crossroads, for the estate-wide views from the south. */
const SKY_OFFICE: V3 = [126, 90, 150];

export const MOMENTS: Record<MomentId, Moment> = {
  // ── going digital: the gateway at the central office finds every station on the estate ──
  switchon: moment("switchon", {
    recording: "arrival",
    kind: "add",
    place: PLACE.whole,
    ...COPY.add,
    tags: ["gateway", "server", "modem", ...STATIONS, "cloud"],
    cloud: SKY_OFFICE,
  }),

  // ── Greenhouse A ──
  ghMonitor: moment("ghMonitor", {
    recording: "weather",
    kind: "monitor",
    // (stand-in) its readings land on the west compartment's probe
    alias: { climate: "ghA.climate", tank: null, flow: null },
    place: PLACE.gh,
    ...COPY.monitor,
    tags: ["ghA.climate", "ghA.light", "ghA.co2", "ghA.climateHub", "cloud"],
    cloud: [-30, 30, -100],
  }),
  // the cooling chain, run on the on-site server and recorded in the platform's editor: the air passes
  // 28 °C, the roof vents' drive closes them, the pad pump wets the pads, the fans start stage by stage
  ghCool: moment("ghCool", {
    kind: "automate",
    place: PLACE.gh,
    title: { en: "Automate · rule chain", fa: "خودکارسازی · زنجیرهٔ قواعد" },
    desc: { en: "A rule chain cools the house: as the air passes 28 °C it shuts the roof vents through their drive, wets the pads, then starts the exhaust fans stage by stage, checking the air again before each.", fa: "یک زنجیرهٔ قواعد گلخانه را خنک می‌کند: وقتی هوا از ۲۸ درجه بگذرد، دریچه‌های سقفی را با درایوشان می‌بندد، پدها را خیس می‌کند و سپس فن‌های تخلیه را مرحله به مرحله روشن می‌کند و پیش از هر مرحله دوباره دما را می‌سنجد." },
    fields: [
      { en: "The chain runs on the on-site server, so it keeps working without internet.", fa: "زنجیره روی سرور محلی اجرا می‌شود و بدون اینترنت هم کار می‌کند." },
      { en: "The vents' drive answers with its level: 0 %, shut.", fa: "درایو دریچه‌ها با درصد خود پاسخ می‌دهد: ۰٪، بسته." },
      { en: "Each fan has its own relay; a stage starts them one after another.", fa: "هر فن رلهٔ خودش را دارد؛ هر مرحله آن‌ها را پشت سر هم روشن می‌کند." },
    ],
    tags: ["ghA.climate", "ghA.vents", "ghA.pad", fanId("ghA", 22), "server"],
    cloud: [10, 30, -40],
    drives: ["ghA.vents", "ghA.pad", "ghA.fan1", "ghA.fan2"],
  }),
  ghAlert: moment("ghAlert", {
    recording: "grain",
    kind: "alert",
    // (stand-in) the probe that goes quiet is the west compartment's; the text goes to the grower in the yard
    alias: { "grain.climate": "ghA.climate" },
    place: PLACE.gh,
    ...COPY.alert,
    tags: ["ghA.climate", "ghA.climateHub", "ghA.station", "cloud", "phone"],
    cloud: [-20, 45, -130],
    phone: [-12, 2.2, -60],
  }),

  // ── the garden ──
  orAuto: moment("orAuto", {
    recording: "orchard",
    kind: "automate",
    alias: { pump: "orchard.pump", valve: "orchard.vN2" },
    place: PLACE.garden,
    title: { en: "Automate", fa: "خودکارسازی" },
    desc: { en: "Build irrigation logic as a rule chain: a timer, an evapotranspiration scheduler and a condition decide when a valve opens and for how long.", fa: "منطق آبیاری را به‌صورت زنجیرهٔ قواعد بسازید: یک تایمر، زمان‌بند آبیاری بر پایهٔ تبخیر و تعرق و یک شرط تعیین می‌کنند شیر کی و چه مدت باز شود." },
    fields: [
      COPY.offlineChains,
      { en: "The valve opens for exactly the computed time.", fa: "شیر دقیقاً به اندازهٔ زمان محاسبه‌شده باز می‌ماند." },
      { en: "The result is recorded for reports and the next run.", fa: "نتیجه برای گزارش‌ها و اجرای بعدی ثبت می‌شود." },
    ],
    tags: ["orchard.pump", "orchard.vN2", "orchard.station", "orchard.flow", "cloud"],
    cloud: [-130, 34, -10],
    drives: ["orchard.pump", "orchard.vN2"],
  }),
  orMonitor: moment("orMonitor", {
    recording: "weather",
    kind: "monitor",
    // (stand-in) its readings land on the drip main and the fertigation tank
    alias: { climate: null, tank: "orchard.tank", flow: "orchard.flow" },
    place: PLACE.garden,
    ...COPY.monitor,
    tags: ["orchard.flow", "orchard.pressure", "orchard.tank", "orchard.flowHub", "cloud"],
    cloud: [-125, 28, -8],
  }),
  orOffline: moment("orOffline", {
    recording: "office",
    kind: "offline",
    // (stand-in) the chain the gateway runs on its own starts the garden's well pump
    alias: { pump: "orchard.pump", climate: null, tank: "orchard.tank" },
    place: PLACE.garden,
    ...COPY.offline,
    tags: ["orchard.pump", "orchard.station", "server", "modem", "cloud"],
    cloud: SKY_OFFICE,
    drives: ["orchard.pump"],
  }),

  // ── the weather station, the pivot and the water ──
  wxMonitor: moment("wxMonitor", {
    recording: "weather",
    kind: "monitor",
    // (stand-in) its readings land on the station's air probe
    alias: { climate: "weather.climate", tank: null, flow: null },
    place: PLACE.weather,
    ...COPY.monitor,
    tags: ["weather.climate", "weather.windHub", "weather.light", "weather.station", "cloud"],
    cloud: [200, 30, 140],
  }),
  pivot: moment("pivot", {
    recording: "pivot",
    kind: "control",
    place: PLACE.fieldB,
    title: { en: "Control", fa: "کنترل" },
    desc: { en: "Switch the pivot from the dashboard. Its Cellular Station takes the command straight from SANAW Cloud, with no gateway and no cable back to the office.", fa: "پیوت را از داشبورد روشن کنید. ایستگاه سلولی آن فرمان را مستقیم از ابر ساناو می‌گیرد؛ بدون گیت‌وی و بدون کابل تا دفتر." },
    fields: [
      { en: "The command travels straight down to the field's cellular station.", fa: "فرمان مستقیم تا ایستگاه سلولی مزرعه پایین می‌رود." },
      COPY.relayAnswers,
      { en: "The field's own probes report in the same way.", fa: "پروب‌های خود مزرعه هم به همین شکل گزارش می‌دهند." },
    ],
    tags: ["maize.pivot", "maize.climate", "maize.station", "cloud"],
    cloud: [-75, 30, 200],
    drives: ["maize.pivot"],
  }),
  water: moment("water", {
    recording: "water",
    kind: "control",
    alias: { pump: "water.pump", valve: "water.valve" },
    place: PLACE.water,
    title: { en: "Control", fa: "کنترل" },
    desc: { en: "Switch a pump from the dashboard. You get a few seconds to cancel, the switch waits for the device to confirm, and a schedule can turn it off for you later.", fa: "پمپ را از داشبورد روشن کنید. چند ثانیه فرصت لغو دارید، کلید منتظر تأیید دستگاه می‌ماند و یک زمان‌بندی می‌تواند بعداً خاموشش کند." },
    fields: [
      { en: "The command travels down to the relay that drives the pump.", fa: "فرمان تا رله‌ای که پمپ را راه می‌اندازد پایین می‌رود." },
      COPY.relayAnswers,
      { en: "The timer runs on the device itself, even through a power cut.", fa: "تایمر روی خود دستگاه اجرا می‌شود، حتی با قطع برق." },
    ],
    tags: ["water.pump", "water.valve", "water.tank", "water.station", "cloud"],
    cloud: [30, 30, 290],
    drives: ["water.pump", "water.valve"],
  }),

  // ── the finale: the platform's map, which is this farm ──
  finale: moment("finale", {
    recording: "office-map",
    kind: "monitor",
    place: PLACE.whole,
    title: { en: "Map & satellite", fa: "نقشه و ماهواره" },
    desc: { en: "See devices, irrigation and crop condition on one map.", fa: "دستگاه‌ها، آبیاری و وضعیت محصول را روی یک نقشه ببینید." },
    fields: [
      { en: "Every device on the map, filtered by status and type", fa: "همهٔ دستگاه‌ها روی نقشه با فیلتر وضعیت و نوع" },
      { en: "Irrigation overlay that colours sections from recent readings", fa: "لایهٔ آبیاری که بخش‌ها را بر اساس خوانش‌های اخیر رنگ می‌کند" },
      { en: "Draw lands and sections on the map; areas in hectares", fa: "رسم زمین‌ها و بخش‌ها روی نقشه؛ مساحت به هکتار" },
    ],
    tags: ["land.A", "land.B", "land.C", "land.D", ...STATIONS, "gateway"],
    cloud: SKY_OFFICE,
    lands: true,
  }),
};

/** How long a moment's recording runs, seconds: the length of the camera moves it plays over. */
export const momentLength = (id: MomentId) => MOMENTS[id].rec.duration;
