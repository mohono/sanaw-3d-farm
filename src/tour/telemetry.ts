import { RTL } from "../story/lang";
import type { Playback } from "../story/cues";
const tr = (fa: string, en: string) => (RTL ? fa : en);
type Rule = { target: string; label: string; threshold: number; below?: boolean; icon?: string; fault?: boolean };
type Demo = {
  source: string;
  title: string;
  unit: string;
  art?: string;
  initial: number;
  sample: number;
  widget?: string;
  rule?: Rule;
  optional?: boolean;
  note?: string;
  alert?: number;
};
const fan = tr("فن", "Fan"),
  pump = tr("پمپ", "Pump"),
  valve = tr("شیر", "Valve");
const air = tr("دما و رطوبت", "Temperature & humidity");
const heat: Demo = {
  source: "ghA.climate",
  title: air,
  unit: "°C",
  initial: 26.5,
  sample: 28.3,
  widget: "relay",
  rule: { target: "ghA.fan1", label: fan, threshold: 28 },
};
const soil: Demo = {
  source: "orchard.soil8",
  title: tr("مکش خاک", "Soil tension"),
  unit: "kPa",
  initial: 18,
  sample: 24,
  widget: "soil",
};
const flow: Demo = {
  source: "ghA.feedFlow",
  title: tr("دبی آب", "Water flow"),
  unit: "m³/h",
  initial: 0,
  sample: 12.4,
  widget: "flow",
};
const zone: Demo = {
  source: "ghA.soil",
  title: tr("مکش بستر", "Root tension"),
  unit: "kPa",
  initial: 16,
  sample: 24,
  rule: { target: "ghA.zone1", label: valve, threshold: 22, icon: "electric-valve-digital" },
};
const barn: Demo = { ...heat, source: "barn1.air", rule: { ...heat.rule!, target: "barn1.fan" } };
const cold: Demo = {
  source: "orchard.cold",
  title: tr("دمای سردخانه", "Cold room"),
  unit: "°C",
  initial: 4.6,
  sample: 5.1,
  rule: { target: "orchard.coldComp", label: tr("کمپرسور", "Compressor"), threshold: 5, icon: "water-pump-digital" },
};
const brooder: Demo = { source: "house1.air", title: air, unit: "°C", initial: 31, sample: 32, widget: "brooder" };
const pond: Demo = {
  source: "pond.temp",
  title: tr("دمای آب", "Water temperature"),
  unit: "°C",
  initial: 23.2,
  sample: 23.6,
};
const power: Demo = {
  source: "fert.power",
  art: "battery",
  title: tr("باتری خورشیدی", "Solar battery"),
  unit: "V",
  initial: 12.4,
  sample: 12.6,
  note: "39 W · 81%",
};
export const demos: Record<string, Demo> = {
  "greenhouse-irrigation/0": {
    source: "ghA.filterDp",
    title: tr("افت فشار", "Filter ΔP"),
    unit: "bar",
    initial: 0.25,
    sample: 0.62,
    widget: "filter",
    alert: 0.5,
  },
  "greenhouse-irrigation/1": { ...zone, rule: undefined, note: "560 W/m²" },
  "greenhouse-irrigation/2": zone,
  "greenhouse-irrigation/3": { ...flow, sample: 0.12, alert: 0.1 },
  "fertigation/0": flow,
  "fertigation/1": {
    source: "fert.drainEC",
    title: tr("هدایت زه‌آب", "Drain EC"),
    initial: 2,
    sample: 2.4,
    unit: "mS/cm",
    widget: "drain",
    optional: true,
  },
  "climate/0": heat,
  "climate/1": { ...heat, widget: "climate", rule: undefined },
  "climate/2": {
    source: "ghA.light",
    title: tr("شدت نور", "Illuminance"),
    unit: "klx",
    initial: 31.5,
    sample: 41.5,
    rule: { target: "ghA.screen", label: tr("پرده", "Shade"), threshold: 40, icon: "roof-hatch-digital" },
  },
  "climate/3": {
    source: "ghA.light",
    title: tr("نور داخل", "Indoor light"),
    unit: "klx",
    initial: 41.5,
    sample: 31.5,
    rule: { target: "ghA.lights", label: tr("نور مکمل", "LED"), threshold: 35, below: true, icon: "grow-lamp-digital" },
  },
  "energy/0": power,
  "energy/1": {
    ...power,
    rule: { target: "ghA.irrPump", label: pump, threshold: 12.5, icon: "water-pump-digital", fault: true },
  },
  "orchard-irrigation/0": {
    ...soil,
    widget: "command",
    rule: { target: "orchard.pump", label: pump, threshold: 22, icon: "water-pump-digital" },
  },
  "orchard-irrigation/1": soil,
  "orchard-irrigation/2": { ...flow, source: "orchard.flow", sample: 10.8 },
  "field-intelligence/0": {
    source: "weather.wind",
    art: "wind",
    title: tr("باد", "Wind"),
    unit: "m/s",
    initial: 3,
    sample: 4.9,
    note: "290° · 24.1 °C",
  },
  "field-intelligence/1": {
    source: "weather.rain",
    art: "rain",
    title: tr("بارش", "Rainfall"),
    unit: "mm",
    initial: 1,
    sample: 2,
  },
  "milk/3": {
    ...cold,
    source: "milk.temp",
    title: tr("دمای شیر", "Milk tank"),
    initial: 4.2,
    sample: 4.6,
    rule: undefined,
  },
  "barn/0": { ...barn, widget: "airTemp", rule: undefined },
  "barn/1": barn,
  "poultry-climate/0": brooder,
  "poultry-climate/1": brooder,
  "poultry-climate/2": {
    source: "house1.co2",
    title: "CO₂",
    unit: "ppm",
    initial: 402,
    sample: 436,
    widget: "air",
    optional: true,
  },
  "poultry-climate/3": { ...brooder, source: "house1.incubator", initial: 37.2, sample: 37.5, widget: "airTemp" },
  "poultry-climate/4": {
    ...brooder,
    source: "house1.incubator",
    initial: 37.2,
    sample: 37.5,
    widget: "incubator",
    optional: true,
  },
  "poultry-climate/5": {
    ...heat,
    source: "house1.air",
    rule: { target: "house1.fan", label: fan, threshold: 28, fault: true },
  },
  "feed/0": { ...flow, source: "house2.flow", sample: 0.102 },
  "feed/1": {
    source: "house2.silo",
    title: tr("سطح دان", "Feed silo"),
    unit: "m",
    initial: 1.26,
    sample: 1.32,
    widget: "silo",
  },
  "pond/0": { ...pond, widget: "pond", optional: true },
  "pond/2": {
    source: "pond.level",
    art: "level",
    title: tr("فاصله تا سطح", "Water surface distance"),
    unit: "m",
    initial: 0.42,
    sample: 0.55,
    rule: { target: "pond.inlet", label: valve, threshold: 0.5, icon: "electric-valve-digital" },
  },
  "aeration/0": { ...pond, rule: { target: "pond.aerator1", label: tr("هواده", "Aerator"), threshold: 23.5 } },
  "aeration/1": { ...flow, source: "pond.flow", sample: 14 },
  "aeration/2": { ...pond, rule: { target: "pond.feed", label: tr("غذاده", "Feeder"), threshold: 23.5 } },
  "hive/0": {
    source: "hive.scale",
    title: tr("ترازوی کندو", "Hive scale"),
    unit: "kg",
    initial: 42,
    sample: 43.2,
    widget: "hive",
    optional: true,
  },
  "hive/1": { ...brooder, source: "hive.air", initial: 33.6, sample: 34, widget: "hiveAir" },
  "hive/2": {
    source: "hive.air",
    title: air,
    initial: 34,
    sample: 33.6,
    unit: "°C",
    widget: "relay",
    rule: {
      target: "hive.heat",
      label: tr("هیتر", "Heater"),
      threshold: 33.8,
      below: true,
      icon: "stand-heater-digital",
    },
  },
  "storage/0": { ...brooder, source: "grain.air1", initial: 27, sample: 27.5, widget: "airTemp" },
  "storage/2": cold,
  "delivery/0": {
    ...cold,
    source: "pack.temp",
    title: tr("دمای بارگیری", "Loading temperature"),
    initial: 4.1,
    sample: 4.6,
    rule: undefined,
  },
};
export const duration = (demo: Demo) => (demo.rule ? 13 : 7);
// These indices also select the bilingual stage labels in LiveDemo.
function phaseAt(t: number, hasRule: boolean, triggered: boolean) {
  if (t < 1) return 0; // Field sample
  if (t < 2) return 1; // Cabinet
  if (t < 2.8) return 2; // HAT
  if (t < 3.5) return 3; // Fog
  if (!hasRule || t < 4.8) return 4; // Widget receipt
  if (!triggered) return 8;
  if (t < 7) return 5; // Command in flight
  if (t < 9) return 6; // Feedback in flight
  return 7;
}

