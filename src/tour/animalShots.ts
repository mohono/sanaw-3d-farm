import type { Shot } from "./shot";

// World poses. Poultry litter is at 4.78 m, dairy concrete at -0.11 m
// and the level apiary pad at 3.05 m. Share entry points within each building.
const barnDoor = [454, 2.95, 220.3, 427, 1.8, 221, 55];
const barnAisle = [433, 2.3, 220, 425, 1.5, 219, 54];
const milking = [429, 2.65, 284, 430, 1, 277, 49];
const nursery = [461, 7.1, -120.7, 461, 5.2, -124, 51];
const feedBay = [461, 7.25, -72.6, 461, 5.3, -76, 52];
const layers = [461, 7.1, -24.3, 461, 5.72, -28, 51];
export const animalShots: Record<string, Shot[]> = {
  "livestock-records": [
    { topic: 1, fa: "پلاک و خوانشگر دام", en: "RFID reader", pose: [462.1, 1.52, 230.83, 461.71, 1.12, 229.24, 45], minHeight: 1 },
    { topic: 1, fa: "پروندهٔ دام ۲۰۴", en: "Animal 204", pose: [463, 1.48, 230.48, 462.31, 1.14, 229.25, 44], minHeight: 1 },
    { topic: 6, fa: "سکوی توزین", en: "Weigh platform", pose: [458.56, 1.91, 232.9, 459.66, 0.68, 229, 47] },
    { topic: 6, fa: "رشد سی روزه", en: "30-day gain", pose: [457.75, 1.5, 230.91, 458.45, 1.17, 229.33, 46], minHeight: 1 },
  ],
  herd: [
    { topic: 2, fa: "ردیابی در چراگاه", en: "Pasture tracking", pose: [476, 66, 201, 468, 1, 150, 55], overlay: "herd" },
    {
      topic: 3,
      fa: "نشخوار و استراحت",
      en: "Rest & rumination",
      pose: [424.05, 1.3, 218.12, 424.84, 0.77, 215.42, 45],
      minHeight: 1,
      via: [barnDoor, barnAisle],
    },
    {
      topic: 4,
      fa: "هشدار کاهش اشتها",
      en: "Feeding alert",
      pose: [426.48, 1.64, 217.57, 426.41, 1.04, 215.44, 47],
      via: [barnDoor, barnAisle],
    },
    { topic: 5, fa: "تقویم زایش", en: "Calving calendar", pose: [428.13, 1.54, 217.51, 427.92, 1.08, 215.47, 45], via: [barnDoor, barnAisle] },
  ],
  milk: [
    { topic: 7, fa: "جایگاه شیردوشی", en: "Robotic stall", pose: [429.62, 1.4, 280.65, 430.34, 0.9, 277.19, 45], via: [milking] },
    {
      topic: 7,
      fa: "بازوی ربات و جریان شیر",
      en: "Robot arm & milk flow",
      pose: [430.59, 0.653, 278.91, 429.79, 0.38, 277.41, 44],
      minHeight: 0.42,
      via: [milking],
      seconds: 10,
    },
    { topic: 8, fa: "آزمون کیفیت شیر", en: "Milk testing", pose: [419.72, 1.58, 256.06, 420.37, 1.01, 257.98, 44] },
    { topic: 8, fa: "سردسازی مخزن", en: "Tank cooling", pose: [423.82, 2.37, 253.29, 422, 1.82, 258.08, 49] },
  ],
  barn: [
    {
      topic: 9,
      fa: "دما، رطوبت و تنش گرمایی",
      en: "Barn heat index",
      pose: [426.05, 2.86, 226.96, 426.25, 2.77, 224.12, 46],
      via: [barnDoor, barnAisle],
    },
    { topic: 9, fa: "فن و مه‌پاش", en: "Fan stages & mist", pose: [429.46, 2.96, 229.21, 425.05, 2, 224, 53], via: [barnDoor, barnAisle] },
  ],
  "poultry-climate": [
    {
      topic: 1,
      fa: "جوجه‌ها زیر مادر مصنوعی",
      en: "Brooder lamps",
      pose: [461.18, 5.63, -121.37, 461, 5.22, -124.19, 45],
      minHeight: 0.36,
      via: [nursery],
    },
    {
      topic: 1,
      fa: "حرکت و تغذیهٔ جوجه‌ها",
      en: "Feeding chicks",
      pose: [461.58, 5.08, -122.58, 461.21, 4.873, -123.228, 39],
      minHeight: 0.24,
      via: [nursery],
    },
    {
      topic: 2,
      fa: "پروب‌های هوا و بستر",
      en: "Air & litter probes",
      pose: [454.67, 5.59, -122.11, 455, 5.29, -123.77, 44],
      minHeight: 0.56,
      via: [nursery],
    },
    { topic: 7, fa: "چرخش سینی‌ها و تهویه", en: "Tray rotation & airflow", pose: [466.92, 6.42, -121.95, 467, 6.1, -124, 47], via: [nursery] },
    {
      topic: 7,
      fa: "خروج جوجه از تخم",
      en: "Hatching",
      pose: [467.6, 5.885, -123.09, 467.54, 5.7, -123.804, 38],
      minHeight: 0.75,
      via: [nursery],
      seconds: 10,
    },
    {
      topic: 9,
      fa: "فرمان فن و هشدار توقف",
      en: "Fan failure alarm",
      pose: [455.4, 6.31, -121.86, 455, 6.11, -123.83, 48],
      via: [nursery],
      seconds: 11,
    },
  ],
  feed: [
    {
      topic: 3,
      fa: "ریزش دان و جریان آب",
      en: "Feed & drinker line",
      pose: [461.22, 5.7, -73.72, 461.22, 5.405, -76, 46],
      minHeight: 0.55,
      via: [feedBay],
    },
    { topic: 3, fa: "اندازه‌گیری سطح سیلو", en: "Silo level sensor", pose: [407.39, 11.44, -73.03, 406.63, 11.3, -76.31, 49] },
  ],
  flock: [
    {
      topic: 4,
      fa: "ترازو و یکنواختی وزن",
      en: "Scale & weight spread",
      pose: [467.39, 5.51, -74.18, 467, 5.285, -76, 46],
      minHeight: 0.48,
      via: [feedBay],
    },
    { topic: 5, fa: "دوربین رفتار گله", en: "Flock camera", pose: [466.83, 6.32, -73.64, 465.8, 6.03, -76.16, 46], via: [feedBay] },
    { topic: 5, fa: "پراکندگی در سالن", en: "Flock distribution", pose: [467.14, 8.36, -76.72, 465, 5.02, -82.33, 53], via: [feedBay] },
    {
      topic: 6,
      fa: "خوراک، رشد و تلفات",
      en: "Feed conversion & losses",
      pose: [468.74, 5.84, -74.24, 468.45, 5.449, -76, 46],
      minHeight: 0.58,
      via: [feedBay],
    },
  ],
  eggs: [
    {
      topic: 8,
      fa: "لانه و نوار جمع‌آوری",
      en: "Nests & collection belt",
      pose: [459.91, 6.32, -26.44, 459.52, 5.924, -28.19, 42],
      via: [layers],
    },
    {
      topic: 8,
      fa: "درجه‌بندی و جداسازی ترک",
      en: "Scan & divert",
      pose: [461.06, 6.18, -26.48, 461, 5.786, -27.91, 47],
      via: [layers],
      seconds: 10,
    },
    { topic: 8, fa: "بسته‌بندی تخم‌مرغ", en: "Packing trays", pose: [462.97, 6.227, -26.93, 462.48, 5.616, -28, 39], via: [layers] },
  ],
  hive: [
    { topic: 1, fa: "ترازو و ذخیرهٔ عسل", en: "Scale & honey gain", pose: [461.12, 3.682, 59.42, 460.936, 3.39, 58.331, 44], minHeight: 0.35 },
    {
      topic: 2,
      fa: "پروب‌های داخل و بیرون",
      en: "Inside & outside probes",
      pose: [461.27, 4.236, 59.247, 460.981, 3.983, 58.326, 42],
      minHeight: 0.65,
    },
    {
      topic: 3,
      fa: "ترموستات و هیتر",
      en: "Thermostat & heater",
      pose: [461.54, 3.917, 59.117, 461.154, 3.681, 58.327, 42],
      minHeight: 0.42,
      seconds: 9,
    },
  ],
  bees: [
    { topic: 4, fa: "میکروفون و لرزش", en: "Sound & vibration", pose: [460.427, 3.914, 59.018, 460.642, 3.77, 58.35, 40], minHeight: 0.47 },
    { topic: 5, fa: "شمارندهٔ دهانه", en: "Entrance counter", pose: [460.81, 3.533, 58.987, 460.79, 3.409, 58.414, 39], minHeight: 0.32 },
  ],
  apiary: [
    { topic: 6, fa: "فهرست بازدید زنبورستان", en: "Inspection priorities", pose: [451.54, 4.429, 57.48, 451.1, 4.159, 56, 44], minHeight: 0.92 },
    { topic: 7, fa: "جابه‌جایی کندوها", en: "Hive transport", pose: [450.95, 4.952, 58.325, 449.812, 3.864, 55.324, 49] },
    { topic: 7, fa: "تغذیهٔ کمکی", en: "Supplemental feeder", pose: [459.895, 4.33, 59.294, 459.555, 3.998, 58.237, 43], minHeight: 0.7 },
    {
      topic: 8,
      fa: "شانه، ملکه و زنبورهای کارگر",
      en: "Queen & workers",
      pose: [459.27, 4.605, 58.54, 459.188, 4.347, 58.052, 42],
      minHeight: 0.9,
    },
    { topic: 8, fa: "سوابق کندو", en: "Hive records", pose: [459.39, 4.13, 59.263, 459.28, 3.974, 58.304, 43], minHeight: 0.63 },
  ],
};
