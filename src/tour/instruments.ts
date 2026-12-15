import { passWidth } from "../farm/layout";
import { V_CUT, V_RUN, V_TURN } from "../farm/route";
import { gh } from "../greenhouse/climate";
import { MathUtils } from "three";
import { pondAt } from "../farm/pondSim";
import { population } from "../farm/fishSim";

type Title = [string, string];
type Rows = (seconds: number, input?: number) => string[];
function meter(title: Title, rows: string[] | Rows) {
  return { title, read: typeof rows === "function" ? rows : () => rows };
}

export const relay = (t: number) => t % 8 >= 3;
export const heating = (t: number) => t % 8 < 4;
export const angle = (t: number) => (Math.PI / 4) * Math.sin(t * 1.23);
const cycle = (v: number) => v - Math.floor(v);
const ramp = (v: number) => MathUtils.smoothstep(v, 0, 1);
export const milking = (t: number) => ramp((cycle(t / 8) - 0.115) * 6) * ramp((0.904 - cycle(t / 8)) * 6);
export const speedLabel = (v: number) => (v * 3.6).toFixed(1) + " km/h";
export const fishLengthCm = (size: number) => Math.round(size * 77);
const lengths = population.map(fish => fishLengthCm(fish.size));
export const plotYield = [22, 16, 20, 24];
export const plotIndex = [0.72, 0.39, 0.61, 0.77];
function plotRows(values: number[], unit = "") {
  return [values.slice(0, 2).join(" · ") + unit, values.slice(2).join(" · ") + unit];
}

// The instrument and the dashboard recorder read the same channel. The optional
// input comes from the live machine, with a repeatable sample for recordings.
function climateReadings(c: number) {
  const count = [0, 1, 2].filter((k) => gh.fanSpeed[c * 3 + k] > 2).length;
  return [
    gh.mode[c] === 0 ? "Fans + pads" : "Vents + fog",
    count + "/3",
    Math.round(gh.padWet[c] * 100) + "%",
    Math.round(gh.vent[c] * 100) + "%",
    Math.round(gh.screen[c] * 100) + "%",
    gh.gate[c] > 0.1 ? "ON" : "OFF",
  ];
}

