import { maizeEdge, wheatMargin } from "./layout";
import { well, pumpPad, yardPlan, aerators } from "../farm/layout";
import { head, valves } from "../orchard/layout";

// Each key names a physical circuit. Its value is the registered workload, not
// the board address. The same names drive the scene and the tour.
export type Point = [number, number, number];
export type Cabinet = { id: string; fa: string; en: string; x: number; z: number; boards: Record<string, number> };
export const slotAt = (n: number) => [-0.437 + (n % 6) * 0.175, 2.025 - Math.floor(n / 6) * 0.193];
export const cabinets: Cabinet[] = [];
export const circuits = new Map<string, { cab: Cabinet; structure: number; slot: number }>();
function section(id: string, fa: string, en: string, x: number, z: number, boards: Record<string, number>) {
  const cab = { id, fa, en, x, z, boards: { [id + ".power"]: 86, ...boards } };
  cabinets.push(cab);
  Object.entries(cab.boards).forEach(([key, structure], slot) => {
    if (circuits.has(key)) throw Error("Duplicate circuit " + key);
    circuits.set(key, { cab, structure, slot: slot + 1 });
  });
}
const series = (name: string, count: number, model: number, first = 1) =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [name + (first + i), model]));
for (const wing of ["A", "B"])
  for (const side of [0, 1]) {
    const id = "gh" + wing,
      n = side ? "2" : "",
      production = wing === "A";
    section(
      id + (side ? "E" : "W"),
      (production ? "گلخانه " : "نشا ") + (side ? "شرق" : "غرب"),
      (production ? "Greenhouse " : "Nursery ") + (side ? "E" : "W"),
      side ? 36 : -41,
      production ? 44 : -175,
      {
        ...series(id + ".fan", 3, 88, 1 + side * 3),
        ...Object.fromEntries(["climate", "climateMid", "climatePad"].map((name) => [id + "." + name + n, 96])),
        [id + ".light" + n]: 98,
        [id + ".soil" + n]: 9,
        [id + ".lights" + n]: 88,
        [id + ".pad" + n]: 88,
        [id + ".vents" + n]: 91,
        [id + ".vents" + n + "b"]: 91,
        [id + ".haf" + n]: 91,
        ...(production
          ? { [id + ".co2" + n]: 99, [id + ".screen" + n]: 91, [id + ".fog" + n]: 88, [id + ".climateTop" + n]: 96 }
          : { [id + ".mist" + n]: 88, [id + ".curtain" + n]: 89, [id + ".benchHeat" + n]: 88 }),
      },
    );
  }
section("fert", "آبیاری", "Irrigation", 44, 62, {
  ...series("ghA.zone", 8, 88),
  "ghA.filterDp": 95,
  "ghA.feedFlow": 101,
  "ghA.irrPump": 88,
  "ghA.irrPump2": 88,
  "ghA.dosing": 88,
  "ghA.wellPump": 88,
  "ghA.wellFlow": 101,
  "ghA.fogPump": 88,
  "ghA.stockA": 102,
  "ghA.stockB": 102,
  "ghA.rawTank": 102,
  "ghA.treatedTank": 102,
  "ghA.solar": 104,
});
section("boiler", "گرمایش", "Heating", 54, 106, {
  "ghA.burner": 88,
  "ghA.heat": 91,
  "ghA.heat2": 91,
  "ghA.co2v": 88,
  "ghA.co2v2": 88,
});
section("orchard", "باغ", "Orchard", -116, 112, {
  "orchard.flow": 101,
  "orchard.pressure": 94,
  "orchard.pump": 88,
  "orchard.booster": 91,
  "orchard.filterDp": 95,
  "orchard.tank": 102,
  ...series("orchard.soil", 8, 11),
  ...series("orchard.air", 3, 96),
  ...series("orchard.frost", 2, 88),
  ...Object.fromEntries(valves.map((v, i) => ["orchard.v" + (i < 4 ? "N" : "S") + v.zone, 88])),
});
section("wheat", "گندم", "Wheat", ...wheatMargin.station, { "wheat.soil": 10, "wheat.climate": 96 });
section("maize", "ذرت", "Maize", ...maizeEdge.station, {
  "maize.pivot": 88,
  "maize.climate": 96,
  "maize.soil": 10,
  "maize.soil2": 10,
  "maize.pressure": 94,
});
section("weather", "هواشناسی", "Weather", 180, 170, {
  "weather.wind": 105,
  "weather.windDir": 106,
  "weather.climate": 96,
  "weather.solar": 104,
  "weather.rain": 107,
});
section("water", "پمپاژ", "Water hub", pumpPad.x0 + 2, pumpPad.z1 - 3, {
  "water.pump": 88,
  "water.flow": 101,
  "water.booster": 91,
  "water.pressure": 94,
  "water.valve": 88,
  "water.tank": 102,
});
section("pond", "استخر", "Pond", -51, 191, {
  "pond.level": 102,
  "pond.inlet": 88,
  "pond.temp": 109,
  "pond.flow": 101,
  "pond.feed": 88,
  ...series("pond.aerator", 4, 88),
});
for (let i = 1; i <= 3; i++)
  section("house" + i, "سالن " + i, "Poultry " + i, 444, -119 + (i - 1) * 48, {
    ["house" + i + ".air"]: 96,
    ["house" + i + ".fan"]: 88,
    ...(i === 1
      ? { "house1.co2": 99, "house1.light": 98, "house1.tray": 88, "house1.incubator": 96 }
      : i === 2
        ? { "house2.flow": 101, "house2.silo": 102, "house2.valve": 88 }
        : { "house3.belt": 88 }),
  });
