#!/usr/bin/env node
// Runs one harvest cycle of the farm's own plan and reports what a viewer would object to: where the grain cart
// stands still and for how long (it should wait at the live block's edge, never out in the field), and how close
// it and its tractor come to the combine outside the unloads (when they run side by side on purpose).
//   node tools/check-logistics.mjs        (from the project root)
import { createServer } from "vite";

globalThis.location ??= { search: "" };
globalThis.document ??= { createElement: () => ({ getContext: () => null, width: 0, height: 0 }) };
const vite = await createServer({ cacheDir: "node_modules/.vite-checks", server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const L = await vite.ssrLoadModule("/src/farm/logistics.ts");
  const R = await vite.ssrLoadModule("/src/farm/route.ts");
  const Y = await vite.ssrLoadModule("/src/farm/layout.ts");
  const H = await vite.ssrLoadModule("/src/farm/harvest.ts");
  const C = await vite.ssrLoadModule("/src/farm/combineModel.ts");
  const B = await vite.ssrLoadModule("/src/farm/baler.ts");
  const { passZ0, passZ1 } = Y;
  console.log("plan issues:", L.planIssues.length ? L.planIssues.join("; ") : "none");
  const dt = 0.25;
  let still = null;
  const stops = [];
  let minC = Infinity, minAt = 0, minT = Infinity, minTAt = 0, minH = Infinity, minHAt = 0;
  let inCrop = 0, inCropAt = -1, minB = Infinity, minBAt = 0;
  const hw = C.combine.header.width / 2, cutX = C.combine.header.cutX;
  // distance from a point to the combine's header (its cutter bar, a segment across the front)
  const toHeader = (px, pz, c) => {
    const lx = -c.fz, lz = c.fx; // the machine's left
    const hx = c.x + c.fx * cutX, hz = c.z + c.fz * cutX;
    const ax = hx - lx * hw, az = hz - lz * hw, bx = hx + lx * hw, bz = hz + lz * hw;
    const vx = bx - ax, vz = bz - az, u = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz)));
    return Math.hypot(ax + vx * u - px, az + vz * u - pz);
  };
  for (let t = 0; t < R.CYCLE; t += dt) {
    const c = R.combineAt(t);
    const lg = L.logisticsAt(t);
    const o = L.outfitAt(lg.cart.s);
    const unloading = lg.combine.auger > 0.05;
    const dc = Math.hypot(o.cx - c.x, o.cz - c.z), dtr = Math.hypot(o.jx - c.x, o.jz - c.z);
    if (!unloading) {
      if (dc < minC) [minC, minAt] = [dc, t];
      if (dtr < minT) [minT, minTAt] = [dtr, t];
    }
    const b = B.balerAt(t);
    const bp = b?.pose; if (bp && Number.isFinite(bp.x)) { const b = bp;
      const db = Math.min(Math.hypot(o.cx - b.x, o.cz - b.z), Math.hypot(o.jx - b.x, o.jz - b.z));
      if (db < minB) [minB, minBAt] = [db, t];
    }
    const dh = Math.min(toHeader(o.cx, o.cz, c), toHeader(o.jx, o.jz, c));
    if (dh < minH) [minH, minHAt] = [dh, t];
    // the cart and its tractor must never stand in wheat still standing
    for (const [px, pz] of [[o.cx, o.cz], [o.jx, o.jz]])
      if (!H.cutAt(px, pz, c.harvest) && px > Y.fieldA.x0 && px < Y.fieldA.x1 && pz > Y.fieldA.z0 && pz < Y.fieldA.z1) {
        inCrop++;
        if (inCropAt < 0) inCropAt = t;
      }
    if (lg.cart.v < 0.05) {
      if (!still) still = { t0: t, x: o.cx, z: o.cz };
    } else if (still) {
      if (t - still.t0 > 4) stops.push({ ...still, len: t - still.t0 });
      still = null;
    }
  }
  if (still) stops.push({ ...still, len: R.CYCLE - still.t0 });
  console.log(`cycle ${R.CYCLE.toFixed(0)} s; live block z ${passZ0.toFixed(0)}..${passZ1.toFixed(0)}`);
  console.log(`closest to the combine outside unloads: cart ${minC.toFixed(1)} m at t ${minAt.toFixed(0)}, tractor ${minT.toFixed(1)} m at t ${minTAt.toFixed(0)}`);
  console.log(`closest cart or tractor centre to the header bar: ${minH.toFixed(1)} m at t ${minHAt.toFixed(0)}`);
  console.log(`closest cart or tractor to the baler: ${minB.toFixed(1)} m at t ${minBAt.toFixed(0)}`);
  console.log(`samples with the cart or tractor in standing wheat: ${inCrop}${inCrop ? " (first at t " + inCropAt.toFixed(0) + ")" : ""}`);
  for (const s of stops) {
    const out = s.z > passZ1 ? s.z - passZ1 : s.z < passZ0 ? passZ0 - s.z : 0;
    console.log(`cart waits ${s.len.toFixed(0).padStart(4)} s at x ${s.x.toFixed(0)}, z ${s.z.toFixed(0)}  (${out ? out.toFixed(0) + " m outside the live block" : "inside the block"})`);
  }
} finally {
  await vite.close();
}
