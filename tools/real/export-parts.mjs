// Dumps the code-built machines to JSON, so Blender can refine them at their exact dimensions.
// usage: node tools/real/export-parts.mjs <outdir>   (from the project root)
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { createServer } from "vite";

// the model files only build geometry, but some of their imports touch the page at load
globalThis.location ??= { search: "" };
globalThis.document ??= { createElement: () => ({ getContext: () => null, width: 0, height: 0 }) };

const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });

/** Every geometry in a builder's result, named by where it sits there: parts.paint, rearWheel.tyre, ... */
function leaves(v, at, list = []) {
  if (v?.isBufferGeometry) list.push({ path: at, geo: v });
  else if (v instanceof Map) for (const [k, x] of v) leaves(x, at ? `${at}.${k}` : String(k), list);
  else if (Array.isArray(v)) v.forEach((x, i) => leaves(x, `${at}.${i}`, list));
  else if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) for (const [k, x] of Object.entries(v)) leaves(x, at ? `${at}.${k}` : k, list);
  return list;
}

function dump(name, result) {
  const data = leaves(result, "").map(({ path: p, geo }) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const uv = g.getAttribute("uv");
    return { path: p || "self", position: Array.from(g.getAttribute("position").array, (x) => +x.toFixed(4)), uv: uv ? Array.from(uv.array, (x) => +x.toFixed(4)) : null };
  });
  fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(data));
  const tris = data.reduce((s, d) => s + d.position.length / 9, 0);
  console.log(name.padEnd(15), String(Math.round(tris)).padStart(7), "tris ", data.map((d) => d.path).join(" "));
}

const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] } });
const load = (f) => vite.ssrLoadModule(f);
const T = await load("/src/farm/tractorModel.ts");
const C = await load("/src/farm/cartModel.ts");
const H = await load("/src/farm/combineModel.ts");
const K = await load("/src/farm/truckModel.ts");
const B = await load("/src/farm/balerModel.ts");
const P = await load("/src/farm/ploughModel.ts");
const U = await load("/src/farm/pickupModel.ts");

dump("rowTractor", T.buildRowTractor());
dump("tankTrailer", T.waterTankTrailer());
dump("cartTractor", C.buildTractor());
dump("cart", C.buildCart());
dump("cartAuger", C.cartAugerGeometry());
dump("cartSpout", C.cartSpoutGeometry());
dump("combine", H.buildCombine());
dump("combineReel", H.reelGeometry());
dump("combineAuger", H.augerGeometry());
dump("combineDisc", H.discGeometry());
dump("combineScreen", H.screenGeometry());
dump("truck", K.buildTruck());
dump("truckTarp", K.tarpGeometry());
dump("baler", B.buildBaler());
dump("balerTailgate", B.buildTailgate());
dump("balerReel", B.buildReel());
dump("plough", P.buildPlough());
dump("pickupCrew", U.buildPickup("crew"));
dump("pickupService", U.buildPickup("service"));
dump("sedan", U.buildSedan());
await vite.close();
process.exit(0);
