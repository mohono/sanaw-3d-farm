import { weatherMast } from "../farm/layout";
import { gustAt, wind, WIND_DIR } from "../land/wind";
import { fanId, fanRelays, ghRoof, ghStation, ghSuffix } from "../smart/ghFans";
import type { DeviceId, StoryState } from "./cues";
import { local, t, type Tx } from "./lang";
import { hectares, SECTIONS } from "./lands";
import { climateRow, clean, contactRow, driveRow, inputRow, relay2Row, relayRow, solarRow } from "./structures";

// The devices the platform story talks about: the name the farm gives each one, the SANAW product it
// is (the main site's public line-up, src/content/devices.ts; plus the probes the hardware has and the
// office's own kit, by public names), and what it reports: its command structure (story/structures)
// and the packet it sends, field by field. A packet starts from what the recording's cue carries
// (its numbers, in the structure's order); the rest is worked out the way the device works it out.

export type StoryDevice = {
  name: string;
  /** the product, as the main site names it; none for the cloud */
  product?: string;
  /** a Relay Controller's output: shows On or Off */
  isSwitch?: boolean;
  /** its command structure: the fields of every packet it sends */
  structure?: number;
  /** the packet it sends now, from the farm time and the story's state; `given` is what the recording's cue carries */
  row?: (time: number, s: StoryState, id: DeviceId, given?: number[]) => number[];
};

/** The public line-up's names, and the hardware's other probes and the office's kit by public names. */
const P = {
  gateway: { en: "SANAW Gateway", fa: "گیت‌وی ساناو" },
  server: { en: "On-site console · rule chains", fa: "کنسول محلی · زنجیره‌های قواعد" },
  modem: { en: "Internet link", fa: "اتصال اینترنت" },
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
  co2: { en: "CO2 Probe", fa: "پروب دی‌اکسید کربن" },
  pressure: { en: "Pressure Probe", fa: "پروب فشار" },
  soil: { en: "Soil Moisture Probe", fa: "پروب رطوبت خاک" },
  phone: { en: "Phone", fa: "تلفن همراه" },
} satisfies Record<string, Tx>;

/** A slow, steady wander, so a reading looks live without jumping. */
const wander = (time: number, k: number) => Math.sin(time * 0.13 + k) * 0.6 + Math.sin(time * 0.71 + k * 2) * 0.25;

const dev = (name: Tx, product?: Tx, more: Omit<StoryDevice, "name" | "product"> = {}): StoryDevice => ({ name: local(t(name)), product: product && t(product), ...more });

/** A Relay Controller: its relay as the story has it, with the time left on its timer. */
const relay = (name: Tx) => dev(name, P.relay, { isSwitch: true, structure: 88, row: (_, s, id) => relayRow(!!s.on[id], Math.round(s.timer[id] ?? 0)) });
/** A Variable Drive Controller: the level the story set, else its own, wandering a little; its limit switches say when it is at an end. */
const drive = (name: Tx, pct: number) =>
  dev(name, P.drive, {
    structure: 91,
    row: (time, s, id) => {
      const p = s.pct[id] ?? Math.round(pct + wander(time, pct) * 2);
      return driveRow(p, [p <= 0 ? 1 : 0, p >= 100 ? 1 : 0]);
    },
  });
/** A two-way Relay Controller on a motor (89): 1 opens, 2 closes, 0 stops; its limit switches at the ends. `at` is how far open it stands (0–1). */
const motor = (name: Tx, at: number) => dev(name, P.relay, { structure: 89, row: (_, s, id) => relay2Row(89, s.on[id] === undefined ? 0 : s.on[id] ? 1 : 2, 0, at > 0.5 ? 1 : 2, [at <= 0 ? 1 : 0, at >= 1 ? 1 : 0]) });
/** A latching drip valve's Relay Controller (90): a short pulse opens it (1) or shuts it (2); it remembers which. */
const latching = (name: Tx) => dev(name, P.relay, { isSwitch: true, structure: 90, row: (_, s, id) => relay2Row(90, 0, Math.round(s.timer[id] ?? 0), s.on[id] ? 1 : 2) });
/** A door's contact on a Sensor Hub's digital input (a hub with no probe). */
const door = (name: Tx, open: (s: StoryState, id: DeviceId) => boolean = () => false) => dev(name, P.hub, { structure: 87, row: (_, s, id) => contactRow(open(s, id)) });
const station = (name: Tx) => dev(name, P.station);
const hub = (name: Tx) => dev(name, P.hub);
const solar = (name: Tx, k: number) => dev(name, P.solar, { structure: 86, row: () => solarRow(k) });
/** A Climate Probe: the recording's temperature and humidity if its cue carries them, else its own air. */
const climate = (name: Tx, c: number, rh: number) =>
  dev(name, P.climate, { structure: 96, row: (time, _, __, given) => (given && given.length >= 2 ? climateRow(given[0], given[1]) : climateRow(c + wander(time, c) * 0.2, rh + wander(time, rh) * 0.8)) });