// Receipt, evaluation, command, equipment movement and state return are
// independent milestones. The UI never supplies feedback to the rule.
export function evaluate(d: Demo, t: number, alternate = false) {
  const r = d.rule,
    input = alternate ? d.initial : d.sample;
  const pass = r && (r.below ? input < r.threshold : input > r.threshold);
  const acted = !!pass && t >= 7,
    reported = !!pass && t >= 9,
    fault = reported && !!r?.fault;
  const cooled = reported && r?.target === "ghA.fan1" && t >= 11.5;
  const phase = phaseAt(t, !!r, !!pass);
  const received = phase >= 4;
  const v = received && !cooled ? input : d.initial;
  const fmt = (n: number) => n + " " + d.unit;
  const active = phase >= 5 && phase <= 7 && r ? r.target : d.source;
  const state: Playback = { on: {}, since: {}, level: {} };
  if (r) {
    state.on[r.target] = acted && !r.fault;
    state.since[r.target] = acted ? t - 7 : 0;
    if (r.target === "ghA.screen") state.level[r.target] = acted ? 0.62 : 0;
  }
  const command =
    phase === 5
      ? tr("فرمان", "Command")
      : r?.fault
        ? tr("بدون بازخورد", "No feedback")
        : r?.target === "ghA.screen"
          ? "62 %"
          : r?.icon === "electric-valve-digital"
            ? tr("باز", "Open")
            : tr("روشن", "On");
  const value = phase === 5 || phase === 6 ? (r?.label ?? "") + " · " + command : fmt(input);
  const event = { t, phase, active, source: d.source, target: r?.target, value };
  const irrigating = reported && r?.target === "ghA.zone1";
  const design = irrigating ? "zone" : (d.widget ?? (r ? "command" : "readout"));
  const airValue = v + " °C  " + (v === 26.5 ? 59 : 58) + " %";
  const rows: Record<string, string[]> = {
    zone: ["ON 1 180", t >= 11 ? "12.4 m³/h" : "0 m³/h", "3,185 m³"],
    filter: ["3.12 → " + (3.12 - v).toFixed(2), v.toFixed(2) + " bar"],
    climate: [v + " °C", "58 %", "436 ppm"],
    airTemp: [airValue],
    brooder: [airValue, "20 lx  18 h"],
    hiveAir: [airValue, "28.3 °C  58 %"],
    hive: [fmt(v), (v - 42).toFixed(1) + " kg"],
    incubator: [airValue, (received ? "45" : "0") + "°"],
    air: ["CO₂   " + v + " ppm", "NH₃     8 ppm"],
    soil: ["30 cm   " + v + " kPa", "60 cm   31 kPa", "90 cm   36 kPa"],
    flow: [fmt(v), d.source === "orchard.flow" ? "537 m³" : "3,185 m³"],
    pond: ["7.10 mg/L", fmt(v), "7.49", "83.7%"],
    drain: ["EC 2.0 → " + v + " mS/cm", "pH 5.9  20 %"],
    silo: [fmt(v), "FEED    " + (received ? 76 : 78) + "%"],
  };
  const reading = fmt(v),
    sample = rows[design] ?? [design === "relay" ? airValue : reading, reported ? "1" : "0"];
  return {
    irrigating,
    state,
    event,
    received,
    pass,
    acted,
    reported,
    cooled,
    fault,
    reading,
    design,
    sample,
    extra: {
      art: d.art ?? (d.unit === "kPa" ? "moisture" : d.unit === "°C" ? "thermometer" : "probe"),
      target: r?.target,
      label: r?.fault ? r.label + " " + tr("رله", "relay") : r?.label,
      icon: r?.icon ?? "exhaust-fan-digital",
      rows: d.note ? [[tr("همراه", "Also"), d.note]] : [],
    },
  };
}
