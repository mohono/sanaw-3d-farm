import { fieldB, pond, pumpPad } from "../farm/layout";
import { lot as orchardLot } from "../orchard/layout";
import { greenhouseLot } from "../greenhouse/layout";
import type { Rect } from "../kit/scene";
import type { Tx } from "./lang";

// The farm's production areas, outlined during the Farms & agronomy chapter.

export type Land = { id: string; name: Tx; rect: Rect };

export const ESTATE: Rect = { x0: -279, x1: 349, z0: -215, z1: 319 };

export const SECTIONS: Land[] = [
  { id: "land.A", name: { en: "Field A · wheat", fa: "مزرعهٔ الف · گندم" }, rect: { x0: 105, x1: 328, z0: -134, z1: 138 } },
  { id: "land.B", name: { en: "Field B · maize pivot", fa: "مزرعهٔ ب · ذرت پیوت" }, rect: { ...fieldB, x1: pumpPad.x0 - 11 } },
  { id: "land.pond", name: { en: "Aquaculture", fa: "پرورش ماهی" }, rect: pond },
  { id: "land.C", name: { en: "Apple orchard", fa: "باغ سیب" }, rect: orchardLot },
  { id: "land.D", name: { en: "Greenhouse complex", fa: "مجتمع گلخانه‌ای" }, rect: greenhouseLot },
];

/** A rect's area, hectares, as the platform shows it. */
export const hectares = (r: Rect) => `${(((r.x1 - r.x0) * (r.z1 - r.z0)) / 10000).toFixed(1)} ha`;