const light = (name: Tx, klx: number) => dev(name, P.light, { structure: 98, row: (time, _, __, given) => clean(98, [given?.[0] ?? klx + wander(time, klx) * 0.5]) });
const co2 = (name: Tx, ppm: number) => dev(name, P.co2, { structure: 99, row: (time) => clean(99, [ppm + wander(time, ppm) * 12]) });
const flow = (name: Tx, m3h: (s: StoryState) => number, total: number) =>
  dev(name, P.flow, { structure: 101, row: (time, s, _, given) => clean(101, [given?.[0] ?? m3h(s) + (m3h(s) ? wander(time, total) * 0.05 : 0), total + time * 0.0004]) });
const tank = (name: Tx, pct: (s: StoryState) => number) => dev(name, P.tank, { structure: 103, row: (_, s, __, given) => clean(103, [given?.[0] ?? pct(s)]) });
/** A Pressure Probe with two heads across a filter: in, out and the drop between them, bar. */
const pressure2 = (name: Tx, p1: number, drop: (s: StoryState) => number) =>
  dev(name, P.pressure, { structure: 95, row: (time, s, _, given) => { const a = given?.[0] ?? p1 + wander(time, p1) * 0.03, d = given?.[2] ?? drop(s); return clean(95, [a, a - d, d]); } });
/** A Soil Moisture Probe at three depths (30, 60, 90 cm). */
const soil3 = (name: Tx, a: number, b: number, c: number) => dev(name, P.soil, { structure: 11, row: (time) => clean(11, [a + wander(time, a) * 0.6, b + wander(time, b) * 0.6, c + wander(time, c) * 0.4]) });
/** A Soil Moisture Probe at two depths: the soil's tension there, kPa (wetter is lower). */
const soil = (name: Tx, a: number, b: number) => dev(name, P.soil, { structure: 10, row: (time) => clean(10, [a + wander(time, a) * 0.6, b + wander(time, b) * 0.6]) });
/** A drip block open anywhere in the garden. */
const dripOpen = (s: StoryState) => ["N0", "N1", "N2", "N3", "S0", "S1", "S2", "S3"].some((k) => s.on[`orchard.v${k}`]);
/** A Sensor Hub on its 4–20 mA input, reading a transmitter over its span (the wind's). */
const input = (name: Tx, mA: () => number) => dev(name, P.hub, { structure: 87, row: () => inputRow(mA()) });

const GH: Record<string, Tx> = { ghA: { en: "Greenhouse A", fa: "گلخانهٔ الف" }, ghB: { en: "Greenhouse B", fa: "گلخانهٔ ب" } };
const SIDE: Tx[] = [{ en: "west", fa: "غربی" }, { en: "east", fa: "شرقی" }];
const tx = (en: string, fa: string): Tx => ({ en, fa });

/** A Soil Moisture Probe at one depth (a substrate's). */
const soil1 = (name: Tx, a: number) => dev(name, P.soil, { structure: 9, row: (time) => clean(9, [a + wander(time, a) * 0.5]) });

