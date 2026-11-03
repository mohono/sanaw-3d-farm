import type { Rect } from "../kit/scene";
import type { Tx } from "./lang";

// The farm's lands as the platform has them (SANAW_Main_Website tools/platform-capture fixtures.mjs,
// virtual farm: V_ESTATE and V_SECTIONS): the whole estate, and the four irrigated sections drawn on
// its map. Here they are drawn on the ground itself while the Farms & agronomy chapter plays.

export type Land = { id: string; name: Tx; rect: Rect };

export const ESTATE: Rect = { x0: -279, x1: 349, z0: -215, z1: 319 };

export const SECTIONS: Land[] = [
  { id: "land.A", name: { en: "Field A · wheat", fa: "مزرعهٔ الف · گندم" }, rect: { x0: 105, x1: 328, z0: -134, z1: 138 } },
  { id: "land.B", name: { en: "Field B · maize pivot", fa: "مزرعهٔ ب · ذرت پیوت" }, rect: { x0: -262, x1: 86, z0: 146, z1: 302 } },
  { id: "land.C", name: { en: "North orchard", fa: "باغ شمالی" }, rect: { x0: -262, x1: -98, z0: -192, z1: -30 } },
  { id: "land.D", name: { en: "South orchard", fa: "باغ جنوبی" }, rect: { x0: -262, x1: -98, z0: -14, z1: 130 } },
];

/** A rect's area, hectares, as the platform shows it. */
export const hectares = (r: Rect) => `${(((r.x1 - r.x0) * (r.z1 - r.z0)) / 10000).toFixed(1)} ha`;
