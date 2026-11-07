import { local, t, type Tx } from "./lang";

// What each SANAW device reports, field by field, as its command structure has it: the fields of its
// "receive data" packet, their units, precision and range, from the hardware's registry
// (~/Projects/Hardware/cmdStructure-v4.xlsx; the platform reads the same registry). A reading is one
// such packet: a row of numbers, one per field. Units are written as the platform writes them; the
// field names are the registry's, with the main site's Persian words where it has them.

export type Field = { name: Tx; unit?: string; dp: number; min: number; max: number };
export type Structure = { id: number; name: Tx; fields: Field[] };

const f = (en: string, fa: string, unit: string | undefined, dp: number, min: number, max: number): Field => ({ name: { en, fa }, unit, dp, min, max });

/** The inputs every Relay, Drive and input-mode Sensor Hub reports first. */
const INPUTS = [
  f("Input Voltage", "ولتاژ ورودی", "V", 1, 0, 30),
  f("Analog Input", "ورودی آنالوگ", undefined, 2, 0, 65534),
  f("Limit Switch 1", "لیمیت‌سوییچ ۱", undefined, 0, 0, 1),
  f("Limit Switch 2", "لیمیت‌سوییچ ۲", undefined, 0, 0, 1),
  f("Digital Input AC/DC 1", "ورودی دیجیتال ۱", undefined, 0, 0, 1),
  f("Digital Input AC/DC 2", "ورودی دیجیتال ۲", undefined, 0, 0, 1),
];

