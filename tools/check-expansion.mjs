// Run from the repository root with node tools/check-expansion.mjs
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { createServer } from "vite";

globalThis.location = { search: "?focus=beekeeping" };
const vite = await createServer({ cacheDir: "node_modules/.vite-checks",
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
  optimizeDeps: { noDiscovery: true, include: [] },
});
const load = (path) => vite.ssrLoadModule("/src/" + path + ".ts");
try {
  const { camera, overview, expandedView } = await load("land/config");
  const { apiary, apiaryGate, poultry, dairy, houses, hives, drives, barns, grazing, paddocks } = await load("animal/layout");
  const { inRect } = await load("farm/layout");
  const { distToTrack, distToLine, trackList } = await load("land/layout");
  const { estate, ring, lorryGate } = await load("estate/layout");
  const { pasture } = await load("land/world");
  const { fieldA, yard } = await load("farm/layout");
  for (const r of [apiary, poultry, dairy, yard, fieldA]) {
    assert.ok(r.x0 > ring.x0 && r.x1 < ring.x1 && r.z0 > ring.z0 && r.z1 < ring.z1, "production outside ring road");
  }
  assert.ok(
    pasture.every(([x, z]) => inRect(x, z, ring)),
    "pasture must be inside farm",
  );
  assert.ok(dairy.x0 === poultry.x0 && dairy.x1 === poultry.x1 && dairy.z0 > poultry.z1);
  assert.ok(lorryGate.x > fieldA.x1 && lorryGate.x < poultry.x0 && lorryGate.z === estate.z0);
  for (const [x, z] of [
    [ring.x1, 0],
    [ring.x0, 0],
    [0, ring.z0],
    [0, ring.z1],
    [lorryGate.x, 0],
  ])
    assert.equal(distToTrack(x, z), 0);
  const { groundAt } = await load("land/terrain");
  assert.ok(apiary.x0 > lorryGate.x && apiary.z0 > poultry.z1 && apiary.z1 < grazing.z0, "apiary between poultry and the grazing fence");
  assert.ok(grazing.z1 - grazing.z0 <= 120 && grazing.z1 === dairy.z0);
  assert.equal((apiary.x1 - apiary.x0) * (apiary.z1 - apiary.z0), 5 * 20 * 18);
  assert.ok(inRect(camera.target[0], camera.target[2], apiary), "focus on the hives");
  assert.ok(
    drives.some((d) => distToLine(apiaryGate, apiary.z0, d) < 0.01),
    "drive reaches the apiary gate",
  );
  function assertFramed(rect, pose, aspect) {
    const cam = new PerspectiveCamera(pose.fov, aspect, 0.5, 12000);
    cam.position.set(...pose.position);
    cam.lookAt(...pose.target);
    cam.updateMatrixWorld();
    for (const x of [rect.x0, rect.x1])
      for (const z of [rect.z0, rect.z1]) {
        const corner = new Vector3(x, groundAt(x, z), z).project(cam);
        assert.ok(Math.max(Math.abs(corner.x), Math.abs(corner.y)) < 0.96, `corner (${x}, ${z}) cropped at aspect ${aspect}`);
      }
  }
  for (const aspect of [390 / 844, 3 / 4, 1, 4 / 3, 1.5, 16 / 9, 21 / 9]) {
    assertFramed(estate, overview(aspect), aspect);
    assertFramed(apiary, expandedView(aspect), aspect);
  }
  assert.equal(hives.length, 150);
  for (const [i, [x, z]] of hives.entries()) {
    assert.ok(inRect(x, z, apiary) && distToTrack(x, z) > 6);
    assert.ok(Math.abs(groundAt(x, z) - groundAt(apiary.x0, apiary.z0)) < 0.001);
    for (const [u, v] of hives.slice(0, i)) assert.ok(Math.hypot(x - u, z - v) > 1.5);
  }
  assert.equal(houses.length, 3);
  assert.equal(barns.length, 2);
  for (const [lot, buildings] of [
    [poultry, houses],
    [dairy, barns],
  ]) {
    for (const b of buildings) {
      const y = groundAt(b.x0, b.z0);
      for (const x of [b.x0, b.x1])
        for (const z of [b.z0, b.z1]) {
          assert.ok(inRect(x, z, lot));
          assert.ok(Math.abs(groundAt(x, z) - y) < 0.001, "foundation must be level");
        }
    }
  }
  for (const drive of drives)
    assert.ok(
      trackList.some((track) => distToLine(...drive[0], track) < 0.01),
      "drive must start on an existing road",
    );
  const { beds, feedTruck } = await load("animal/layout");
  const { truck } = await load("farm/truckModel");
  for (const bed of beds) {
    const { x, z } = feedTruck;
    assert.ok(
      x + 5.45 < bed.x0 || x + truck.trailer.x0 > bed.x1 || z + 1.25 < bed.z0 || z - 1.25 > bed.z1,
      "feed truck must clear raised beds and lamps",
    );
  }
  console.log("Site clearances, foundations and focus passed");
  const sim = await load("animal/motion");
  const { inPolygon } = await load("land/layout");
  const { cutaways, shadeTrees } = await load("animal/layout");
  const { sheepField, sheepShelter } = await load("animal/layout");
  assert.equal(sim.sheep.length, 48);
  assert.equal(sheepField.x1, grazing.x0, "the dividing fence must be shared");
  assert.ok(sheepField.z1 <= dairy.z0 && sheepField.z0 > apiary.z1);
  assert.equal(groundAt(sheepShelter.x0, sheepShelter.z0), groundAt(sheepShelter.x1, sheepShelter.z1));
  for (const [animals, at, clearance] of [
    [sim.sheep, sim.sheepAt, 1.6],
    [sim.herd.filter((c) => c.area === "pasture"), sim.cowAt, 3.2],
  ]) {
    let fastest = 0,
      runners = 0;
    for (let frame = 0; frame < 640; frame++) {
      const t = frame / 10;
      const poses = animals.map((c) => at(c, t));
      for (const [i, p] of poses.entries()) {
        const next = at(animals[i], t + 0.01);
        const speed = Math.hypot(next.x - p.x, next.z - p.z) * 100;
        fastest = Math.max(fastest, speed);
        if (p.run > 0.5) runners++;
        if (animals === sim.sheep) {
          assert.ok(inRect(p.x, p.z, sheepField) && p.z > sheepShelter.z1 + 3);
        } else assert.ok(inPolygon(p.x, p.z, pasture));
        for (let j = 0; j < i; j++) assert.ok((poses[j].x - p.x) ** 2 + (poses[j].z - p.z) ** 2 > clearance ** 2);
      }
    }
    assert.ok(fastest > 2.6 && fastest < 5, `unexpected running speed ${fastest}`);
    assert.ok(runners > 0 && runners < 640 * animals.length * 0.1);
  }
  for (const flock of sim.flocks) {
    const jumpers = flock.filter((h) => h.canFly);
    assert.ok(jumpers.length > 0 && jumpers.length < flock.length / 2);
    let peak = 0;
    for (let i = 0; i < 640; i++)
      for (const hen of jumpers) {
        const pose = sim.henAt(hen, i / 10);
        if (pose.lift > 0) {
          assert.ok(Math.abs(pose.z - hen.line) > 0.85);
          peak = Math.max(peak, pose.lift);
        }
      }
    assert.ok(peak > 0.55 && peak < 1.2);
  }
  console.log("Sheep and cattle clearances, short runs and hen flights passed");
  assert.equal(sim.herd.filter((c) => c.area === "pasture").length, 120);
  assert.equal(sim.herd.filter((c) => c.area !== "pasture").length, 100);
  for (const pen of paddocks) {
    const occupants = sim.herd.filter((c) => c.area === "pen" && inRect(c.x, c.z, pen));
    assert.equal(occupants.length, 20);
    for (const { x, z } of occupants) assert.ok(Math.min(x - pen.x0, pen.x1 - x, z - pen.z0, pen.z1 - z) >= 2);
  }
  assert.equal(cutaways.length, houses.length);
  for (const [i, bay] of cutaways.entries()) {
    assert.ok(inRect(bay.x0, bay.z0, houses[i]) && inRect(bay.x1, bay.z1, houses[i]));
    assert.equal(sim.flocks[i].length, 256);
    assert.notDeepEqual(sim.henAt(sim.flocks[i][0], 0), sim.henAt(sim.flocks[i][0], 1));
  }
  assert.notDeepEqual(sim.cowAt(sim.herd[0], 0), sim.cowAt(sim.herd[0], 1));
  assert.notDeepEqual(sim.beeAt(0, 0), sim.beeAt(0, 1));
  // Measure change in the ground plane. Head animation alone is invisible from above.
  function checkMotion(animals, at, metres) {
    for (const t of [-5, 0, 8, 24, 45, 59, 92]) {
      const moved = animals.filter((animal) => {
        const a = at(animal, t),
          b = at(animal, t + 4);
        assert.deepEqual(at(animal, t), a, "rewinding must restore the pose");
        return Math.hypot(a.x - b.x, a.z - b.z) > metres;
      });
      assert.ok(moved.length >= animals.length / 2, `only ${moved.length} of ${animals.length} moved over ${metres} m in 4 s`);
    }
  }
  for (const [area, metres] of Object.entries({ pasture: 1.5, pen: 0.45, calf: 0.65, feed: 0.2, water: 0.15 })) {
    checkMotion(
      sim.herd.filter((c) => c.area === area),
      sim.cowAt,
      metres,
    );
  }
  for (const flock of sim.flocks) checkMotion(flock, sim.henAt, 0.9);
  for (let t = -10; t <= 120; t += 0.5) {
    for (let i = 0; i < hives.length * 5; i++) {
      const { x, y, z } = sim.beeAt(i, t);
      assert.ok(inRect(x, z, apiary) && y > 0.2 && y < 3);
    }
    for (const [i, flock] of sim.flocks.entries())
      for (const hen of flock) {
        const { x, z } = sim.henAt(hen, t);
        assert.ok(inRect(x, z, cutaways[i]) && Math.abs(z - hen.line) >= 0.49);
      }
    const cattle = sim.herd.map((c) => sim.cowAt(c, t));
    for (const [i, { x, z }] of cattle.entries()) {
      if (sim.herd[i].area === "pasture") {
        assert.ok(inPolygon(x, z, pasture));
        for (const [tx, tz] of shadeTrees) assert.ok(Math.hypot(tx - x, tz - z) > 3);
      } else {
        assert.ok(inRect(x, z, dairy));
        if (sim.herd[i].area === "pen") assert.ok(paddocks.some((p) => inRect(x, z, p)));
      }
      for (const q of cattle.slice(0, i)) assert.ok(Math.hypot(x - q.x, z - q.z) > 1.5);
    }
  }
  console.log("Bee, chicken and cattle paths passed");
} finally {
  await vite.close();
}
