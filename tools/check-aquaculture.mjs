// Run from the project root with node tools/check-aquaculture.mjs.
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { createServer } from "vite";

globalThis.location ??= { search: "" };
const vite = await createServer({ cacheDir: "node_modules/.vite-checks",  server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const { pond, pondCentre, reservoir, reservoirPad, dock, aerators, pumpPad, fieldB, pivot, pivotRadius, maizeRadius, onMaize, inRect } = await vite.ssrLoadModule("/src/farm/layout.ts");
  const { pondAt, pondCycle, pondPhase } = await vite.ssrLoadModule("/src/farm/pondSim.ts");
  const { tip, schools, population, makeLeaders, steer, swim, throws, flight } = await vite.ssrLoadModule("/src/farm/fishSim.ts");
  const { tracks, trackWidth, vergeWidth, distToTrack, inPolygon, fieldBOutline } = await vite.ssrLoadModule("/src/land/layout.ts");
  const { lot, yard, runs } = await vite.ssrLoadModule("/src/orchard/layout.ts");
  const { gunOn } = await vite.ssrLoadModule("/src/farm/pivotSim.ts");
  const { SECTIONS } = await vite.ssrLoadModule("/src/story/lands.ts");
  const area = (pond.x1 - pond.x0) * (pond.z1 - pond.z0);
  assert.ok(Math.abs(area - 15000) < 1e-6);
  assert.ok(inRect(reservoirPad.x0, reservoirPad.z0, fieldB) && inRect(reservoirPad.x1, reservoirPad.z1, fieldB));
  assert.deepEqual(SECTIONS.find(s => s.id === "land.pond").rect, pond);
  assert.ok(SECTIONS.find(s => s.id === "land.B").rect.x1 < pond.x0);
  assert.equal(pivot.x, -175);
  assert.equal(pivotRadius, 75);
  assert.equal(maizeRadius, 81);
  assert.equal(pondCentre.z, 224);
  assert.equal(dock.z, 188);
  assert.ok(lot.z1 + trackWidth / 2 + vergeWidth < tracks.pivotRoad[0][1]);
  assert.ok(runs.every(r => r.z1 < yard.z0 && r.z0 < r.z1));
  for (let degree = 0; degree < 360; degree++) {
    const theta = degree * Math.PI / 180;
    assert.ok(gunOn(theta));
    const dx = Math.cos(theta), dz = Math.sin(theta);
    const x = pivot.x + maizeRadius * dx, z = pivot.z + maizeRadius * dz;
    assert.ok(onMaize(x - dx * 0.1, z - dz * 0.1), `Missing maize at ${degree}°`);
    assert.ok(!onMaize(x + dx * 0.1, z + dz * 0.1));
    assert.ok(inRect(x, z, fieldB) && distToTrack(x, z) > trackWidth / 2 + vergeWidth);
    assert.ok(inPolygon(x, z, fieldBOutline));
  }
  const clearance = tracks.hub[0][0] - trackWidth / 2 - vergeWidth - (pivot.x + maizeRadius);
  assert.ok(clearance > 0 && pumpPad.x1 < pond.x0);
  assert.equal(aerators.length, 4);
  for (const a of aerators) {
    assert.ok(inRect(a.x, a.z, pond));
    assert.ok(inRect(a.x + 16 * Math.cos(a.yaw), a.z - 16 * Math.sin(a.yaw), pond));
    assert.ok(Math.hypot(a.x - dock.x - dock.length, a.z - dock.z) > 10);
  }
  assert.equal(pondAt(11).feeding, false);
  assert.equal(pondAt(17).feeding, true);
  assert.equal(pondAt(17).gather, 1);
  assert.equal(pondAt(24).feeding, false);
  assert.equal(pondAt(36).resting, true);
  assert.equal(pondAt(36).runTime, pondAt(39).runTime);
  assert.equal(pondAt(36).inlet, false);
  assert.equal(pondAt(-12).resting, true);
  assert.equal(pondAt(-12).inlet, false);
  console.log("Pond, field clearance and equipment cycle passed", { area, clearance });

  assert.equal(population.length, 800);
  assert.equal(schools.length, 16);
  assert.ok(schools.every(s => s.count >= 35 && s.count <= 65));
  assert.equal(schools.filter(s => s.local).length, 4);
  assert.equal(population.filter(f => f.bite).length, 200);
  assert.ok(throws.every(shot => pondAt(shot.time).feeding && shot.time + flight < 23));
  const leaders = makeLeaders();
  for (const fish of population.filter(f => f.bite && f.breaksSurface)) {
    steer(leaders, fish.impact);
    const p = swim(new Vector3(), fish, leaders, fish.impact, pondPhase(fish.impact));
    assert.ok(Math.hypot(p.x - fish.bite.x, p.z - fish.bite.z) < 1.8);
    assert.ok(reservoir.water - p.y < 0.06);
  }
  const positions = population.map(() => new Vector3());
  function sample(t) {
    steer(leaders, t);
    const phase = pondPhase(t), quadrants = [0, 0, 0, 0];
    let nearby = 0;
    population.forEach((f, i) => {
      const { x, y, z } = swim(positions[i], f, leaders, t, phase);
      assert.ok(inRect(x, z, pond) && y > reservoir.water - 1 && y < reservoir.water);
      assert.ok(x > tip + 0.6 || Math.abs(z - dock.z) > 1.9);
      for (const a of aerators) assert.ok((x - a.x) ** 2 + (z - a.z) ** 2 >= 16);
      quadrants[Number(x > pondCentre.x) + 2 * Number(z > pondCentre.z)]++;
      if (Math.hypot(x - tip, z - dock.z) < 11) nearby++;
    });
    assert.ok(quadrants.every(n => n >= 80));
    return nearby;
  }
  assert.equal(sample(17), 200);
  const feeding = positions.map(p => p.clone());
  for (let t = -1; t <= pondCycle * 2; t += 0.25) {
    const nearby = sample(t);
    if (pondPhase(t) >= 17 && pondPhase(t) <= 22) assert.equal(nearby, 200);
    if (pondPhase(t) === 10 || pondPhase(t) === 40) assert.ok(nearby < 130);
  }
  sample(17);
  assert.deepEqual(positions, feeding);
  console.log("Fish population, distribution, clearance, feeding and replay passed");
} finally {
  await vite.close();
}