export const STRUCTURES: Record<number, Structure> = {
  86: {
    id: 86,
    name: { en: "SMPS V2", fa: "واحد برق خورشیدی" },
    fields: [
      f("Input (Solar) Voltage", "ولتاژ پنل", "V", 1, 0, 45),
      f("Solar Current", "جریان پنل", "A", 1, 0, 2),
      f("Solar Power", "توان پنل", "W", 0, 0, 90),
      f("Battery Voltage", "ولتاژ باتری", "V", 1, 0, 30),
      f("Output Current", "جریان خروجی", "A", 2, 0, 2.5),
      f("Output Power", "توان خروجی", "W", 0, 0, 60),
      f("Battery Percentage", "درصد باتری", "%", 0, 0, 100),
      f("Case Temperature", "دمای بدنه", "°C", 1, 0, 100),
      f("Output Fuse", "فیوز خروجی", undefined, 0, 0, 1),
      f("Charge Status", "وضعیت شارژ", undefined, 0, 0, 1),
      f("Safety Switch Status", "کلید ایمنی", undefined, 0, 0, 1),
      f("Over Heat", "دمای بیش از حد", undefined, 0, 0, 1),
    ],
  },
  87: { id: 87, name: { en: "Non-Prob", fa: "هاب ورودی" }, fields: INPUTS },
  88: {
    id: 88,
    name: { en: "Actuator Single Fixed V2", fa: "رلهٔ تک" },
    fields: [...INPUTS, f("Relay", "رله", undefined, 0, 0, 1), f("Remaining Time", "زمان باقی‌مانده", "s", 0, 0, 65534), f("Relay State 2", "وضعیت رلهٔ ۲", undefined, 0, 0, 1)],
  },
  // the same relay board in its two-channel modes: forward/reverse for a motor (89), a short pulse either way for a latching valve (90); Relay reads 0 stop, 1 one way, 2 the other
  89: {
    id: 89,
    name: { en: "Actuator Double Fixed V2", fa: "رلهٔ دوطرفه" },
    fields: [...INPUTS, f("Relay", "رله", undefined, 0, 0, 2), f("Remaining Time", "زمان باقی‌مانده", "s", 0, 0, 65534), f("Relay State 2", "وضعیت رلهٔ ۲", undefined, 0, 0, 2), f("Last State", "آخرین وضعیت", undefined, 0, 0, 2)],
  },
  90: {
    id: 90,
    name: { en: "Actuator Double Chirp V2", fa: "رلهٔ پالسی شیر" },
    fields: [...INPUTS, f("Relay", "رله", undefined, 0, 0, 2), f("Remaining Time", "زمان باقی‌مانده", "s", 0, 0, 65534), f("Relay State 2", "وضعیت رلهٔ ۲", undefined, 0, 0, 2), f("Last State", "آخرین وضعیت", undefined, 0, 1, 2)],
  },
  91: {
    id: 91,
    name: { en: "Actuator Drive Power", fa: "درایو" },
    fields: [...INPUTS, f("Percent", "درصد", "%", 0, 0, 100), f("Remaining Time", "زمان باقی‌مانده", "s", 0, 0, 65534), f("Percent Second", "درصد دوم", "%", 0, 0, 100)],
  },
  94: { id: 94, name: { en: "Single Pressure V2", fa: "فشار" }, fields: [f("Pressure", "فشار", "bar", 2, 0, 10)] },
  95: {
    id: 95,
    name: { en: "Double Pressure V2", fa: "فشار دوگانه" },
    fields: [f("Pressure 1", "فشار ۱", "bar", 2, 0, 10), f("Pressure 2", "فشار ۲", "bar", 2, 0, 10), f("Pressure Difference", "اختلاف فشار", "bar", 2, 0, 10)],
  },
  96: {
    id: 96,
    name: { en: "DHT22 V2", fa: "اقلیم" },
    fields: [
      f("Temperature", "دما", "°C", 1, -50, 300),
      f("Relative Humidity", "رطوبت نسبی", "%", 0, 0, 100),
      f("Absolute Humidity", "رطوبت مطلق", "g/m³", 1, 0, 100),
      f("Actual Vapor Pressure", "فشار بخار واقعی", "kPa", 2, 0, 150),
      f("Saturation Vapor Pressure", "فشار بخار اشباع", "kPa", 2, 0, 150),
      f("Dew Point", "نقطهٔ شبنم", "°C", 1, -50, 300),
      f("Heat Index", "شاخص گرما", "°C", 1, -50, 300),
    ],
  },
  98: { id: 98, name: { en: "Lux sensor", fa: "نور" }, fields: [f("Light", "شدت نور", "klx", 1, 0, 120)] },
  99: { id: 99, name: { en: "Carbon Dioxide Sensor", fa: "دی‌اکسید کربن" }, fields: [f("Carbon Dioxide", "دی‌اکسید کربن", "ppm", 0, 0, 2000)] },
  101: { id: 101, name: { en: "Flowmeter", fa: "دبی" }, fields: [f("Instantaneous Flow", "دبی لحظه‌ای", "m³/h", 1, 0, 1000), f("Last Volume", "حجم تجمعی", "m³", 0, 0, 1000000)] },
  102: { id: 102, name: { en: "Level measurement (m)", fa: "سطح (متر)" }, fields: [f("Distance", "فاصله تا سطح", "m", 2, 0, 6)] },
  103: { id: 103, name: { en: "Level measurement (%)", fa: "سطح مخزن" }, fields: [f("Percentage", "درصد پر بودن", "%", 0, 0, 100)] },
  9: { id: 9, name: { en: "Soil Tensiometer Single V2", fa: "رطوبت خاک" }, fields: [f("Depth Tension", "کشش رطوبتی خاک", "kPa", 0, 0, 200)] },
  11: {
    id: 11,
    name: { en: "Soil Tensiometer Triple V2", fa: "رطوبت خاک سه‌عمقی" },
    fields: [f("Depth Tension 1", "کشش رطوبتی · عمق ۱", "kPa", 0, 0, 200), f("Depth Tension 2", "کشش رطوبتی · عمق ۲", "kPa", 0, 0, 200), f("Depth Tension 3", "کشش رطوبتی · عمق ۳", "kPa", 0, 0, 200)],
  },
  10: { id: 10, name: { en: "Soil Tensiometer Double V2", fa: "رطوبت خاک" }, fields: [f("Depth Tension 1", "کشش رطوبتی · عمق ۱", "kPa", 0, 0, 200), f("Depth Tension 2", "کشش رطوبتی · عمق ۲", "kPa", 0, 0, 200)] },
};

