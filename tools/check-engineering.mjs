import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "vite";

const read = path => JSON.parse(readFileSync(path, "utf8"));
const registry = read("src/tour/registry.json");
const device = id => registry.find(d => d.id === id).fields.map(f => f.value);

const vite = await createServer({ cacheDir: "node_modules/.vite-checks",
  server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom",
  logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] },
});

try {
  const { steps } = await vite.ssrLoadModule("/src/tour/scenario.ts");
  const { sample: introSample } = await vite.ssrLoadModule("/src/tour/intro.ts");
  const { engineering } = await vite.ssrLoadModule("/src/tour/engineering.ts");
  const { population } = await vite.ssrLoadModule("/src/farm/fishSim.ts");
  const { pondAt } = await vite.ssrLoadModule("/src/farm/pondSim.ts");
  const prose = id => steps.find(s => s.id === id).topics.map(t => t.detail.en).join(" ");
  assert.equal(steps.length, 28);
  assert.equal(steps.flatMap(s => s.topics).length, 77);
  assert.deepEqual(engineering("unknown"), []);
  for (const step of steps) {
    const rows = engineering(step.id);
    assert(rows.length, step.id);
    for (const { en, fa } of [...step.topics.map(t => t.detail), ...rows]) {
      assert.match(fa, /[آ-ی]/u, step.id);
      assert.match(en, /[a-z]/, step.id);
      assert(!/[:;؛]/u.test(en + fa), step.id);
    }
    for (const { formula } of rows) assert.match(formula, /[=≈] [+-]?\d/, step.id);
  }

  const { demos, evaluate } = await vite.ssrLoadModule("/src/tour/telemetry.ts");
  const sample = key=>evaluate(demos[key],4).sample;
  const [inlet, outlet, drop] = device(95);
  assert.deepEqual(sample("greenhouse-irrigation/0"),[`${inlet} → ${outlet.toFixed(2)}`,`${drop} bar`]);
  assert.equal((inlet - outlet).toFixed(2), drop.toFixed(2));
  assert(sample("orchard-irrigation/1").every((v,i)=>v.endsWith(device(11)[i]+" kPa")));
  assert(prose("orchard-irrigation").includes("24, 31 and 36 kPa"));
  assert.equal(device(101)[1],3185);
  assert.match(prose("fertigation"), /3,185 m³ is the cumulative/);
  const [temperature, humidity] = device(96);
  assert.deepEqual(sample("climate/1").slice(0,2),[`${temperature} °C`,`${humidity} %`]);
  const saturation = 0.6108 * Math.exp(17.27 * temperature / (temperature + 237.3));
  assert(engineering("climate")[0].formula.includes(saturation.toFixed(4)));
  const vpd = saturation * (1 - humidity / 100);
  assert(prose("climate").includes(vpd.toFixed(2) + " kPa"));
  const fahrenheit = temperature * 1.8 + 32;
  const thi = fahrenheit - (0.55 - 0.0055 * humidity) * (fahrenheit - 58);
  const start = pondAt(0);
  for (const reading of [
    start.temperature.toFixed(1) + " °C", start.oxygen.toFixed(2) + " mg/L",
    "dimensionless pH of " + start.ph.toFixed(2), start.level.toFixed(1) + "%",
  ]) assert(prose("pond").includes(reading), reading);
  assert(start.inlet && !start.resting);
  assert.deepEqual([11, 12, 21, 22].map(t => pondAt(t).feeding), [false, true, true, false]);
  assert.deepEqual([33, 34, 39, 40].map(t => pondAt(t).resting), [false, true, true, false]);

  // Recalculate the displayed results independently, including unit conversions and rounding.
  const [solar, , percentage] = device(86);
  assert.equal(40.5 / 50 * 100, percentage);
  const expected = {
    overview: [introSample.temperature - 26.5, device(88)[1] / 60],
    "greenhouse-irrigation": [inlet - outlet, device(101)[0] * 15 / 60],
    fertigation: [20 / 100 * 100, 2.4 - 2], climate: [vpd], "crop-health": [8 * 120 / 1000],
    energy: [solar * 4, percentage], zoning: [3 / 100 * 100], "orchard-irrigation": [537 - 534],
    "field-intelligence": [7.4 - 2, (0.556 - 0.244) / (0.556 + 0.244)],
    pests: [16 / 7], guidance: [100 * (3 - 2.92)], "livestock-records": [(441 - 420) / 30],
    herd: [100 * (8 - 5) / 8], milk: [100 * (12 - 10) / 12], barn: [thi],
    "poultry-climate": [45 - (-45)], feed: [500 + 200 - 150],
    flock: [100 * 0.12 / 1.5, 1600 / (1500 - 500), 100 * 2 / 1000],
    eggs: [100 * 900 / 1000, 100 * 18 / 900], pond: [480 / 1000],
    aeration: [3 * 1.5, 480 * 0.02], fish: [population.length * 0.6, 280 / (480 - 280)],
    hive: [43.2 - 42], bees: [100 * (120 - 80) / 120], apiary: [10.2 - 2],
    machinery: [48 / 6], storage: [600 / (30 / 60)], delivery: [30 / 60],
  };
  for (const { id } of steps) {
    const rows = engineering(id);
    assert.equal(rows.length, expected[id].length, id);
    for (const [i, { formula }] of rows.entries()) {
      const printed = formula.split(/[=≈]/).at(-1).trim().replaceAll(",", "").match(/[\d.]+/)[0];
      const digits = printed.split(".")[1]?.length ?? 0;
      assert.equal(printed, expected[id][i].toFixed(digits), formula);
    }
  }
  console.log(`Verified 77 bilingual topics, ${steps.flatMap(s => engineering(s.id)).length} calculations and recorded and simulated readings.`);
} finally {
  await vite.close();
}
