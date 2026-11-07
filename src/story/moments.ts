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
  | "ghScreen"
  | "ghCo2"
  | "ghHeat"
  | "ghFert"
  | "ghFilter"
  | "ghRefill"
  | "nurseryMonitor"
  | "nurseryMist"
  | "nurseryDoor"
  | "orEt"
  | "orFrost"
  | "orCold"
  | "wxEt"
  | "hubBooster"
  | "pivotSoil"
  | "grainAir"
  | "reports"
  | "orMonitor"
  | "orOffline"
  | "wxMonitor"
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
  /** what that text says, when it isn't the connection-lost alarm: on the cloud's tag as it goes, on the phone's as it lands */
  sms?: { sent: string; received: string };
  /** the lands' outlines drawn on the ground, as the platform draws them on its map */
  lands?: boolean;
};

type Spec = Omit<Moment, "id" | "rec" | "video" | "poster" | "place" | "title" | "desc" | "fields" | "sms"> & {
  sms?: { sent: Tx; received: Tx };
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

function moment(id: MomentId, { recording, script, alias, place, title, desc, fields, sms, ...spec }: Spec): Moment {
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
    ...(sms ? { sms: { sent: t(sms.sent), received: t(sms.received) } } : {}),
    ...spec,
  };
}

/** Every station on the estate, for the views that take in all of it. */
const STATIONS: DeviceId[] = ["water.station", "wheat.station", "ghA.station", "ghA.station2", "ghA.roof", "ghA.roof2", "ghA.boiler", "ghB.station", "ghB.station2", "orchard.station", "grain.station", "weather.station", "maize.station"];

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
  nursery: { en: "Greenhouse B · nursery", fa: "گلخانهٔ ب · نشاپروری" },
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
    kind: "monitor",
    place: PLACE.gh,
    ...COPY.monitor,
    desc: { en: "One page shows the whole house as it is now: the air outside, the crop's air at the pad end, the middle and the fans, the hot air above the screen, the light and the CO2.", fa: "یک صفحه کل گلخانه را همان‌طور که الان هست نشان می‌دهد: هوای بیرون، هوای محصول کنار پد، میانه و کنار فن‌ها، هوای گرم بالای پرده، نور و دی‌اکسید کربن." },
    fields: [
      { en: "Each probe has its own Sensor Hub; together they show the house's gradient.", fa: "هر پروب هاب سنسور خودش را دارد؛ با هم شیب دمای گلخانه را نشان می‌دهند." },
      { en: "The air warms on its way from the wet pads to the fans.", fa: "هوا در مسیر پدهای خیس تا فن‌ها گرم می‌شود." },
      COPY.monitor.fields[1],
    ],
    tags: ["ghA.outClimate", "ghA.outLight", "ghA.climatePad", "ghA.climateMid", "ghA.climateTop", "ghA.climate", "ghA.co2", "ghA.light"],
    cloud: [-30, 30, -100],
  }),
  // the cooling chain, run on the on-site server and recorded in the platform's editor: the air passes
  // 28 °C, the roof vents' drives close them, the pad pump wets the pads, the fans start stage by stage
  ghCool: moment("ghCool", {
    kind: "automate",
    place: PLACE.gh,
    title: { en: "Automate · rule chain", fa: "خودکارسازی · زنجیرهٔ قواعد" },
    desc: { en: "A rule chain cools the house: as the air passes 28 °C it shuts the roof vents through their drives, wets the pads, then starts the exhaust fans stage by stage, checking the air again before each.", fa: "یک زنجیرهٔ قواعد گلخانه را خنک می‌کند: وقتی هوا از ۲۸ درجه بگذرد، دریچه‌های سقفی را با درایوشان می‌بندد، پدها را خیس می‌کند و سپس فن‌های تخلیه را مرحله به مرحله روشن می‌کند و پیش از هر مرحله دوباره دما را می‌سنجد." },
    fields: [
      { en: "The chain runs on the on-site server, so it keeps working without internet.", fa: "زنجیره روی سرور محلی اجرا می‌شود و بدون اینترنت هم کار می‌کند." },
      { en: "Each vent section has its own drive; it answers with its level and its end stops.", fa: "هر بخش دریچه درایو خودش را دارد؛ با درصد و لیمیت‌سوییچ‌هایش پاسخ می‌دهد." },
      { en: "Each fan has its own relay; a stage starts them one after another.", fa: "هر فن رلهٔ خودش را دارد؛ هر مرحله آن‌ها را پشت سر هم روشن می‌کند." },
    ],
    tags: ["ghA.climate", "ghA.vents", "ghA.ventsb", "ghA.roof", "ghA.pad", fanId("ghA", 22), "server"],
    cloud: [10, 30, -40],
    drives: ["ghA.vents", "ghA.ventsb", "ghA.pad", "ghA.fan1", "ghA.fan2"],
  }),
  ghScreen: moment("ghScreen", {
    kind: "automate",
    place: PLACE.gh,
    title: { en: "Automate · the screen at sunset", fa: "خودکارسازی · پرده هنگام غروب" },
    desc: { en: "As the light outside falls, a chain pulls the shade screens back through their drives, so the crop keeps the evening light.", fa: "با کم‌شدن نور بیرون، یک زنجیره پرده‌های سایه را با درایوشان جمع می‌کند تا محصول نور عصر را از دست ندهد." },
    fields: [
      { en: "The outdoor Light Probe on the yard's mast starts it.", fa: "پروب نور بیرون روی دکل حیاط آن را شروع می‌کند." },
      { en: "Both compartments' screens open to 0 %.", fa: "پرده‌های هر دو بخش تا ۰٪ باز می‌شوند." },
      { en: "The drives' limit switches confirm the screens are fully open.", fa: "لیمیت‌سوییچ‌های درایو باز شدن کامل پرده را تأیید می‌کنند." },
    ],
    tags: ["ghA.outLight", "ghA.screen", "ghA.screen2", "ghA.roof", "server"],
    cloud: [-20, 30, -110],
    drives: ["ghA.screen", "ghA.screen2"],
  }),
  ghAlert: moment("ghAlert", {
    kind: "alert",
    place: PLACE.gh,
    ...COPY.alert,
    tags: ["ghA.climateMid", "ghA.climateMidHub", "ghA.roof", "cloud", "phone"],
    cloud: [-20, 45, -130],
    phone: [-12, 2.2, -60],
  }),
  ghCo2: moment("ghCo2", {
    kind: "automate",
    place: PLACE.gh,
    title: { en: "Automate · CO2 dosing", fa: "خودکارسازی · تزریق دی‌اکسید کربن" },
    desc: { en: "Every five minutes a chain weighs the light and the house's CO2: dosing only pays while the plants can use it, so as the light goes it shuts both dosing valves.", fa: "هر پنج دقیقه یک زنجیره نور و دی‌اکسید کربن گلخانه را می‌سنجد: تزریق فقط وقتی به‌صرفه است که گیاه بتواند مصرفش کند؛ پس با رفتن نور هر دو شیر تزریق را می‌بندد." },
    fields: [
      { en: "A timer starts it; it reads the outdoor light and the CO2 Probe.", fa: "یک تایمر آن را شروع می‌کند؛ نور بیرون و پروب دی‌اکسید کربن را می‌خواند." },
      { en: "Each compartment's dosing valve has its own relay at the tank.", fa: "شیر تزریق هر بخش رلهٔ خودش را کنار مخزن دارد." },
      { en: "The vaporiser stops as the valves close.", fa: "با بسته‌شدن شیرها تبخیرکننده می‌ایستد." },
    ],
    tags: ["ghA.co2v", "ghA.co2v2", "ghA.boiler", "ghA.co2", "server"],
    cloud: [70, 30, -150],
    drives: ["ghA.co2v", "ghA.co2v2"],
  }),
  ghHeat: moment("ghHeat", {
    kind: "automate",
    place: PLACE.gh,
    title: { en: "Automate · armed for the night", fa: "خودکارسازی · آماده برای شب" },
    desc: { en: "Through the night a chain works out the air's dew point; if the crop's air comes within 2 °C of it, it opens the heating and lights the burner before water can condense on the leaves. Tonight the margin is wide, so it waits.", fa: "در طول شب یک زنجیره نقطهٔ شبنم هوا را حساب می‌کند؛ اگر هوای محصول به ۲ درجه از آن برسد، پیش از نشستن آب روی برگ‌ها گرمایش را باز و مشعل را روشن می‌کند. امشب فاصله زیاد است، پس منتظر می‌ماند." },
    fields: [
      { en: "The dew point node and a compute node work out the margin.", fa: "گرهٔ نقطهٔ شبنم و یک گرهٔ محاسبه فاصله را به دست می‌آورند." },
      { en: "A drive on each compartment's mixing valve, a relay on the burner.", fa: "یک درایو روی شیر مخلوط هر بخش، یک رله روی مشعل." },
      { en: "The condition is false: nothing is switched.", fa: "شرط نادرست است: چیزی روشن نمی‌شود." },
    ],
    tags: ["ghA.heat", "ghA.heat2", "ghA.burner", "ghA.boiler", "ghA.climate", "server"],
    cloud: [60, 30, -150],
  }),
  ghFert: moment("ghFert", {
    kind: "automate",
    place: PLACE.gh,
    title: { en: "Automate · a feed cycle", fa: "خودکارسازی · یک چرخهٔ کودآبیاری" },
    desc: { en: "A feed cycle: with enough clean water in the tank, the chain starts the dosing unit and the irrigation pump, opens each zone's latching valve for its minutes in turn, and stores the volume fed.", fa: "یک چرخهٔ تغذیه: اگر آب تمیز کافی در مخزن باشد، زنجیره واحد تزریق و پمپ آبیاری را روشن می‌کند، شیر پالسی هر ناحیه را به نوبت برای دقایقش باز می‌کند و حجم داده‌شده را ذخیره می‌کند." },
    fields: [
      { en: "A latching valve takes a short pulse to open and one to close.", fa: "شیر پالسی با یک پالس کوتاه باز و با پالسی دیگر بسته می‌شود." },
      { en: "The timer on the relay closes the zone itself, even if the link drops.", fa: "تایمر روی رله خودش ناحیه را می‌بندد، حتی اگر ارتباط قطع شود." },
      { en: "The Flow Probe on the header measures every litre.", fa: "پروب دبی روی خط تغذیه هر لیتر را اندازه می‌گیرد." },
    ],
    tags: ["ghA.treatedTank", "ghA.dosing", "ghA.irrPump", "ghA.zone1", "ghA.zone2", "ghA.feedFlow", "ghA.fert"],
    cloud: [50, 28, -50],
    drives: ["ghA.dosing", "ghA.irrPump", "ghA.zone1", "ghA.zone2"],
  }),
  ghFilter: moment("ghFilter", {
    kind: "alert",
    place: PLACE.gh,
    title: { en: "Alert · the filters", fa: "هشدار · فیلترها" },
    desc: { en: "A Pressure Probe with two heads reads the water before and after the disc filters. When the drop between them passes 0.5 bar, a chain texts the technician to wash them.", fa: "یک پروب فشار با دو سر، آب را پیش و پس از فیلترهای دیسکی می‌خواند. وقتی افت فشار بین آن‌ها از ۰٫۵ بار بگذرد، یک زنجیره به تکنسین پیامک می‌دهد که آن‌ها را بشوید." },
    fields: [
      { en: "Pressure in, pressure out, and the difference, in one packet.", fa: "فشار ورودی، فشار خروجی و اختلاف آن‌ها در یک بسته." },
      { en: "The chain starts on the reading itself.", fa: "زنجیره با خود خوانش شروع می‌شود." },
      { en: "The text goes to the person on duty.", fa: "پیامک به فرد کشیک می‌رسد." },
    ],
    tags: ["ghA.filterDp", "ghA.filterDpHub", "ghA.fert", "cloud", "phone"],
    cloud: [55, 26, -52],
    phone: [52, 1.6, -52.5],
    sms: { sent: { en: "SMS sent to the technician", fa: "پیامک برای تکنسین ارسال شد" }, received: { en: "SMS: the filters need washing", fa: "پیامک: فیلترها نیاز به شست‌وشو دارند" } },
  }),
  ghRefill: moment("ghRefill", {
    kind: "automate",
    place: PLACE.gh,
    title: { en: "Automate · the well", fa: "خودکارسازی · چاه" },
    desc: { en: "When the raw tank falls below 75 %, a chain starts the well pump on a 45-minute timer, starts a stopwatch, and a minute later checks the Flow Probe: water must be flowing, or the technician gets a text.", fa: "وقتی مخزن خام زیر ۷۵٪ برود، یک زنجیره پمپ چاه را با تایمر ۴۵ دقیقه‌ای روشن می‌کند، یک زمان‌سنج را راه می‌اندازد و یک دقیقه بعد پروب دبی را می‌سنجد: آب باید جریان داشته باشد، وگرنه به تکنسین پیامک می‌رود." },
    fields: [
      { en: "The Level Probe on the tank starts it.", fa: "پروب سطح مخزن آن را شروع می‌کند." },
      COPY.relayAnswers,
      { en: "14 m³/h at the well: the tank fills.", fa: "۱۴ مترمکعب در ساعت از چاه: مخزن پر می‌شود." },
    ],
    tags: ["ghA.rawTank", "ghA.wellPump", "ghA.wellFlow", "ghA.fert", "server"],
    cloud: [48, 28, -30],
    drives: ["ghA.wellPump"],
  }),

  // ── Greenhouse B, the nursery ──
  nurseryMonitor: moment("nurseryMonitor", {
    kind: "monitor",
    place: PLACE.nursery,
    ...COPY.monitor,
    desc: { en: "The nursery raises the seedlings: its probes hang just over the benches, and one sits in a tray to read how moist the young plants' cells are.", fa: "نشاپروری نشاها را پرورش می‌دهد: پروب‌هایش درست بالای میزها آویزان‌اند و یکی در یک سینی نشسته تا رطوبت سلول‌های نشاها را بخواند." },
    fields: [
      { en: "Bench air at the pad end, the middle and the fan end.", fa: "هوای روی میز کنار پد، میانه و کنار فن‌ها." },
      { en: "A Soil Moisture Probe in a seedling tray.", fa: "یک پروب رطوبت خاک در سینی نشا." },
      { en: "The shade curtain on a two-way relay, its limit switches the end stops.", fa: "پردهٔ سایه روی یک رلهٔ دوطرفه، لیمیت‌سوییچ‌ها توقف انتهای مسیر." },
    ],
    tags: ["ghB.climate", "ghB.climateMid", "ghB.soil", "ghB.light", "ghB.curtain", "ghB.roof"],
    cloud: [-30, 26, 60],
  }),
  nurseryMist: moment("nurseryMist", {
    kind: "automate",
    place: PLACE.nursery,
    title: { en: "Automate · mist for the seedlings", fa: "خودکارسازی · مه برای نشاها" },
    desc: { en: "When the air over the benches dries below 75 %, a chain opens the mist lines for eight seconds, lets the mist settle for a minute, and mists again if it is still too dry.", fa: "وقتی هوای روی میزها زیر ۷۵٪ خشک شود، یک زنجیره خطوط مه‌پاش را هشت ثانیه باز می‌کند، یک دقیقه صبر می‌کند تا مه پخش شود و اگر هنوز خشک باشد دوباره مه‌پاشی می‌کند." },
    fields: [
      { en: "The relay's own timer closes the valve after 8 seconds.", fa: "تایمر خود رله شیر را پس از ۸ ثانیه می‌بندد." },
      { en: "The chain reads the humidity again before the second burst.", fa: "زنجیره پیش از پاشش دوم دوباره رطوبت را می‌خواند." },
      COPY.offlineChains,
    ],
    tags: ["ghB.climate", "ghB.mist", "ghB.roof", "server"],
    cloud: [-20, 26, 60],
    drives: ["ghB.mist"],
  }),
  nurseryDoor: moment("nurseryDoor", {
    kind: "alert",
    place: PLACE.nursery,
    title: { en: "Alert · a door left open", fa: "هشدار · دری که باز مانده" },
    desc: { en: "The roller doors' contacts are on a Sensor Hub's digital inputs. If a door is still open ten minutes after it opened, a chain texts the grower.", fa: "کنتاکت درهای کرکره‌ای روی ورودی‌های دیجیتال یک هاب سنسور است. اگر دری ده دقیقه پس از باز شدن هنوز باز باشد، یک زنجیره به گلخانه‌دار پیامک می‌دهد." },
    fields: [
      { en: "A hub with no probe reads two contacts.", fa: "یک هاب بدون پروب دو کنتاکت را می‌خواند." },
      { en: "A delay, then the door is checked again.", fa: "یک تأخیر، سپس در دوباره بررسی می‌شود." },
      { en: "The text goes to the grower on duty.", fa: "پیامک به گلخانه‌دار کشیک می‌رسد." },
    ],
    tags: ["ghB.doors", "ghB.station", "cloud", "phone"],
    cloud: [0, 26, 20],
    phone: [8, 1.6, 22],
    sms: { sent: { en: "SMS sent to the grower", fa: "پیامک برای گلخانه‌دار ارسال شد" }, received: { en: "SMS: a door is still open", fa: "پیامک: یک در باز مانده" } },
  }),

  // ── the garden ──
  orEt: moment("orEt", {
    kind: "automate",
    place: PLACE.garden,
    title: { en: "Automate · water by ET, ask the soil", fa: "خودکارسازی · آبیاری با تبخیر و تعرق، با پرسش از خاک" },
    desc: { en: "At ten each night the ET irrigation scheduler works out how much water the main block has lost; the soil probe has the last word: only if the soil is drier than 20 kPa do the pump, the booster and the block's latching valve run, for exactly the computed time.", fa: "هر شب ساعت ده زمان‌بند آبیاری حساب می‌کند بلوک اصلی چقدر آب از دست داده؛ حرف آخر را پروب خاک می‌زند: فقط اگر خاک خشک‌تر از ۲۰ کیلوپاسکال باشد، پمپ، پمپ تقویت و شیر پالسی بلوک دقیقاً به اندازهٔ زمان محاسبه‌شده کار می‌کنند." },
    fields: [
      { en: "The weather station's ET₀ feeds the scheduler.", fa: "تبخیر و تعرق مرجع ایستگاه هواشناسی زمان‌بند را تغذیه می‌کند." },
      { en: "The booster's drive is set to 70 %; the valve's relay closes it on its own timer.", fa: "درایو پمپ تقویت روی ۷۰٪ تنظیم می‌شود؛ رلهٔ شیر با تایمر خودش آن را می‌بندد." },
      { en: "The irrigation result is stored for reports and the next night.", fa: "نتیجهٔ آبیاری برای گزارش‌ها و شب بعد ذخیره می‌شود." },
    ],
    tags: ["orchard.soil1", "orchard.pump", "orchard.booster", "orchard.vN2", "orchard.station", "server"],
    cloud: [-130, 34, -10],
    drives: ["orchard.pump", "orchard.booster", "orchard.vN2"],
  }),
  orMonitor: moment("orMonitor", {
    kind: "monitor",
    place: PLACE.garden,
    ...COPY.monitor,
    desc: { en: "The garden on one page: a soil station in every block at three depths, the canopy's air under the net and in the open, the drip main's flow and pressure, the filters' pressure drop, the buffer tank, the cold room.", fa: "باغ در یک صفحه: یک ایستگاه خاک در هر بلوک در سه عمق، هوای تاج درختان زیر توری و در فضای باز، دبی و فشار خط قطره‌ای، افت فشار فیلترها، مخزن ذخیره و سردخانه." },
    tags: ["orchard.flow", "orchard.pressure", "orchard.filterDp", "orchard.tank", "orchard.flowHub", "cloud"],
    cloud: [-125, 28, -8],
  }),
  orFrost: moment("orFrost", {
    kind: "automate",
    place: PLACE.garden,
    title: { en: "Automate · armed for frost", fa: "خودکارسازی · آماده برای یخ‌زدگی" },
    desc: { en: "On spring nights a chain checks the weather forecast and the canopy's air in the garden's low corner every 15 minutes; near freezing it starts both frost fans and calls the manager. In July it waits: tonight's forecast is 17 °C.", fa: "در شب‌های بهار یک زنجیره هر ۱۵ دقیقه پیش‌بینی هوا و هوای تاج درختان را در گوشهٔ گود باغ می‌سنجد؛ نزدیک یخ‌زدگی هر دو فن ضدیخ را روشن می‌کند و با مدیر تماس می‌گیرد. در تیرماه منتظر می‌ماند: پیش‌بینی امشب ۱۷ درجه است." },
    fields: [
      { en: "A weather node brings in the forecast; it needs the internet, so it skips itself offline.", fa: "یک گرهٔ هواشناسی پیش‌بینی را می‌آورد؛ به اینترنت نیاز دارد و در حالت آفلاین خودش را رد می‌کند." },
      { en: "Each frost fan has its own relay.", fa: "هر فن ضدیخ رلهٔ خودش را دارد." },
      { en: "The condition is false: nothing is switched.", fa: "شرط نادرست است: چیزی روشن نمی‌شود." },
    ],
    tags: ["orchard.canopyLow", "orchard.frost", "orchard.frost2", "orchard.station", "server"],
    cloud: [-190, 34, -40],
  }),
  orCold: moment("orCold", {
    kind: "alert",
    place: PLACE.garden,
    title: { en: "Alert · the cold room", fa: "هشدار · سردخانه" },
    desc: { en: "The cold room's air passes 4 °C after its door was left open. Five minutes' grace, then the chain runs the compressor hard and tells the manager by SMS and email.", fa: "هوای سردخانه پس از باز ماندن درش از ۴ درجه می‌گذرد. پنج دقیقه مهلت، سپس زنجیره کمپرسور را با تمام توان روشن می‌کند و با پیامک و ایمیل به مدیر خبر می‌دهد." },
    fields: [
      { en: "A Climate Probe inside, a contact on the door, a relay on the compressor.", fa: "یک پروب اقلیم داخل، یک کنتاکت روی در، یک رله روی کمپرسور." },
      { en: "A delay gives the room time to recover by itself.", fa: "یک تأخیر به سردخانه فرصت می‌دهد خودش برگردد." },
      { en: "SMS and email in one chain.", fa: "پیامک و ایمیل در یک زنجیره." },
    ],
    tags: ["orchard.cold", "orchard.coldDoor", "orchard.coldComp", "cloud", "phone"],
    cloud: [-200, 30, -20],
    phone: [-196, 1.6, -30],
    drives: ["orchard.coldComp"],
    sms: { sent: { en: "SMS and email sent to the manager", fa: "پیامک و ایمیل برای مدیر ارسال شد" }, received: { en: "SMS: the cold room is above 4 °C", fa: "پیامک: سردخانه بالای ۴ درجه است" } },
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

  // ── the weather station, the water and the fields ──
  wxMonitor: moment("wxMonitor", {
    kind: "monitor",
    place: PLACE.weather,
    ...COPY.monitor,
    desc: { en: "The weather station reports its air and its light through their probes, and the wind through two Sensor Hubs reading the anemometer and the vane on their 4–20 mA inputs.", fa: "ایستگاه هواشناسی هوا و نور را با پروب‌هایش و باد را با دو هاب سنسور گزارش می‌دهد که بادسنج و بادنما را روی ورودی ۴ تا ۲۰ میلی‌آمپر می‌خوانند." },
    tags: ["weather.climate", "weather.light", "weather.windHub", "weather.dirHub", "weather.station", "cloud"],
    cloud: [200, 30, 140],
  }),
  wxEt: moment("wxEt", {
    kind: "automate",
    place: PLACE.weather,
    title: { en: "Automate · the day's ET₀", fa: "خودکارسازی · تبخیر و تعرق مرجع روز" },
    desc: { en: "Before midnight a chain averages the station's day, works out the reference evapotranspiration by FAO-56 Penman–Monteith, checks it against Open-Meteo's, and stores it: the garden's and the fields' irrigation all start from this number.", fa: "پیش از نیمه‌شب یک زنجیره روز ایستگاه را میانگین می‌گیرد، تبخیر و تعرق مرجع را با روش پنمن-مانتیث فائو ۵۶ حساب می‌کند، با Open-Meteo مقایسه و ذخیره می‌کند: آبیاری باغ و مزارع همه از همین عدد شروع می‌شود." },
    fields: [
      { en: "Statistics nodes take each probe's day.", fa: "گره‌های آماری روزِ هر پروب را می‌گیرند." },
      { en: "7.4 mm by the station, 7.1 mm by the forecast service.", fa: "۷٫۴ میلی‌متر از ایستگاه، ۷٫۱ میلی‌متر از سرویس پیش‌بینی." },
      { en: "A storage node keeps it, as a widget and for reports.", fa: "یک گرهٔ ذخیره آن را نگه می‌دارد، به‌صورت ویجت و برای گزارش‌ها." },
    ],
    tags: ["weather.climate", "weather.light", "weather.windHub", "weather.station", "server"],
    cloud: [200, 30, 140],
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

  hubBooster: moment("hubBooster", {
    kind: "automate",
    place: PLACE.water,
    title: { en: "Automate · hold the pressure", fa: "خودکارسازی · ثابت نگه‌داشتن فشار" },
    desc: { en: "As the pivot draws, the main's pressure drops. A chain reads the Pressure Probe, computes a new speed from the booster's current one, and sets its Variable Drive Controller: the pressure comes back to 3.4 bar.", fa: "وقتی پیوت آب می‌کشد، فشار خط اصلی افت می‌کند. یک زنجیره پروب فشار را می‌خواند، از سرعت فعلی پمپ تقویت سرعت جدیدی حساب می‌کند و درایو متغیرش را تنظیم می‌کند: فشار به ۳٫۴ بار برمی‌گردد." },
    fields: [
      { en: "A compute node holds the formula.", fa: "یک گرهٔ محاسبه فرمول را نگه می‌دارد." },
      { en: "The drive answers with its new level, 72 %.", fa: "درایو با سطح جدیدش، ۷۲٪، پاسخ می‌دهد." },
      { en: "The Pressure Probe confirms the main.", fa: "پروب فشار خط اصلی را تأیید می‌کند." },
    ],
    tags: ["water.pressure", "water.booster", "water.flow", "water.station", "server"],
    cloud: [30, 30, 290],
    drives: ["water.booster"],
  }),
  pivotSoil: moment("pivotSoil", {
    kind: "automate",
    place: PLACE.fieldB,
    title: { en: "Automate · the pivot by its soil", fa: "خودکارسازی · پیوت بر اساس خاک" },
    desc: { en: "Every two hours a chain reads the soil out in the circle through Field B's Cellular Station; drier than 35 kPa, it starts the pivot. The command goes through SANAW Cloud straight to the Cellular Station, with no cable back to the office.", fa: "هر دو ساعت یک زنجیره خاک درون دایره را از طریق ایستگاه سلولی مزرعهٔ ب می‌خواند؛ اگر خشک‌تر از ۳۵ کیلوپاسکال باشد پیوت را روشن می‌کند. فرمان از ابر ساناو مستقیم به ایستگاه سلولی می‌رسد، بدون کابل تا دفتر." },
    fields: [
      { en: "Cellular nodes read and command the Cellular Station's modules.", fa: "گره‌های سلولی ماژول‌های ایستگاه سلولی را می‌خوانند و فرمان می‌دهند." },
      COPY.relayAnswers,
      { en: "The pivot's inlet pressure confirms it is running; the solar unit keeps the rack going.", fa: "فشار ورودی پیوت کار کردنش را تأیید می‌کند؛ واحد خورشیدی رک را روشن نگه می‌دارد." },
    ],
    tags: ["maize.soil2", "maize.pivot", "maize.pressure", "maize.solar", "maize.station", "cloud"],
    cloud: [-75, 30, 200],
    drives: ["maize.pivot"],
  }),
  grainAir: moment("grainAir", {
    kind: "automate",
    place: { en: "Grain store", fa: "انبار غله" },
    title: { en: "Automate · aerate on dry air", fa: "خودکارسازی · هوادهی با هوای خشک" },
    desc: { en: "At night a chain compares the water in the outside air with the water in a bin's headspace (both Climate Probes report absolute humidity); when the outside is drier, it starts every bin's aeration fan.", fa: "در شب یک زنجیره آب موجود در هوای بیرون را با آب هوای بالای غلهٔ یک سیلو مقایسه می‌کند (هر دو پروب اقلیم رطوبت مطلق را گزارش می‌دهند)؛ وقتی بیرون خشک‌تر باشد، فن هوادهی همهٔ سیلوها را روشن می‌کند." },
    fields: [
      { en: "Each bin has a Level Probe on its roof and a Climate Probe in its headspace.", fa: "هر سیلو یک پروب سطح روی سقف و یک پروب اقلیم در فضای بالای غله دارد." },
      { en: "A compute node takes the difference.", fa: "یک گرهٔ محاسبه اختلاف را می‌گیرد." },
      { en: "Each fan has its own relay.", fa: "هر فن رلهٔ خودش را دارد." },
    ],
    tags: ["grain.climate", "grain.bin1Air", "grain.bin1Level", "grain.fan", "grain.fan2", "grain.station"],
    cloud: [180, 34, -150],
    drives: ["grain.fan", "grain.fan2", "grain.fan3", "grain.fan4"],
  }),

  // ── the office: the platform itself ──
  reports: moment("reports", {
    recording: "office-reports",
    kind: "monitor",
    place: { en: "The office", fa: "دفتر" },
    title: { en: "Reports", fa: "گزارش‌ها" },
    desc: { en: "Every reading and every log is kept: reports by device or period, as a table or a chart, ready to print.", fa: "هر خوانش و هر رویداد نگه داشته می‌شود: گزارش بر اساس دستگاه یا بازه، به‌صورت جدول یا نمودار، آمادهٔ چاپ." },
    fields: [
      { en: "System logs: who did what, which chain ran", fa: "گزارش سیستم: چه کسی چه کرد، کدام زنجیره اجرا شد" },
      { en: "Any device's fields over any period", fa: "فیلدهای هر دستگاه در هر بازه" },
      { en: "What storage nodes kept, such as the day's ET₀", fa: "آنچه گره‌های ذخیره نگه داشته‌اند، مانند تبخیر و تعرق روز" },
    ],
    tags: ["server", "gateway", "cloud"],
    cloud: SKY_OFFICE,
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
