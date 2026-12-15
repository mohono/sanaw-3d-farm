import { farmRoadX, type Pt, type Rect } from "../estate/layout";

// The new yards and their approaches only exist in the explorable farm.
export { expansion } from "../estate/layout";
// Five rows of three banks. The aisles stay clear for the beekeeper.
export const apiary = { x0: 430, x1: 490, z0: 32, z1: 62 };
export const apiaryGate = apiary.x0 + 20;
export const apiaryRoadZ = apiary.z0 - 14;
export const hiveRows = Array.from({ length: 5 }, (_, i) => apiary.z0 + 7 + i * 4.75);
export const hiveBanks = [apiary.x0 + 10, apiary.x0 + 30, apiary.x0 + 50];
export const poultry = { x0: 384, x1: 536, z0: -156, z1: 4 };
export const dairy = { x0: poultry.x0, x1: poultry.x1, z0: 202, z1: 298 };
export const grazing = { x0: 400, x1: dairy.x1, z0: apiary.z1 + 28, z1: dairy.z0 };
export const sheepField = { x0: 353, x1: grazing.x0, z0: grazing.z0, z1: grazing.z1 };
export const sheepShelter = { x0: 368, x1: 390, z0: 96, z1: 104 };
export const sheepGate = 144;
export const shadeTrees: Pt[] = [
  [411, 130],
  [494, 117],
  [457, 164],
];
export const calfPens = [449, 456, 463, 470];
export const trough = { x0: 516, x1: 527, z: 239 };
export const poultryGate = -106,
  dairyGate = 246,
  passage = 460;
export const drives: Pt[][] = [
  [
    [farmRoadX, sheepGate],
    [sheepField.x0, sheepGate],
  ],
  [
    [farmRoadX, poultryGate],
    [402, poultryGate],
  ],
  [
    [farmRoadX, dairyGate],
    [400, dairyGate],
  ],
  [
    [farmRoadX, apiaryRoadZ],
    [apiaryGate, apiaryRoadZ],
    [apiaryGate, apiary.z0],
  ],
];
export const hives = hiveRows.flatMap((z) => hiveBanks.flatMap((cx) => Array.from({ length: 10 }, (_, i): Pt => [cx + (i - 4.5) * 1.65, z])));
export const houses = [-130, -82, -34].map((z) => ({ x0: 413, x1: 513, z0: z - 8, z1: z + 8 }));
export const barns = [405, 469].map((x0) => ({ x0, x1: x0 + 46, z0: 212, z1: 230 }));
export const cutaways = houses.map(({ z0, z1 }) => ({ x0: 446, x1: 476, z0, z1 }));
export const paddocks = barns.map(({ x0, x1, z1 }) => ({ x0, x1, z0: z1, z1: z1 + 13 }));
export const parlor = { x0: 408, x1: 435, z0: 265, z1: 281 };
export const yards: Rect[] = [
  { x0: 392, x1: 528, z0: -147, z1: -11 },
  { x0: 392, x1: 528, z0: 209, z1: 289 },
];
// Include the corners of the terrain triangles under the buildings.
export const pads = [
  { ...poultry, x1: 539, blend: 29 },
  { x0: 422, x1: 501, z0: 19, z1: 77, blend: 16 },
  { x0: 365, x1: 404, z0: 76, z1: 116, blend: 14 },
  { ...dairy, x1: 539, z0: 191, z1: 309, blend: 18 },
];
export const names = {
  beekeeping: { fa: "زنبورداری", en: "BEEKEEPING" },
  poultry: { fa: "مرغداری", en: "POULTRY FARM" },
  sheep: { fa: "گوسفند", en: "SHEEP" },
  cattle: { fa: "گاو", en: "CATTLE" },
  livestock: { fa: "دامداری", en: "ANIMAL HUSBANDRY" },
};
// Grassed beds separate the apron at each house from the cross-yard lanes.
export const beds: Rect[] = houses.flatMap(({ z0, z1 }) => [z0 - 6, z1 + 6].map((z) => ({ x0: 418, x1: 508, z0: z - 2.8, z1: z + 2.8 })));
export const feedTruck = { x: 411, z: -115 };