/** A greenhouse's devices: per compartment its two stations, the fan wall's and the roof's modules, its probes; every fan's relay; the boiler station; the yard's mast. */
function greenhouse(zone: string, nursery = false): Record<DeviceId, StoryDevice> {
  const g = GH[zone], out: Record<DeviceId, StoryDevice> = {};
  for (const comp of [0, 1] as const) {
    const n = ghSuffix(comp), side = SIDE[comp], place = (en: string, fa: string) => tx(`${en} · ${g.en} ${side.en}`, `${fa} · ${g.fa} ${side.fa}`);
    out[ghStation(zone, comp)] = station(tx(`${g.en} fan-wall station · ${side.en}`, `ایستگاه دیوار فن ${g.fa} · ${side.fa}`));
    out[ghRoof(zone, comp)] = station(tx(`${g.en} roof & climate station · ${side.en}`, `ایستگاه سقف و اقلیم ${g.fa} · ${side.fa}`));
    out[`${zone}.pad${n}`] = relay(place("Cooling pad pump", "پمپ پد خنک‌کننده"));
    out[`${zone}.vents${n}`] = drive(place("Roof vents, west section", "دریچه‌های سقفی، بخش غربی"), 38);
    out[`${zone}.ventsb${n}`] = drive(place("Roof vents, east section", "دریچه‌های سقفی، بخش شرقی"), 38);
    out[`${zone}.haf${n}`] = drive(place("Circulation fans", "فن‌های گردشی"), 60);
    if (nursery) {
      out[`${zone}.curtain${n}`] = motor(place("Shade curtain motor", "موتور پردهٔ سایه"), 0);
      out[`${zone}.mist${n}`] = relay(place("Mist line valve", "شیر خط مه‌پاش"));
      out[`${zone}.benchHeat${n}`] = relay(place("Bench heating pump", "پمپ گرمایش میز"));
    } else {
      out[`${zone}.screen${n}`] = drive(place("Shade screen", "پردهٔ سایه"), 0);
      out[`${zone}.fog${n}`] = relay(place("Fog line valve", "شیر خط مه‌پاش"));
    }
    // the tomatoes (west) run a little warmer than the cucumbers; the pads cool the air coming in, so it warms on its way to the fans
    // (the nursery: the seedlings' air over the benches, warm and humid)
    const t0 = nursery ? (comp ? 25.1 : 25.6) : comp ? 25.9 : 27.4, rh0 = nursery ? (comp ? 80 : 78) : comp ? 63 : 61;
    const probes: [string, StoryDevice][] = [
      ["climate", climate(place("Climate · fan end", "اقلیم · انتهای فن"), t0, rh0)],
      ["climateMid", climate(place("Climate · middle", "اقلیم · میانه"), t0 - 1.1, rh0 + 4)],
      ["climatePad", climate(place("Climate · pad end", "اقلیم · کنار پد"), t0 - 2.6, rh0 + 11)],
      ["climateTop", climate(place("Climate · above the screen", "اقلیم · بالای پرده"), t0 + 4.3, rh0 - 17)],
      ["light", light(place("Light", "نور"), comp ? 30.8 : 31.5)],
      ["co2", co2(place("CO2", "دی‌اکسید کربن"), comp ? 448 : 436)],
      ...(comp ? ([["soil", soil1(place("Substrate moisture", "رطوبت بستر"), 9)]] as [string, StoryDevice][]) : []),
    ];
    if (nursery) probes.splice(0, probes.length, ...probes.filter(([p]) => !["climateTop", "co2", "soil"].includes(p)));
    if (nursery) probes.push(["soil", soil1(place("Tray moisture", "رطوبت سینی نشا"), comp ? 6 : 7)]);
    const HUB: Record<string, [string, string]> = {
      climate: ["Climate hub · fan end", "هاب اقلیم · انتهای فن"], climateMid: ["Climate hub · middle", "هاب اقلیم · میانه"], climatePad: ["Climate hub · pad end", "هاب اقلیم · کنار پد"],
      climateTop: ["Climate hub · above the screen", "هاب اقلیم · بالای پرده"], light: ["Light hub", "هاب نور"], co2: ["CO2 hub", "هاب دی‌اکسید کربن"], soil: nursery ? ["Tray moisture hub", "هاب رطوبت سینی"] : ["Substrate hub", "هاب بستر"],
    };
    for (const [p, d] of probes) {
      out[`${zone}.${p}${n}`] = d;
      out[`${zone}.${p}Hub${n}`] = hub(place(...HUB[p]));
    }
  }
  out[`${zone}.doors`] = door(tx(`Roller doors · ${g.en}`, `درهای کرکره‌ای · ${g.fa}`));
  for (const f of fanRelays()) {
    const nn = String(f.n).padStart(2, "0");
    out[fanId(zone, f.n)] = relay(tx(`Fan ${nn} · ${g.en} ${SIDE[f.comp].en}`, `فن ${nn} · ${g.fa} ${SIDE[f.comp].fa}`));
  }
  // the boiler house: the burner, each compartment's heating mixing valve, and the CO2 dosing valves at the tank
  out[`${zone}.boiler`] = station(tx(`${g.en} boiler station`, `ایستگاه موتورخانهٔ ${g.fa}`));
  out[`${zone}.burner`] = relay(tx(`Boiler burner · ${g.en}`, `مشعل دیگ · ${g.fa}`));
  out[`${zone}.heat`] = drive(tx(`Heating mixing valve · ${g.en} west`, `شیر مخلوط گرمایش · ${g.fa} غربی`), 0);
  out[`${zone}.heat2`] = drive(tx(`Heating mixing valve · ${g.en} east`, `شیر مخلوط گرمایش · ${g.fa} شرقی`), 0);
  out[`${zone}.co2v`] = relay(tx(`CO2 dosing valve · ${g.en} west`, `شیر تزریق دی‌اکسید کربن · ${g.fa} غربی`));
  out[`${zone}.co2v2`] = relay(tx(`CO2 dosing valve · ${g.en} east`, `شیر تزریق دی‌اکسید کربن · ${g.fa} شرقی`));
  // the fertigation room and the water: its station, the zone valves (latching), the pumps, the feed's flow, the filters' pressure drop, the tanks' levels, the well
  out[`${zone}.fert`] = station(tx(`${g.en} fertigation station`, `ایستگاه اتاق کودآبیاری ${g.fa}`));
  for (let i = 1; i <= 8; i++) out[`${zone}.zone${i}`] = latching(tx(`Irrigation zone ${i} · ${g.en}`, `ناحیهٔ آبیاری ${i} · ${g.fa}`));
  out[`${zone}.irrPump`] = relay(tx(`Irrigation pump 1 · ${g.en}`, `پمپ آبیاری ۱ · ${g.fa}`));
  out[`${zone}.irrPump2`] = relay(tx(`Irrigation pump 2 · ${g.en}`, `پمپ آبیاری ۲ · ${g.fa}`));
  out[`${zone}.dosing`] = relay(tx(`Dosing unit · ${g.en}`, `واحد تزریق کود · ${g.fa}`));
  out[`${zone}.fogPump`] = relay(tx(`Fog pump · ${g.en}`, `پمپ مه‌پاش · ${g.fa}`));
  out[`${zone}.feedFlow`] = flow(tx(`Feed header flow · ${g.en}`, `دبی خط تغذیه · ${g.fa}`), (s) => ([1, 2].some((k) => s.on[`${zone}.irrPump${k === 1 ? "" : "2"}`]) ? 9.6 : 0), 3184.2);
  out[`${zone}.feedFlowHub`] = hub(tx(`Feed flow hub · ${g.en}`, `هاب دبی تغذیه · ${g.fa}`));
  out[`${zone}.filterDp`] = pressure2(tx(`Disc filters, in and out · ${g.en}`, `فیلترهای دیسکی، ورود و خروج · ${g.fa}`), 3.1, (s) => (s.value[`${zone}.filterDp`] ? 0.62 : 0.18));
  out[`${zone}.filterDpHub`] = hub(tx(`Filter pressure hub · ${g.en}`, `هاب فشار فیلتر · ${g.fa}`));
  out[`${zone}.stockA`] = tank(tx(`Stock tank A · ${g.en}`, `مخزن محلول A · ${g.fa}`), () => 64.2);
  out[`${zone}.stockB`] = tank(tx(`Stock tank B · ${g.en}`, `مخزن محلول B · ${g.fa}`), () => 58.7);
  out[`${zone}.stockAHub`] = hub(tx(`Stock A level hub · ${g.en}`, `هاب سطح مخزن A · ${g.fa}`));
  out[`${zone}.stockBHub`] = hub(tx(`Stock B level hub · ${g.en}`, `هاب سطح مخزن B · ${g.fa}`));
  if (nursery) return out;
  // Both houses draw from the water yard monitored by Greenhouse A's station.
  out[`${zone}.rawTank`] = tank(tx("Shared raw water tank", "مخزن مشترک آب خام"), (s) => 71.5 + (s.on[`${zone}.wellPump`] ? Math.min(s.onAgo[`${zone}.wellPump`] ?? 0, 600) * 0.01 : 0));
  out[`${zone}.treatedTank`] = tank(tx("Shared treated water tank", "مخزن مشترک آب تصفیه‌شده"), () => 33.8);
  out[`${zone}.rawTankHub`] = hub(tx("Shared raw tank level hub", "هاب سطح مخزن مشترک آب خام"));
  out[`${zone}.treatedTankHub`] = hub(tx("Shared treated tank level hub", "هاب سطح مخزن مشترک آب تصفیه‌شده"));
  out[`${zone}.wellPump`] = relay(tx("Shared well pump", "پمپ چاه مشترک"));
  out[`${zone}.wellFlow`] = flow(tx("Shared well discharge flow", "دبی خروجی چاه مشترک"), (s) => (s.on[`${zone}.wellPump`] ? 14.2 : 0), 21873);
  out[`${zone}.wellFlowHub`] = hub(tx("Shared well flow hub", "هاب دبی چاه مشترک"));
  // the yard's mast: the air and the light outside, the reference the house's chains compare with
  out[`${zone}.outClimate`] = climate(tx(`Outdoor air · ${g.en}`, `هوای بیرون · ${g.fa}`), 31.2, 24);
  out[`${zone}.outLight`] = light(tx(`Outdoor light · ${g.en}`, `نور بیرون · ${g.fa}`), 41.5);
  out[`${zone}.outClimateHub`] = hub(tx(`Outdoor air hub · ${g.en}`, `هاب هوای بیرون · ${g.fa}`));
  out[`${zone}.outLightHub`] = hub(tx(`Outdoor light hub · ${g.en}`, `هاب نور بیرون · ${g.fa}`));
  return out;
}