/** A field's value as the platform writes it: its precision, its unit, the visitor's digits. */
export function formatField(field: Field, v: number) {
  const x = Math.min(Math.max(v, field.min), field.max);
  return local(field.unit ? `${x.toFixed(field.dp)} ${field.unit}` : x.toFixed(field.dp));
}
export const fieldName = (field: Field) => t(field.name);

/** Clamp each field of a row to its range and round it to its precision, as the device sends it. */
export function clean(id: number, row: number[]) {
  const s = STRUCTURES[id];
  return s ? row.map((v, i) => (s.fields[i] ? +Math.min(Math.max(v, s.fields[i].min), s.fields[i].max).toFixed(s.fields[i].dp) : v)) : row;
}

// ── the rows each kind of device sends ──

/** A Climate Probe's packet from its temperature and humidity: the rest worked out as the probe does (Magnus, Rothfusz). */
export function climateRow(T: number, RH: number) {
  const g = (17.62 * T) / (243.12 + T);
  const svp = 0.6112 * Math.exp(g);
  const avp = (svp * RH) / 100;
  const ah = (2167 * avp) / (273.15 + T);
  const lg = Math.log(Math.max(RH, 1) / 100) + g;
  const dew = (243.12 * lg) / (17.62 - lg);
  let hi = T;
  if (T >= 26.7) {
    const F = T * 1.8 + 32, R = RH;
    const hf = -42.379 + 2.04901523 * F + 10.14333127 * R - 0.22475541 * F * R - 0.00683783 * F * F - 0.05481717 * R * R + 0.00122874 * F * F * R + 0.00085282 * F * R * R - 0.00000199 * F * F * R * R;
    hi = (hf - 32) / 1.8;
  }
  return clean(96, [T, RH, ah, avp, svp, dew, hi]);
}

/** A Relay Controller's packet: its inputs (a steady 24 V supply), its relay, and the time left on its timer. */
export const relayRow = (on: boolean, remaining = 0) => clean(88, [24.1, 0, 0, 0, 0, 0, on ? 1 : 0, remaining, 0]);
/** A two-channel relay's packet (89, 90): its relay (0 stopped, 1 one way, 2 the other), time left, its last state; the limit switches say when a motor is at an end. */
export const relay2Row = (id: 89 | 90, state: 0 | 1 | 2, remaining = 0, last: 0 | 1 | 2 = 1, limits: [0 | 1, 0 | 1] = [0, 0]) => clean(id, [24.1, 0, limits[0], limits[1], 0, 0, state, remaining, 0, last]);
/** A Sensor Hub with no probe, reading contacts on its digital inputs (a door: 1 open). */
export const contactRow = (a: boolean, b = false) => clean(87, [24.0, 0, 0, 0, a ? 1 : 0, b ? 1 : 0]);
/** A Variable Drive Controller's packet: its inputs and the level it runs at. */
export const driveRow = (pct: number, limits: [0 | 1, 0 | 1] = [0, 0]) => clean(91, [24.1, 0, limits[0], limits[1], 0, 0, pct, 0, 0]);
/** A Sensor Hub's packet in input mode: its supply and its 4–20 mA input, as read. */
export const inputRow = (mA: number) => clean(87, [24.0, mA, 0, 0, 0, 0]);
/** A Solar Power Unit's packet on a July evening: the panel's yield falling, the bank near full. */
export function solarRow(k: number) {
  const sv = 18.4 + k * 0.6, sa = 0.38 + k * 0.05;
  const bv = 26.8 + k * 0.1, oa = 0.42 + k * 0.03;
  return clean(86, [sv, sa, sv * sa, bv, oa, bv * oa, 92 + k, 31.5 + k, 0, 1, 0, 0]);
}

/** The numbers in a recording's reading ("27.9 °C · 60 %", "75.8 % full", "2.6 m³/h"), in order. */
export const numbersIn = (v: string) => [...v.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
