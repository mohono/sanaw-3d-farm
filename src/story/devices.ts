import { weatherMast } from "../farm/layout";
import { gustAt, wind, WIND_DIR } from "../land/wind";
import type { DeviceId, StoryState } from "./cues";
import { t, type Tx } from "./lang";
import { hectares, SECTIONS } from "./lands";

// The devices the platform story talks about: the name the farm gives each one (the same as on the
// platform's cards in the recordings, SANAW_Main_Website tools/platform-capture fixtures.mjs, virtual
// farm) and the SANAW product it is, from the main site's public line-up (src/content/devices.ts).
// A probe's reading stays inside what its public copy says it measures and its published range, and
// starts from what the platform shows; when a recording's reading cue carries a value, the tag shows that.

export type StoryDevice = {
  name: string;
  /** the product, as the main site names it; none for the cloud */
  product?: string;
  /** a Relay Controller's output: shows On or Off */
  isSwitch?: boolean;
  /** what it reads now, from the farm time and the story's state */
  reading?: (farmT: number, s: StoryState) => string;
};

/** The public line-up's names. */
const P = {
  gateway: { en: "SANAW Gateway", fa: "گیت‌وی ساناو" },
  station: { en: "SANAW Field Station", fa: "ایستگاه میدانی ساناو" },
  cellular: { en: "SANAW Cellular Station", fa: "ایستگاه سلولی ساناو" },
  relay: { en: "Relay Controller", fa: "کنترلر رله" },
  drive: { en: "Variable Drive Controller", fa: "کنترلر درایو متغیر" },
  solar: { en: "Solar Power Unit", fa: "واحد برق خورشیدی" },
  hub: { en: "Sensor Hub", fa: "هاب سنسور" },
  climate: { en: "Climate Probe", fa: "پروب اقلیم" },
  flow: { en: "Flow Probe", fa: "پروب دبی" },
  light: { en: "Light Probe", fa: "پروب نور" },
  tank: { en: "Tank Level Probe", fa: "پروب سطح مخزن" },
  phone: { en: "Phone", fa: "تلفن همراه" },
} satisfies Record<string, Tx>;

/** A slow, steady wander, so a reading looks live without jumping. */
const wander = (time: number, k: number) => Math.sin(time * 0.13 + k) * 0.6 + Math.sin(time * 0.71 + k * 2) * 0.25;

/** A climate probe's air: the recording's last value if it sent one, else a steady one. */
const air = (id: DeviceId, c: number, rh: number) => (time: number, s: StoryState) => s.value[id] ?? `${(c + wander(time, c) * 0.2).toFixed(1)} °C · ${Math.round(rh)} %`;

const dev = (name: Tx, product?: Tx, more: Omit<StoryDevice, "name" | "product"> = {}): StoryDevice => ({ name: t(name), product: product && t(product), ...more });
const relay = (name: Tx) => dev(name, P.relay, { isSwitch: true });
const station = (name: Tx) => dev(name, P.station);