for (let i = 1; i <= 2; i++)
  section("barn" + i, "دامداری " + i, "Barn " + i, 403 + (i - 1) * 64, 216, {
    ["barn" + i + ".air"]: 96,
    ["barn" + i + ".fan"]: 88,
    ["barn" + i + ".mist"]: 88,
  });
section("milk", "شیردوشی", "Milking", 406, 272, { "milk.temp": 109, "milk.cool": 88 });
section("hive", "زنبورستان", "Apiary", 465, 61, { "hive.air": 96, "hive.out": 96, "hive.heat": 88 });
section("grain", "سیلو", "Grain", 158, -174, {
  ...series("grain.air", 4, 96),
  ...series("grain.level", 4, 102),
  ...series("grain.fan", 4, 88),
});
section("cold", "سردخانه", "Cold room", -199, 99, { "orchard.cold": 109, "orchard.coldComp": 88 });
section("pack", "بسته‌بندی", "Packing", -28, 77, { "pack.line": 88, "pack.temp": 109 });

// Local coordinates on the office workbench, shared by the cable mesh and packet animation.
export const workbench: Point = [4.6, 1.08, 0];
export const patchLead: Point[] = [
  [-0.3, 0.27, 0.25],
  [-0.12, 0.071, 0.32],
  [0.27, 0.089, 0.29],
];
export const hat: Point = [130.15, 2.1, 157.25],
  fog: Point = [131.1, 2.14, 157.25];
export const antenna = (c: Cabinet): Point => [c.x + 0.66, 3.35, c.z];
// Positions of the modeled equipment in world metres.
export const terminals: Record<string, Point> = {
  "ghA.climate": [-41.55, 2.42, 36],
  "ghA.fan1": [-44.2, 2.2, 40],
  "ghA.fan3": [-47.4, 2.2, 40],
  "ghA.soil": [-41.9, 1.14, 36],
  "ghA.light": [-41, 4.35, 36],
  "ghA.lights": [-41.8, 4.54, 36],
  "ghA.screen": [-28, 6.2, -4],
  "ghA.co2": [-41.23, 2.42, 36],
  "fert.power": [44, 1.86, 62.4],
  "fert.drainEC": [52.93, 0.89, 60.57],
  "hive.scale": [460.95, 3.21, 58.4],
  "ghA.filterDp": [57.3, 1.62, 59.2],
  "ghA.feedFlow": [60.2, 1.22, 59.2],
  "ghA.zone1": [48.2, 1.62, 58.8],
  "ghA.irrPump": [55.6, 1.24, 59],
  "ghA.dosing": [48.4, 1.8, 58.4],
  "ghA.solar": [-41, 4.4, 36],
  "orchard.soil8": [-158.88, 1.33, 27],
  "orchard.flow": [-107.4, 1.8, head.filter.z + 0.6],
  "orchard.pump": [head.well.x, 1, head.well.z],
  "orchard.cold": [-200.9, 2, 103],
  "orchard.coldComp": [-205.7, 6.6, 103.5],
  "weather.wind": [184.1, 11, 163],
  "weather.rain": [189.5, 2.1, 175],
  "milk.temp": [422, 1.9, 258],
  "barn1.air": [426.25, 2.77, 224.12],
  "barn1.fan": [425, 2, 224],
  "house1.air": [461, 5.08, -124.4],
  "house1.co2": [455.43, 5.23, -123.89],
  "house1.incubator": [467, 6.04, -124],
  "house1.fan": [454.95, 5.76, -123.82],
  "house2.flow": [461.23, 5.23, -76],
  "house2.silo": [406.09, 14.21, -77.32],
  "water.flow": [well.x + 5.05, 1.56, well.z + 0.14],
  "pond.temp": [-42.8, 2.85, 186.4],
  "pond.level": [-48, 2.65, 222],
  "pond.inlet": [-48, 2.65, 222],
  "pond.feed": [-36.4, 3.8, 188],
  "pond.flow": [-49, 3, 198.75],
  "hive.air": [460.96, 3.96, 58.32],
  "hive.heat": [460.99, 3.64, 58.36],
  "pack.temp": [-17, 2, 71],
  "pack.line": [-29.65, 1.4, 67.16],
};
yardPlan.bins.forEach((b, i) => (terminals["grain.air" + (i + 1)] = [b.x, 13, b.z]));
aerators.forEach((a, i) => (terminals["pond.aerator" + (i + 1)] = [a.x, 2.5, a.z]));
// Optional interfaces have no registered SANAW structure or ESP32 slot.
const integrations = new Map([
  ["fert.drainEC", "fert"],
  ["hive.scale", "hive"],
]);
export function circuit(key: string) {
  const integration = integrations.get(key);
  if (integration) return { cab: cabinets.find((c) => c.id === integration)!, slot: 0, structure: null };

  const entry = circuits.get(key);
  if (!entry) throw Error("Unknown farm circuit " + key);
  return entry;
}