export const instruments = {
  well: meter(["کنتور چاه", "Well flowmeter"], (t, enabled = 1) => {
    const f = Math.floor(t);
    const flow = enabled ? 188 + Math.sin(f * 0.13) * 1.6 + Math.sin(f * 0.71) * 0.6 : 0;
    return [flow.toFixed(1) + " m³/h", (48213 + (f * 188) / 3600).toFixed(1) + " m³"];
  }),
  pond: meter(["کیفیت آب", "Pond probes"], (t) => {
    const s = pondAt(t);
    return [s.oxygen.toFixed(2) + " mg/L", s.temperature.toFixed(1) + " °C", s.ph.toFixed(2), s.level.toFixed(1) + "%"];
  }),
  inlet: meter(["تجهیزات استخر", "Pond equipment"], (t) => {
    const s = pondAt(t);
    return [s.resting ? "3 / 4" : "4 / 4", s.feeding ? "FEED" : "IDLE", s.inlet ? "OPEN" : "CLOSED"];
  }),
  tomato: meter(["اقلیم گوجه", "Tomato climate"], () => climateReadings(0)),
  cucumber: meter(["اقلیم خیار", "Cucumber climate"], () => climateReadings(1)),
  climate: meter(["اقلیم گلخانه", "Greenhouse"], ["28.3 °C", "58 %", "436 ppm"]),
  zones: meter(["عملکرد قطعه‌ها", "Plot yield"], plotRows(plotYield, " t/ha")),
  ndvi: meter(["پوشش گیاهی", "Vegetation index"], plotRows(plotIndex)),
  passes: meter(["گذر کمباین", "Combine pass"], [passWidth.toFixed(2) + " m", ...[V_CUT, V_TURN, V_RUN].map(speedLabel)]),
  camera: meter(["دوربین زیر آب", "Underwater camera"], (t) => [
    String(population.length), "10 cm", "≈ " + lengths[Math.floor(t) % lengths.length] + " cm",
    Math.min(...lengths) + "–" + Math.max(...lengths) + " cm",
  ]),
  pasture: meter(["موقعیت دام", "Pasture tracking"], ["218", "11 h", "480 min"]),
  root: meter(["ناحیهٔ ریشه", "Root zone"], ["24 kPa", "3 kg/m³"]),
  airStore: meter(["هوای سیلو", "Silo air"], ["17.1 g/m³", "8.9 g/m³", "8.2 g/m³"]),
  irrigation: meter(["بوستر باغ", "Orchard booster"], ["70 %", "1,080 s", "0.0 m³/h"]),

  demand: meter(["نیاز آبی", "Water demand"], ["560 W/m²", "VWC 29 %"]),
  fruit: meter(["پیش‌بینی برداشت", "Harvest forecast"], ["8 ×  62 mm", "0.96 kg  +4 d"]),
  lights: meter(["نور مکمل", "Grow lights"], (t) => ["31.5 / 41.5 klx", "LED  " + Number(t % 7 < 5)]),
  drain: meter(["ورودی و زه‌آب", "Feed → Drain"], ["EC 2.0 → 2.4 mS/cm", "pH 5.9  20 %"]),
  filter: meter(["فیلتر", "Filter · ΔP"], ["3.12 → 2.50", "0.62 bar !"]),
  motor: meter(["برق و بازخورد", "Power · Feedback"], (t) => ["39 W  81 %", "12.6 V", "R1 1  →  M1 " + Number(t % 6 > 4)]),
  zone: meter(["نوبت آبیاری", "Zone schedule"], (t, zone = t % 12 < 8 ? 0 : -1) =>
    zone < 0 ? ["IDLE", "0.0 m³/h", "3,185 m³"] : ["Z " + (zone + 1) + "   180 s", "12.4 m³/h", "3,185 m³"],
  ),
  relay: meter(["حسگر و رله", "DHT22 · Relay"], (t) => [
    relay(t) ? "28.3 °C  58 %" : "26.5 °C  59 %",
    relay(t) ? "R1 → FAN  1" : "R1 → FAN  0",
  ]),
  power: meter(["پاور و باتری", "Power · Battery"], ["39 W  12.6 V", "81 %"]),
  gateway: meter(["ارتباط", "Gateway · GSM"], (t) => ["LoRa → GW", "SIM  " + Math.floor(t % 99) + " TX"]),
  twin: meter(["دوقلوی دیجیتال", "Digital twin"], (t) => [
    "DHT22 → R1  " + Number(relay(t)),
    "OTA  " + Math.min(100, Math.floor((t % 9) * 13)) + " %",
  ]),
  security: meter(["امنیت", "Security"], ["CAM 01 · 02", "ACL  ✓"]),
  ventilation: meter(["وضعیت تهویه", "Ventilation"], (t) => [
    relay(t) ? "28.3 °C" : "26.5 °C",
    relay(t) ? "FAN 1" : "FAN 0",
    relay(t) ? "RH 58 %" : "RH 59 %",
  ]),
  model: meter(["مدل دستگاه", "Device model"], ["DHT22 · T  °C", "RH  %  → R1", "SET  0 / 1"]),
  shift: meter(["گزارش شیفت", "Shift log"], (t) => ["R1  " + Math.floor(t / 8) + " ×", relay(t) ? "R1  1" : "R1  0"]),
  soil: meter(["مکش خاک", "Soil tension"], ["30 cm   24 kPa", "60 cm   31 kPa", "90 cm   36 kPa"]),
  pests: meter(["تله و علف هرز", "Trap & weeds"], ["7 d  3 → 16", "9 / m²"]),
  apples: meter(["نمونهٔ رسیدگی", "Ripeness sample"], ["27 ×  74 mm", "A → B → C"]),
  seed: meter(["بذر", "Seed"], (t) => [t % 8 < 4 ? "A → B" : "B → A", (t % 8 < 4 ? 160 : 125) + " kg/ha"]),
  fertilizer: meter(["کود", "Fertilizer"], (t) => [t % 8 < 4 ? "A → B" : "B → A", (t % 8 < 4 ? 84 : 50) + " kg/ha"]),
  spray: meter(["پاشش", "Spray"], (t) => [t % 8 < 4 ? "A → B" : "B → A", (t % 8 < 4 ? 135 : 80) + " L/ha"]),
  service: meter(["سرویس موتور", "Engine service"], ["498 / 500 h", "1800 rpm  75 kW", "48 L / 6 ha"]),
  weather: meter(["هواشناسی", "Weather"], ["24.1 °C  41 %", "4.9 m/s  290°", "0.0 mm"]),
  water: meter(["حجم آبیاری", "Zone volume"], (t) => ["534.0 m³", (534 + Math.min(3, (t % 15) * 0.3)).toFixed(1) + " m³"]),
  grain: meter(["هوای سیلو و دانه", "Air · Grain"], ["27.5 °C  64 % RH", "H₂O  13.2 %"]),
  gnss: meter(["هدایت ماهواره‌ای", "GNSS"], (_t, speed = V_CUT) => ["Δ  8 cm", speedLabel(speed)]),
  print: meter(["ترازو و چاپگر", "Scale · Print"], ["2.00 kg  A17", "QC  A"]),
  lot: meter(["سابقهٔ سری", "Lot history"], (t) => (t % 6 < 3 ? ["QR  A17", "GH-A  →  QC A"] : ["A17  ✓", "4.6 °C"])),
  grade: meter(["درجه‌بندی", "Optical grade"], (t, belt = t * 0.35) => ["A  62 mm", "N  " + Math.floor((belt * 8) / 2.47)]),
  wash: meter(["شست‌وشو و خشک‌کن", "Wash · Dry"], ["1,200 kg/h", "M1 → M2"]),
  expiry: meter(["اولویت خروج", "First expiry"], ["A17   2 d", "A18   5 d"]),
  cargo: meter(["زنجیرهٔ سرد", "Cold chain"], ["A17  4.6 °C", "30 km · 30 min"]),
  rfid: meter(["پروندهٔ دام", "RFID · 204"], ["38.5 °C   OK", "10 L   D +42"]),
  weight: meter(["روند وزن دام", "Weight · 204"], ["420 → 441 kg", "+0.70 kg/d"]),
  collar: meter(["گردنبند دام", "Collar · 218"], ["REST   11 h", "CHEW  480 min"]),
  visits: meter(["هشدار آخور", "Alert · 215"], ["8 → 5 / d", "CHECK   215"]),
  calving: meter(["تقویم زایش", "Breeding · 209"], ["AI   06/04", "DUE  11/01"]),
  barn: meter(["تهویهٔ دامداری", "Barn · DHT22"], (t) => [
    "28.3 °C   58%",
    cycle(t / 10) < 0.4 ? "THI 77  FAN 1" : "THI 77  FAN 2",
  ]),
  milk: meter(["تولید شیر", "Yield · 204"], (t) => ["12 → 10 L", milking(t) > 0.9 ? "2.3 L/min" : "ARM   AUTO"]),
  tank: meter(["مخزن شیر", "Milk tank"], ["4.6 °C", "COOL   ON"]),
  scc: meter(["آزمون شیر", "Milk test"], ["SCC / mL", "150,000"]),
  brooder: meter(["مادر مصنوعی", "Brooder · D 03"], ["32 °C    RH 58%", "20 lx   18 h"]),
  incubator: meter(["چرخش تخم", "Incubator"], (t) => [
    "37.5 °C  RH 55%",
    Math.round((angle(t) * 180) / Math.PI) + "°   FAN  ON",
  ]),
  fan: meter(["هشدار فن", "Fan feedback"], (t) => [
    "FAN 1   CMD ON",
    cycle(t / 10) < 0.7 ? "RUN    760 rpm" : "ALARM    0 rpm",
  ]),
  air: meter(["کیفیت هوا", "Air & litter"], ["CO₂   436 ppm", "NH₃     8 ppm"]),
  hive: meter(["ترازوی کندو", "Scale · H136"], ["43.2 kg", "+1.2 kg"]),
  hiveAir: meter(["داخل و بیرون", "Hive / air"], ["34°C  59%", "28.3°C  58%"]),
  heater: meter(["ترموستات", "Heater"], (t) => [heating(t) ? "ON  33.6 °C" : "OFF 34.0 °C"]),
  sound: meter(["صدا و لرزش", "Vibration"], ["220 Hz  +6 dB"]),
  entries: meter(["شمارنده", "Entry / h"], ["120 → 80"]),
  queen: meter(["پروندهٔ کندو", "H135 · 14/06"], ["QUEEN  OK", "HONEY  8.2 kg"]),
  inspect: meter(["اولویت بازدید", "Inspect first"], ["1  H136   ↓ IN", "2  H112   ↓ kg", "3  H084   ↑ T"]),
  egg: meter(["درجه‌بندی", "Optical grader"], (t) => [
    cycle((t * 1.25 - 8) / 4) < 0.24 ? "CRACK   →   B" : "GRADE A · 62 g",
    "DAY  18 / 900   2%",
  ]),
  silo: meter(["سطح دان", "Silo distance"], ["1.32 m", "FEED    76%"]),
  drinker: meter(["دبی آب", "Water line"], (t) => [(1.7 + 0.22 * Math.sin(t)).toFixed(2) + " L/min", "VALVE  ON"]),
  scale: meter(["توزین خودکار", "Flock scale"], ["1.50 kg", "CV 8%   σ 0.12"]),
  flock: meter(["توزیع گله", "Bird tracking"], ["ZONE 2", "CAM 02   REC"]),
  fcr: meter(["رشد و تلفات", "Feed conversion"], ["1,600 / 1,000", "FCR 1.60   † 0"]),
  chemistry: meter(
    ["آزمایش آب", "Water tests"],
    ["EC 480 µS/cm · 6 NTU", "TDS 310 mg/L · 0.3 ppt", "TAN 0.12 mg/L", "NO₂-N 0.03 mg/L"],
  ),
  growth: meter(["رشد ماهی", "Growth"], (t, time = t) => [
    population.length + " × 600 g",
    population.length * 0.6 + " kg · FCR 1.4",
    "9.6 kg/day",
    pondAt(time).feeding ? "● FEED" : "○ IDLE",
  ]),
  filterPump: meter(["گردش آب", "Recirculation"], ["14 m³/h", "1.5 kW"]),
  cold: meter(["کنترل سردخانه", "Cold room"], (t, door = Number(t % 12 > 6)) => [
    t % 12 > 6 ? "5.1 °C  82 %" : "4.6 °C  84 %",
    "M1  " + Number(t % 12 > 6) + "   300 s",
    "D1  " + door,
  ]),
} as const;
export type Station = keyof typeof instruments;
