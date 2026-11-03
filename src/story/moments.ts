import type { Cue, DeviceId, MomentKind, Recording } from "./cues";
import { LANG, t, THEME, type Tx } from "./lang";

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

const files = import.meta.glob<Recording>("./rec/*/*/*.json", { eager: true, import: "default" });

/** The recording to play: the visitor's language and theme if it was made, else the nearest that was. */
function pick(id: MomentId) {
  for (const [l, th] of [[LANG, THEME], [LANG, "dark"], ["en", THEME], ["en", "dark"]]) {
    const rec = files[`./rec/${l}/${th}/${id}.json`];
    if (rec) return { rec, dir: `/platform/rec/${l}/${th}/${id}` };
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

type Spec = Omit<Moment, "id" | "rec" | "video" | "poster" | "place" | "title" | "desc" | "fields"> & {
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

function moment(id: MomentId, { alias, place, title, desc, fields, ...spec }: Spec): Moment {
  const found = pick(id);
  // a moment never recorded keeps a short silent hold, rather than stopping the whole page
  if (!found) console.error(`no recording for the ${id} moment`);
  return {
    id,
    rec: found ? aliased(found.rec, alias) : { duration: 4, cues: [] },
    video: found ? `${found.dir}.mp4` : "",
    poster: found ? `${found.dir}.webp` : "",
    place: t(place),
    title: t(title),
    desc: t(desc),
    fields: fields.map(t),
    ...spec,
  };
}

/** Every Field Station on the estate, for the views that take in all of it. */
const STATIONS: DeviceId[] = ["water.station", "wheat.station", "ghA.station", "ghB.station", "orchard.station", "grain.station", "maize.station"];
/** Copy shared by more than one moment. */
const WHOLE: Tx = { en: "The whole farm", fa: "کل مزرعه" };
const AUTOMATE: Tx = { en: "Automate", fa: "خودکارسازی" };
const CONTROL: Tx = { en: "Control", fa: "کنترل" };
const OFFLINE_CHAINS: Tx = { en: "Chains marked “Runs offline” execute on the gateway itself.", fa: "زنجیره‌های «قابل اجرا به‌صورت آفلاین» روی خود گیت‌وی اجرا می‌شوند." };
const RELAY_ANSWERS: Tx = { en: "The relay answers, and only then does the switch show On.", fa: "رله پاسخ می‌دهد و فقط آن‌وقت کلید «روشن» نشان داده می‌شود." };

/** The sky over the HQ, for the estate-wide views from the south-east. */
const SKY_HQ: V3 = [120, 70, 262];

export const MOMENTS: Record<MomentId, Moment> = {
  arrival: moment("arrival", {
    kind: "add",
    place: WHOLE,
    title: { en: "Add & discover", fa: "افزودن و کشف" },
    desc: { en: "Scan a gateway's QR code, then let it search the field: stations and the modules behind them are found automatically and registered in one step.", fa: "کد QR گیت‌وی را اسکن کنید و بگذارید مزرعه را جست‌وجو کند: ایستگاه‌ها و ماژول‌های پشت آن‌ها خودکار پیدا و در یک گام ثبت می‌شوند." },
    fields: [
      { en: "The gateway asks every field station to report in.", fa: "گیت‌وی از همهٔ ایستگاه‌های میدانی می‌خواهد خود را معرفی کنند." },
      { en: "Each station finds the modules on its bus and lists them.", fa: "هر ایستگاه ماژول‌های روی باس خود را پیدا و فهرست می‌کند." },
      { en: "Confirming registers the whole batch at once.", fa: "با تأیید، کل مجموعه یک‌جا ثبت می‌شود." },
    ],
    tags: [...STATIONS, "gateway", "cloud"],
    cloud: SKY_HQ,
  }),

  weather: moment("weather", {
    kind: "monitor",
    // the recording updates the whole dashboard; at Field A only its own probe's readings are drawn
    alias: { climate: "wheat.climate", tank: null, flow: null },
    place: { en: "Field A", fa: "مزرعهٔ الف" },
    title: { en: "Monitor", fa: "پایش" },
    desc: { en: "Widgets show every probe and module as it reports, with its connection state, so you see the farm as it is right now.", fa: "ویجت‌ها هر پروب و ماژول را همان لحظه که گزارش می‌دهد، همراه با وضعیت اتصالش نشان می‌دهند؛ مزرعه را همان‌طور که الان هست می‌بینید." },
    fields: [
      { en: "Probes send readings up through their hub and station.", fa: "پروب‌ها خوانش‌ها را از طریق هاب و ایستگاه بالا می‌فرستند." },
      { en: "Every link is health-checked every few seconds.", fa: "سلامت هر ارتباط هر چند ثانیه بررسی می‌شود." },
      { en: "A widget turns red the moment a device goes quiet.", fa: "به‌محض ساکت‌شدن یک دستگاه، ویجتش قرمز می‌شود." },
    ],
    tags: ["wheat.climate", "wheat.solar", "wheat.station", "cloud"],
    cloud: [150, 34, -70],
  }),

  grain: moment("grain", {
    kind: "alert",
    place: { en: "Grain store", fa: "انبار غله" },
    title: { en: "Alert", fa: "هشدار" },
    desc: { en: "When a device drops off, the platform logs it, shows it on screen and can text, call or message the right person through a rule chain.", fa: "وقتی دستگاهی قطع می‌شود، سکو آن را ثبت می‌کند، روی صفحه نشان می‌دهد و می‌تواند از طریق یک زنجیرهٔ قواعد به فرد مناسب پیامک، تماس یا پیام بفرستد." },
    fields: [
      { en: "A disconnected probe is flagged within seconds.", fa: "قطع‌شدن یک پروب در چند ثانیه اعلام می‌شود." },
      { en: "The alarm travels up to the cloud.", fa: "هشدار تا ابر بالا می‌رود." },
      { en: "When the probe is back, the log says so too.", fa: "وقتی پروب برگردد، گزارش آن هم ثبت می‌شود." },
    ],
    tags: ["grain.climate", "grain.fan", "grain.station", "cloud", "phone"],
    cloud: [170, 40, -205],
    // the manager, in the pickup on the margin of Field A
    phone: [99.8, 2.2, -108.6],
  }),

  greenhouse: moment("greenhouse", {
    kind: "automate",
    place: { en: "Greenhouse A", fa: "گلخانهٔ الف" },
    title: AUTOMATE,
    desc: { en: "Build climate logic as a rule chain: as the air warms, a condition on the climate probe switches the exhaust fans on stage by stage.", fa: "منطق اقلیم را به‌صورت زنجیرهٔ قواعد بسازید: با گرم‌شدن هوا، یک شرط روی پروب اقلیم فن‌های تخلیه را مرحله به مرحله روشن می‌کند." },
    fields: [
      OFFLINE_CHAINS,
      { en: "Each fan stage starts when the air passes its setpoint.", fa: "هر مرحلهٔ فن وقتی هوا از نقطهٔ تنظیمش بگذرد روشن می‌شود." },
      { en: "The readings show the air turning as the fans pull it through.", fa: "خوانش‌ها نشان می‌دهند هوا با کار فن‌ها برمی‌گردد." },
    ],
    tags: ["ghA.climate", "ghA.light", "ghA.fan1", "ghA.fan2", "ghA.fan3", "ghA.station", "cloud"],
    cloud: [10, 30, -40],
    drives: ["ghA.fan1", "ghA.fan2", "ghA.fan3"],
  }),

  orchard: moment("orchard", {
    kind: "automate",
    alias: { pump: "orchard.pump", valve: "orchard.valve" },
    place: { en: "Orchard", fa: "باغ" },
    title: AUTOMATE,
    desc: { en: "Build irrigation logic as a rule chain: a timer, an evapotranspiration scheduler and a condition decide when a valve opens and for how long.", fa: "منطق آبیاری را به‌صورت زنجیرهٔ قواعد بسازید: یک تایمر، زمان‌بند آبیاری بر پایهٔ تبخیر و تعرق و یک شرط تعیین می‌کنند شیر کی و چه مدت باز شود." },
    fields: [
      OFFLINE_CHAINS,
      { en: "The valve opens for exactly the computed time.", fa: "شیر دقیقاً به اندازهٔ زمان محاسبه‌شده باز می‌ماند." },
      { en: "The result is recorded for reports and the next run.", fa: "نتیجه برای گزارش‌ها و اجرای بعدی ثبت می‌شود." },
    ],
    tags: ["orchard.pump", "orchard.valve", "orchard.valve4", "orchard.flow", "orchard.tank", "orchard.station", "cloud"],
    cloud: [-130, 34, -10],
    drives: ["orchard.pump", "orchard.valve"],
  }),

  pivot: moment("pivot", {
    kind: "control",
    place: { en: "Field B", fa: "مزرعهٔ ب" },
    title: CONTROL,
    desc: { en: "Switch the pivot from the dashboard. Its Cellular Station takes the command straight from SANAW Cloud, with no gateway and no cable back to the office.", fa: "پیوت را از داشبورد روشن کنید. ایستگاه سلولی آن فرمان را مستقیم از ابر ساناو می‌گیرد؛ بدون گیت‌وی و بدون کابل تا دفتر." },
    fields: [
      { en: "The command travels straight down to the field's cellular station.", fa: "فرمان مستقیم تا ایستگاه سلولی مزرعه پایین می‌رود." },
      RELAY_ANSWERS,
      { en: "The field's own probes report in the same way.", fa: "پروب‌های خود مزرعه هم به همین شکل گزارش می‌دهند." },
    ],
    tags: ["maize.pivot", "maize.climate", "maize.station", "cloud"],
    cloud: [-75, 45, 205],
    drives: ["maize.pivot"],
  }),

  water: moment("water", {
    kind: "control",
    alias: { pump: "water.pump", valve: "water.valve" },
    place: { en: "Water hub", fa: "تأسیسات آب" },
    title: CONTROL,
    desc: { en: "Switch a pump from the dashboard. You get a few seconds to cancel, the switch waits for the device to confirm, and a schedule can turn it off for you later.", fa: "پمپ را از داشبورد روشن کنید. چند ثانیه فرصت لغو دارید، کلید منتظر تأیید دستگاه می‌ماند و یک زمان‌بندی می‌تواند بعداً خاموشش کند." },
    fields: [
      { en: "The command travels down to the relay that drives the pump.", fa: "فرمان تا رله‌ای که پمپ را راه می‌اندازد پایین می‌رود." },
      RELAY_ANSWERS,
      { en: "The timer runs on the device itself, even through a power cut.", fa: "تایمر روی خود دستگاه اجرا می‌شود، حتی با قطع برق." },
    ],
    tags: ["water.pump", "water.valve", "water.booster", "water.flow", "water.tank", "water.station", "gateway", "cloud"],
    cloud: [126, 34, 262],
    drives: ["water.pump", "water.valve"],
  }),

  office: moment("office", {
    kind: "offline",
    alias: { pump: "water.pump", climate: "ghA.climate", tank: "water.tank" },
    place: { en: "Farm office", fa: "دفتر مزرعه" },
    title: { en: "Keep running offline", fa: "کار بدون اینترنت" },
    desc: { en: "If the internet goes down, the farm doesn't. Log in to the gateway's on-site console, and offline rule chains keep watering on schedule.", fa: "اگر اینترنت قطع شود، مزرعه از کار نمی‌افتد. وارد کنسول محلی گیت‌وی شوید؛ زنجیره‌های آفلاین طبق برنامه آبیاری را ادامه می‌دهند." },
    fields: [
      { en: "The gateway keeps running the farm on its own.", fa: "گیت‌وی مزرعه را به‌تنهایی اداره می‌کند." },
      { en: "Commands start at the gateway instead of the cloud.", fa: "فرمان‌ها به‌جای ابر از گیت‌وی شروع می‌شوند." },
      { en: "When the link returns, the cloud catches up automatically.", fa: "با برگشت ارتباط، ابر خودکار همگام می‌شود." },
    ],
    tags: ["gateway", "cloud", "water.station", "water.pump"],
    cloud: [118, 30, 240],
    drives: ["water.pump"],
  }),

  "office-map": moment("office-map", {
    kind: "monitor",
    place: WHOLE,
    title: { en: "Map & satellite", fa: "نقشه و ماهواره" },
    desc: { en: "See devices, irrigation and crop condition on one map.", fa: "دستگاه‌ها، آبیاری و وضعیت محصول را روی یک نقشه ببینید." },
    fields: [
      { en: "Every device on the map, filtered by status and type", fa: "همهٔ دستگاه‌ها روی نقشه با فیلتر وضعیت و نوع" },
      { en: "Irrigation overlay that colours sections from recent readings", fa: "لایهٔ آبیاری که بخش‌ها را بر اساس خوانش‌های اخیر رنگ می‌کند" },
      { en: "Find places by name or coordinates", fa: "جست‌وجوی مکان با نام یا مختصات" },
    ],
    tags: [...STATIONS, "gateway", "cloud"],
    cloud: SKY_HQ,
  }),

  "office-farms": moment("office-farms", {
    kind: "monitor",
    place: WHOLE,
    title: { en: "Farms & agronomy", fa: "مزارع و زراعت" },
    desc: { en: "Describe each land once; irrigation decisions use it every day.", fa: "هر زمین را یک بار تعریف کنید؛ تصمیم‌های آبیاری هر روز از آن استفاده می‌کنند." },
    fields: [
      { en: "Draw lands and sections on the map; areas in hectares", fa: "رسم زمین‌ها و بخش‌ها روی نقشه؛ مساحت به هکتار" },
      { en: "Crop calendar presets, soil water, salinity and growing-degree days", fa: "تقویم کشت آماده، آب خاک، شوری و درجه‌روز رشد" },
      { en: "Irrigation systems per section: ET-based, leaf temperature or soil moisture", fa: "سیستم آبیاری برای هر بخش: بر پایهٔ ET، دمای برگ یا رطوبت خاک" },
    ],
    tags: ["land.A", "land.B", "land.C", "land.D"],
    cloud: SKY_HQ,
    lands: true,
  }),

  "office-dashboards": moment("office-dashboards", {
    kind: "monitor",
    place: WHOLE,
    title: { en: "Dashboards & charts", fa: "داشبوردها و نمودارها" },
    desc: { en: "Arrange live widgets into pages and plot any reading over time.", fa: "ویجت‌های زنده را در صفحه‌ها بچینید و هر خوانشی را در طول زمان رسم کنید." },
    fields: [
      { en: "Widget pages per gateway, or a public page that mixes any devices", fa: "صفحه‌های ویجت برای هر گیت‌وی یا صفحهٔ عمومی با هر دستگاهی" },
      { en: "Live charts with several axes: line, bar, scatter or step", fa: "نمودارهای زنده با چند محور: خطی، ستونی، نقطه‌ای یا پله‌ای" },
      { en: "Open any widget for its full history", fa: "تاریخچهٔ کامل هر ویجت با یک کلیک" },
    ],
    tags: ["water.tank", "wheat.climate", "ghA.climate", "ghB.climate", "grain.climate", "maize.climate", "gateway", "cloud"],
    cloud: SKY_HQ,
  }),

  "office-reports": moment("office-reports", {
    kind: "monitor",
    place: WHOLE,
    title: { en: "Reports", fa: "گزارش‌ها" },
    desc: { en: "Turn any period into a table or chart, and share it.", fa: "هر بازهٔ زمانی را به جدول یا نمودار تبدیل و به اشتراک بگذارید." },
    fields: [
      { en: "Devices, storage nodes, irrigation state, rule-chain and system logs", fa: "دستگاه‌ها، نودهای ذخیره، وضعیت آبیاری، لاگ زنجیره‌ها و سیستم" },
      { en: "Table or line and bar charts for any date range", fa: "جدول یا نمودار خطی و ستونی برای هر بازه" },
      { en: "Export to PDF with your logo, CSV or Excel, or print", fa: "خروجی PDF با لوگوی شما، CSV یا Excel، یا چاپ" },
    ],
    tags: ["gateway", "cloud"],
    cloud: SKY_HQ,
  }),
};

/** How long a moment's recording runs, seconds: the length of the camera moves it plays over. */
export const momentLength = (id: MomentId) => MOMENTS[id].rec.duration;