export const STORY_DEVICES: Record<DeviceId, StoryDevice> = {
  cloud: dev({ en: "SANAW Cloud", fa: "ابر ساناو" }),
  gateway: dev({ en: "Main gateway", fa: "گیت‌وی اصلی" }, P.gateway),
  phone: dev({ en: "Farm manager", fa: "مدیر مزرعه" }, P.phone),

  // the water hub
  "water.station": station({ en: "Water hub station", fa: "ایستگاه تأسیسات آب" }),
  "water.pump": relay({ en: "Well pump", fa: "پمپ چاه" }),
  "water.valve": relay({ en: "Pivot main valve", fa: "شیر خط اصلی پیوت" }),
  // the drive reports the level it runs the booster at
  "water.booster": dev({ en: "Booster pump", fa: "پمپ تقویت فشار" }, P.drive, { reading: (time) => `${Math.round(65 + wander(time, 1))} %` }),
  // the booster's main to the pivot: within the probe's 10–300 L/min
  "water.flow": dev({ en: "Main line flow", fa: "دبی خط اصلی" }, P.flow, { reading: (time) => `${(2.6 + wander(time, 2) * 0.1).toFixed(1)} m³/h` }),
  // the reservoir fills while the well pump runs
  "water.tank": dev({ en: "Reservoir", fa: "استخر ذخیره" }, P.tank, {
    reading: (_, s) => `${(75.8 + (s.on["water.pump"] ? Math.min(s.onAgo["water.pump"] ?? 0, 600) * 0.012 : 0)).toFixed(1)} % full`,
  }),

  // Field A, the wheat
  "wheat.station": station({ en: "Field A station", fa: "ایستگاه مزرعهٔ الف" }),
  "wheat.climate": dev({ en: "Field A air", fa: "هوای مزرعهٔ الف" }, P.climate, { reading: air("wheat.climate", 19.3, 66) }),
  "wheat.solar": dev({ en: "Solar unit · Field A", fa: "واحد خورشیدی · مزرعهٔ الف" }, P.solar),

  // Field B, the maize pivot, on its own Cellular Station
  "maize.station": dev({ en: "Field B cellular station", fa: "ایستگاه سلولی مزرعهٔ ب" }, P.cellular),
  "maize.pivot": relay({ en: "Pivot · Field B", fa: "پیوت · مزرعهٔ ب" }),
  "maize.climate": dev({ en: "Field B air", fa: "هوای مزرعهٔ ب" }, P.climate, { reading: air("maize.climate", 29.6, 33) }),
  "maize.solar": dev({ en: "Solar unit · Field B", fa: "واحد خورشیدی · مزرعهٔ ب" }, P.solar),

  // Greenhouse A (its west compartment's fans are the three stages the platform switches)
  "ghA.station": station({ en: "Greenhouse A station", fa: "ایستگاه گلخانهٔ الف" }),
  "ghA.climate": dev({ en: "Greenhouse A climate", fa: "اقلیم گلخانهٔ الف" }, P.climate, { reading: air("ghA.climate", 27.4, 61) }),
  "ghA.light": dev({ en: "Greenhouse A light", fa: "نور گلخانهٔ الف" }, P.light, { reading: (time) => `${(31.5 + wander(time, 4) * 0.5).toFixed(1)} klx` }),
  "ghA.climate2": dev({ en: "Greenhouse A climate · east", fa: "اقلیم گلخانهٔ الف · شرقی" }, P.climate, { reading: air("ghA.climate2", 25.9, 63) }),
  "ghA.light2": dev({ en: "Greenhouse A light · east", fa: "نور گلخانهٔ الف · شرقی" }, P.light, { reading: (time) => `${(30.8 + wander(time, 6) * 0.5).toFixed(1)} klx` }),
  "ghA.fan1": relay({ en: "Greenhouse A fans · stage 1", fa: "فن‌های گلخانهٔ الف · مرحلهٔ ۱" }),
  "ghA.fan2": relay({ en: "Greenhouse A fans · stage 2", fa: "فن‌های گلخانهٔ الف · مرحلهٔ ۲" }),
  "ghA.fan3": relay({ en: "Greenhouse A fans · stage 3", fa: "فن‌های گلخانهٔ الف · مرحلهٔ ۳" }),
  "ghB.station": station({ en: "Greenhouse B station", fa: "ایستگاه گلخانهٔ ب" }),
  "ghB.climate": dev({ en: "Greenhouse B climate", fa: "اقلیم گلخانهٔ ب" }, P.climate, { reading: air("ghB.climate", 25.8, 64) }),

  // the orchard's well head
  "orchard.station": station({ en: "Orchard station", fa: "ایستگاه باغ" }),
  "orchard.pump": relay({ en: "Orchard well pump", fa: "پمپ چاه باغ" }),
  "orchard.valve": relay({ en: "Drip valve · North orchard", fa: "شیر قطره‌ای · باغ شمالی" }),
  "orchard.valve4": relay({ en: "Drip valve · South orchard", fa: "شیر قطره‌ای · باغ جنوبی" }),
  "orchard.tank": dev({ en: "Fertigation tank", fa: "مخزن کودآبیاری" }, P.tank, { reading: () => "48.3 % full" }),
  // the drip main: 1.4 m³/h (23 L/min) while a block is open
  "orchard.flow": dev({ en: "Drip main flow", fa: "دبی خط قطره‌ای" }, P.flow, { reading: (time, s) => `${(s.on["orchard.valve"] ? 1.4 + wander(time, 5) * 0.05 : 0).toFixed(1)} m³/h` }),

  // the grain store
  "grain.station": station({ en: "Grain store station", fa: "ایستگاه انبار غله" }),
  "grain.climate": dev({ en: "Grain store air", fa: "هوای انبار غله" }, P.climate, { reading: air("grain.climate", 23.7, 58) }),
  "grain.hub": dev({ en: "Grain store hub", fa: "هاب انبار غله" }, P.hub),
  "grain.fan": relay({ en: "Bin 1 aeration fan", fa: "فن هوادهی سیلوی ۱" }),

  // the weather station by the office: its station, its probes, and the wind as its Sensor Hubs read it
  "weather.station": station({ en: "Weather station", fa: "ایستگاه هواشناسی" }),
  "weather.solar": dev({ en: "Solar unit · weather station", fa: "واحد خورشیدی · ایستگاه هواشناسی" }, P.solar),
  "weather.climate": dev({ en: "Station air", fa: "هوای ایستگاه" }, P.climate, { reading: air("weather.climate", 24.1, 41) }),
  "weather.light": dev({ en: "Station light", fa: "نور ایستگاه" }, P.light, { reading: (time) => `${(58.2 + wander(time, 7) * 1.2).toFixed(1)} klx` }),
  "weather.wind": dev({ en: "Wind speed", fa: "سرعت باد" }, P.hub, { reading: () => `${(4.5 + gustAt(weatherMast.x, weatherMast.z, wind.uniforms.uTime.value) * 1.6).toFixed(1)} m/s` }),
  "weather.windDir": dev({ en: "Wind direction", fa: "جهت باد" }, P.hub, { reading: () => compass() }),

  // the lands' sections, as the platform's map names them, with their areas
  ...Object.fromEntries(SECTIONS.map((l) => [l.id, { name: t(l.name), product: hectares(l.rect) }])),
};

/** Where the wind comes from, as a compass bearing (−z is north). */
function compass() {
  // WIND_DIR is where it blows to; the wind is named for where it comes from
  const deg = (Math.atan2(-WIND_DIR[0], WIND_DIR[1]) * 180) / Math.PI;
  const from = Math.round((deg + 360) % 360);
  const names = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return `${names[Math.round(from / 45) % 8]} · ${from}°`;
}