/** The wind at the mast now, m/s. */
const windSpeed = () => 4.5 + gustAt(weatherMast.x, weatherMast.z, wind.uniforms.uTime.value) * 1.6;
/** Where the wind comes from, degrees (−z is north). WIND_DIR is where it blows to. */
function windFrom() {
  const deg = (Math.atan2(-WIND_DIR[0], WIND_DIR[1]) * 180) / Math.PI;
  return (deg + 360) % 360;
}

export const STORY_DEVICES: Record<DeviceId, StoryDevice> = {
  cloud: dev({ en: "SANAW Cloud", fa: "ابر ساناو" }),
  modem: dev({ en: "4G modem", fa: "مودم 4G" }, P.modem),
  server: dev({ en: "On-site server", fa: "سرور محلی" }, P.server),
  gateway: dev({ en: "Main gateway", fa: "گیت‌وی اصلی" }, P.gateway),
  phone: dev({ en: "On-call phone", fa: "تلفن همراه مسئول" }, P.phone),

  // the water hub
  "water.station": station({ en: "Water hub station", fa: "ایستگاه تأسیسات آب" }),
  "water.pump": relay({ en: "Well pump", fa: "پمپ چاه" }),
  "water.valve": relay({ en: "Pivot main valve", fa: "شیر خط اصلی پیوت" }),
  "water.booster": drive({ en: "Booster pump", fa: "پمپ تقویت فشار" }, 65),
  "water.flowHub": hub({ en: "Main line flow hub", fa: "هاب دبی خط اصلی" }),
  "water.pressureHub": hub({ en: "Main line pressure hub", fa: "هاب فشار خط اصلی" }),
  "water.tankHub": hub({ en: "Reservoir hub", fa: "هاب استخر" }),
  "water.tank2Hub": hub({ en: "Second reservoir hub", fa: "هاب استخر دوم" }),
  "water.pressure": dev({ en: "Main line pressure", fa: "فشار خط اصلی" }, P.pressure, { structure: 94, row: (time) => clean(94, [3.4 + wander(time, 9) * 0.05]) }),
  "water.tank2": tank({ en: "Second reservoir", fa: "استخر ذخیرهٔ دوم" }, () => 62.4),
  // the booster's main to the pivot
  "water.flow": flow({ en: "Main line flow", fa: "دبی خط اصلی" }, () => 2.6, 1284.6),
  // the reservoir fills while the well pump runs
  "water.tank": tank({ en: "Reservoir", fa: "استخر ذخیره" }, (s) => 75.8 + (s.on["water.pump"] ? Math.min(s.onAgo["water.pump"] ?? 0, 600) * 0.012 : 0)),

  // Field A, the wheat
  "wheat.station": station({ en: "Field A station", fa: "ایستگاه مزرعهٔ الف" }),
  "wheat.climateHub": hub({ en: "Field A air hub", fa: "هاب هوای مزرعهٔ الف" }),
  "wheat.soilHub": hub({ en: "Field A soil hub", fa: "هاب خاک مزرعهٔ الف" }),
  "wheat.climate": climate({ en: "Field A air", fa: "هوای مزرعهٔ الف" }, 19.3, 66),
  "wheat.solar": solar({ en: "Solar unit · Field A", fa: "واحد خورشیدی · مزرعهٔ الف" }, 0),
  "wheat.soil": soil({ en: "Soil moisture · Field A", fa: "رطوبت خاک · مزرعهٔ الف" }, 64, 48),

  // Field B, the maize pivot, on its own Cellular Station
  "maize.station": dev({ en: "Field B cellular station", fa: "ایستگاه سلولی مزرعهٔ ب" }, P.cellular),
  "maize.pivot": relay({ en: "Pivot · Field B", fa: "پیوت · مزرعهٔ ب" }),
  "maize.climateHub": hub({ en: "Field B air hub", fa: "هاب هوای مزرعهٔ ب" }),
  "maize.soilHub": hub({ en: "Field B soil hub", fa: "هاب خاک مزرعهٔ ب" }),
  "maize.climate": climate({ en: "Field B air", fa: "هوای مزرعهٔ ب" }, 29.6, 33),
  "maize.solar": solar({ en: "Solar unit · Field B", fa: "واحد خورشیدی · مزرعهٔ ب" }, 1),
  "maize.soil": soil({ en: "Soil moisture · Field B", fa: "رطوبت خاک · مزرعهٔ ب" }, 24, 33),
  "maize.soil2": soil({ en: "Soil moisture · Field B, out in the circle", fa: "رطوبت خاک · مزرعهٔ ب، درون دایره" }, 38, 41),
  "maize.soil2Hub": hub({ en: "Field B circle soil hub", fa: "هاب خاک درون دایرهٔ مزرعهٔ ب" }),
  "maize.pressure": dev({ en: "Pivot inlet pressure", fa: "فشار ورودی پیوت" }, P.pressure, { structure: 94, row: (time, s) => clean(94, [s.on["maize.pivot"] === false ? 0.4 : 2.7 + wander(time, 5) * 0.04]) }),
  "maize.pressureHub": hub({ en: "Pivot pressure hub", fa: "هاب فشار پیوت" }),

  // the greenhouses: a station per compartment, a relay per fan
  ...greenhouse("ghA"),
  ...greenhouse("ghB", true),
  // the stages the platform switches (each its fans' relays together)
  "ghA.fan1": relay({ en: "Greenhouse A fans · stage 1", fa: "فن‌های گلخانهٔ الف · مرحلهٔ ۱" }),
  "ghA.fan2": relay({ en: "Greenhouse A fans · stage 2", fa: "فن‌های گلخانهٔ الف · مرحلهٔ ۲" }),
  "ghA.fan3": relay({ en: "Greenhouse A fans · stage 3", fa: "فن‌های گلخانهٔ الف · مرحلهٔ ۳" }),

  // the orchard's well head
  "orchard.station": station({ en: "Orchard station", fa: "ایستگاه باغ" }),
  "orchard.pump": relay({ en: "Orchard well pump", fa: "پمپ چاه باغ" }),
  "orchard.booster": drive({ en: "Garden booster pump", fa: "پمپ تقویت فشار باغ" }, 70),
  // a relay at each valve box: the north block's four zones on the main, the south orchard's four on its sub-main
  "orchard.vN0": latching({ en: "Drip valve · net block, back", fa: "شیر قطره‌ای · بلوک توری، عقب" }),
  "orchard.vN1": latching({ en: "Drip valve · net block, front", fa: "شیر قطره‌ای · بلوک توری، جلو" }),
  "orchard.vN2": latching({ en: "Drip valve · main block", fa: "شیر قطره‌ای · بلوک اصلی" }),
  "orchard.vN3": latching({ en: "Drip valve · Golab block", fa: "شیر قطره‌ای · بلوک گلاب" }),
  "orchard.vS0": latching({ en: "Drip valve · south orchard, zone 1", fa: "شیر قطره‌ای · باغ جنوبی، ناحیهٔ ۱" }),
  "orchard.vS1": latching({ en: "Drip valve · south orchard, zone 2", fa: "شیر قطره‌ای · باغ جنوبی، ناحیهٔ ۲" }),
  "orchard.vS2": latching({ en: "Drip valve · south orchard, zone 3", fa: "شیر قطره‌ای · باغ جنوبی، ناحیهٔ ۳" }),
  "orchard.vS3": latching({ en: "Drip valve · south orchard, zone 4", fa: "شیر قطره‌ای · باغ جنوبی، ناحیهٔ ۴" }),
  "orchard.flowHub": hub({ en: "Drip main flow hub", fa: "هاب دبی خط قطره‌ای" }),
  "orchard.pressureHub": hub({ en: "Drip main pressure hub", fa: "هاب فشار خط قطره‌ای" }),
  "orchard.tankHub": hub({ en: "Buffer tank hub", fa: "هاب مخزن" }),
  "orchard.tank": tank({ en: "Buffer tank", fa: "مخزن ذخیرهٔ باغ" }, () => 48.3),
  // the drip main: 1.4 m³/h while a block is open, at the pressure the booster holds
  "orchard.flow": flow({ en: "Drip main flow", fa: "دبی خط قطره‌ای" }, (s) => (dripOpen(s) ? 1.4 : 0), 512.3),
  "orchard.pressure": dev({ en: "Drip main pressure", fa: "فشار خط قطره‌ای" }, P.pressure, { structure: 94, row: (time, s) => clean(94, [s.on["orchard.pump"] ? 2.1 + wander(time, 3) * 0.04 : 0.35]) }),
  // a soil station in every block: three depths, wetter where it was watered last
  ...Object.fromEntries(
    (
      [
        ["1", "main block", "بلوک اصلی", [18, 27, 34]],
        ["2", "Golab block", "بلوک گلاب", [22, 31, 38]],
        ["3", "netted block", "بلوک توری", [15, 24, 31]],
        ["4", "front block", "بلوک جلو", [26, 33, 40]],
        ["5", "south orchard, west", "باغ جنوبی، غرب", [21, 29, 35]],
        ["6", "south orchard, east", "باغ جنوبی، شرق", [24, 30, 37]],
        ["7", "south orchard, back", "باغ جنوبی، عقب", [19, 28, 36]],
      ] as const
    ).flatMap(([n, en, fa, [a, b, c]]) => [
      [`orchard.soilHub${n}`, hub({ en: `Soil station · ${en}`, fa: `ایستگاه خاک · ${fa}` })],
      [`orchard.soil${n}`, soil3({ en: `Soil moisture · ${en}`, fa: `رطوبت خاک · ${fa}` }, a, b, c)],
    ]),
  ),
  // the canopy's air: under the net it is a little cooler and more humid than in the open; the low corner is coolest at night
  "orchard.canopyNet": climate({ en: "Canopy air · under the net", fa: "هوای تاج درخت · زیر توری" }, 26.4, 41),
  "orchard.canopy": climate({ en: "Canopy air · open block", fa: "هوای تاج درخت · بلوک باز" }, 28.1, 34),
  "orchard.canopyLow": climate({ en: "Canopy air · low corner", fa: "هوای تاج درخت · گوشهٔ گود" }, 26.9, 38),
  "orchard.canopyNetHub": hub({ en: "Canopy hub · under the net", fa: "هاب تاج درخت · زیر توری" }),
  "orchard.canopyHub": hub({ en: "Canopy hub · open block", fa: "هاب تاج درخت · بلوک باز" }),
  "orchard.canopyLowHub": hub({ en: "Canopy hub · low corner", fa: "هاب تاج درخت · گوشهٔ گود" }),
  "orchard.frost": relay({ en: "Frost fan · north orchard", fa: "فن ضدیخ · باغ شمالی" }),
  "orchard.frost2": relay({ en: "Frost fan · south orchard", fa: "فن ضدیخ · باغ جنوبی" }),
  // the cold room: its compressor, its door's contact, its air
  "orchard.coldComp": relay({ en: "Cold room compressor", fa: "کمپرسور سردخانه" }),
  "orchard.coldDoor": door({ en: "Cold room door", fa: "در سردخانه" }),
  "orchard.coldHub": hub({ en: "Cold room air hub", fa: "هاب هوای سردخانه" }),
  "orchard.cold": climate({ en: "Cold room air", fa: "هوای سردخانه" }, 1.6, 91),
  "orchard.filterDp": pressure2({ en: "Garden filters, in and out", fa: "فیلترهای باغ، ورود و خروج" }, 2.6, (s) => (s.value["orchard.filterDp"] ? 0.55 : 0.21)),
  "orchard.filterDpHub": hub({ en: "Garden filter pressure hub", fa: "هاب فشار فیلتر باغ" }),

  // the grain store
  "grain.station": station({ en: "Grain store station", fa: "ایستگاه انبار غله" }),
  "grain.climate": climate({ en: "Outside air · grain yard", fa: "هوای بیرون · انبار غله" }, 23.7, 41),
  "grain.hub": hub({ en: "Grain store hub", fa: "هاب انبار غله" }),
  "grain.fan": relay({ en: "Bin 1 aeration fan", fa: "فن هوادهی سیلوی ۱" }),
  "grain.fan2": relay({ en: "Bin 2 aeration fan", fa: "فن هوادهی سیلوی ۲" }),
  "grain.fan3": relay({ en: "Bin 3 aeration fan", fa: "فن هوادهی سیلوی ۳" }),
  "grain.fan4": relay({ en: "Bin 4 aeration fan", fa: "فن هوادهی سیلوی ۴" }),
  // each bin: how full it is, and the air in its headspace (the grain dried in at 13 %; its air is a little damp and warm)
  ...Object.fromEntries(
    [1, 2, 3, 4].flatMap((n) => {
      const fa = "۰۱۲۳۴۵۶۷۸۹"[n];
      return [
        [`grain.bin${n}Level`, tank({ en: `Bin ${n} fill`, fa: `پرشدگی سیلوی ${fa}` }, () => [82, 64, 47, 21][n - 1])],
        [`grain.bin${n}LevelHub`, hub({ en: `Bin ${n} level hub`, fa: `هاب سطح سیلوی ${fa}` })],
        [`grain.bin${n}Air`, climate({ en: `Bin ${n} headspace air`, fa: `هوای بالای غلهٔ سیلوی ${fa}` }, 27.8 - n * 0.3, 63 + n)],
        [`grain.bin${n}AirHub`, hub({ en: `Bin ${n} air hub`, fa: `هاب هوای سیلوی ${fa}` })],
      ];
    }),
  ),

  // the weather station by the office: its station, its probes, and the wind as its Sensor Hubs read it on their 4–20 mA inputs
  "weather.station": station({ en: "Weather station", fa: "ایستگاه هواشناسی" }),
  "weather.solar": solar({ en: "Solar unit · weather station", fa: "واحد خورشیدی · ایستگاه هواشناسی" }, 2),
  "weather.climateHub": hub({ en: "Station air hub", fa: "هاب هوای ایستگاه" }),
  "weather.lightHub": hub({ en: "Station light hub", fa: "هاب نور ایستگاه" }),
  "weather.climate": climate({ en: "Station air", fa: "هوای ایستگاه" }, 24.1, 41),
  "weather.light": light({ en: "Station light", fa: "نور ایستگاه" }, 58.2),
  // a transmitter over 0–30 m/s and 0–360°, on the hubs' 4–20 mA inputs
  "weather.windHub": input({ en: "Wind speed", fa: "سرعت باد" }, () => 4 + (16 * windSpeed()) / 30),
  "weather.dirHub": input({ en: "Wind direction", fa: "جهت باد" }, () => 4 + (16 * windFrom()) / 360),
  "weather.wind": dev({ en: "Anemometer", fa: "بادسنج" }),
  "weather.windDir": dev({ en: "Wind vane", fa: "بادنما" }),

  // the lands' sections, as the platform's map names them, with their areas
  ...Object.fromEntries(SECTIONS.map((l) => [l.id, { name: t(l.name), product: hectares(l.rect) }])),
};
