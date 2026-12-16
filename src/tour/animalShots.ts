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
    { topic: 1, fa: "پلاک و خوانشگر دام", en: "RFID reader", pose: [462.07, 1.72, 231.47, 461.36, 1.2, 229.37, 39], minHeight: 1 },
    { topic: 1, fa: "پروندهٔ دام ۲۰۴", en: "Animal 204", pose: [463.54, 2.08, 231.28, 461.85, 1.24, 229.28, 43], minHeight: 1 },
    { topic: 6, fa: "سکوی توزین", en: "Weigh platform", pose: [458.56, 1.91, 232.9, 459.66, 0.68, 229, 47] },
    { topic: 6, fa: "رشد سی روزه", en: "30-day gain", pose: [456.78, 1.97, 231.54, 458.97, 1, 229.36, 42], minHeight: 1 },
  ],
  herd: [
    { topic: 2, fa: "ردیابی در چراگاه", en: "Pasture tracking", pose: [476, 66, 201, 468, 1, 150, 55], overlay: "herd" },
    {
      topic: 3,
      fa: "نشخوار و استراحت",
      en: "Rest & rumination",
      pose: [422.76, 2.26, 219.17, 425.13, 0.78, 214.94, 40],
      minHeight: 1,
      via: [barnDoor, barnAisle],
    },
    {
      topic: 4,
      fa: "هشدار کاهش اشتها",
      en: "Feeding alert",
      pose: [425.82, 2.15, 219.66, 426.64, 0.89, 215.18, 38],
      via: [barnDoor, barnAisle],
    },
    {
      topic: 5,
      fa: "تقویم زایش",
      en: "Calving calendar",
      pose: [430.08, 2.3, 218.84, 428.23, 0.86, 215.28, 41],
      via: [barnDoor, barnAisle],
    },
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
    {
      topic: 9,
      fa: "فن و مه‌پاش",
      en: "Fan stages & mist",
      pose: [429.46, 2.96, 229.21, 425.05, 2, 224, 53],
      via: [barnDoor, barnAisle],
    },
  ],
  "poultry-climate": [
    {
      topic: 1,
      fa: "جوجه‌ها زیر مادر مصنوعی",
      en: "Brooder lamps",
      pose: [462.08, 6.37, -120.97, 461, 5.29, -124.01, 43],
      minHeight: 0.36,
      via: [nursery],
    },
    {
      topic: 1,
      fa: "پایش دما در ارتفاع جوجه‌ها",
      en: "Temperature at chick height",
      pose: [460.78, 5.38, -121.73, 461, 5.08, -124.41, 31],
      minHeight: 0.24,
      via: [nursery],
    },
    {
      topic: 2,
      fa: "پروب‌های هوا و بستر",
      en: "Air & litter probes",
      pose: [456.23, 5.56, -122.53, 455.43, 5.234, -123.89, 39],
      minHeight: 0.56,
      via: [nursery],
    },
    {
      topic: 7,
      fa: "چرخش سینی‌ها و تهویه",
      en: "Tray rotation & airflow",
      pose: [465.84, 6.55, -121.04, 467, 6.04, -124, 46],
      via: [nursery],
    },
    {
      topic: 7,
      fa: "سینی تخم و محور چرخش",
      en: "Egg trays & tilt mechanism",
      pose: [466.18, 6.29, -122.72, 466.43, 6.07, -124, 41],
      minHeight: 0.75,
      via: [nursery],
      seconds: 10,
    },
    {
      topic: 9,
      fa: "فرمان فن و هشدار توقف",
      en: "Fan failure alarm",
      pose: [453.89, 6.43, -121.63, 454.95, 5.76, -123.82, 45],
      via: [nursery],
      seconds: 11,
    },
  ],
  feed: [
    {
      topic: 3,
      fa: "ریزش دان و جریان آب",
      en: "Feed & drinker line",
      pose: [462.07, 5.99, -73.55, 461.23, 5.23, -76, 42],
      minHeight: 0.55,
      via: [feedBay],
    },
    { topic: 3, fa: "اندازه‌گیری سطح سیلو", en: "Silo level sensor", pose: [407.79, 15.72, -74.98, 406.09, 14.21, -77.32, 38] },
  ],
  flock: [
    {
      topic: 4,
      fa: "ترازو و یکنواختی وزن",
      en: "Scale & weight spread",
      pose: [468.09, 6.26, -73.97, 467, 5.19, -76, 42],
      minHeight: 0.48,
      via: [feedBay],
    },
    {
      topic: 5,
      fa: "دوربین رفتار گله",
      en: "Flock camera",
      pose: [467.31, 6.51, -74.95, 465.73, 6.62, -76.15, 34],
      via: [feedBay],
    },
    {
      topic: 5,
      fa: "پراکندگی در سالن",
      en: "Flock distribution",
      pose: [467.14, 8.36, -76.72, 465, 5.02, -82.33, 53],
      via: [feedBay],
    },
    {
      topic: 6,
      fa: "خوراک، رشد و تلفات",
      en: "Feed conversion & losses",
      pose: [468.63, 7.72, -72.97, 465.37, 5.24, -77.51, 46],
      minHeight: 0.58,
      via: [feedBay],
    },
  ],
  eggs: [
    {
      topic: 8,
      fa: "لانه و نوار جمع‌آوری",
      en: "Nests & collection belt",
      pose: [458.22, 6.53, -25.82, 459.76, 5.9, -28.25, 41],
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
    { topic: 8, fa: "بسته‌بندی تخم‌مرغ", en: "Packing trays", pose: [463.51, 6.49, -26.37, 462.24, 5.69, -28, 36], via: [layers] },
  ],
  hive: [
    {
      topic: 1,
      fa: "پایه و لودسل‌های ترازو",
      en: "Hive scale & load cells",
      pose: [461.49, 3.54, 59.42, 460.84, 3.31, 58.17, 40],
      minHeight: 0.3,
    },
    {
      topic: 2,
      fa: "حسگر دما و رطوبت",
      en: "Temperature & humidity probe",
      pose: [461.35, 4.27, 59.28, 460.96, 3.96, 58.32, 39],
      minHeight: 0.65,
    },
    {
      topic: 3,
      fa: "گرم‌کن کندو",
      en: "Hive heater",
      pose: [461.48, 3.93, 59.09, 460.99, 3.64, 58.36, 37],
      minHeight: 0.42,
      seconds: 9,
    },
  ],
  bees: [
    {
      topic: 4,
      fa: "حسگر صوت و لرزش",
      en: "Acoustic & vibration sensor",
      pose: [460.25, 3.78, 59.11, 460.7, 3.54, 58.35, 36],
      minHeight: 0.47,
    },
    {
      topic: 5,
      fa: "شمارندهٔ دهانه",
      en: "Entrance counter",
      pose: [460.64, 3.62, 59.11, 460.82, 3.37, 58.38, 34],
      minHeight: 0.32,
    },
  ],
  apiary: [
    { topic: 6, fa: "بازدید زنبورستان", en: "Apiary inspection", pose: [468.6, 10.2, 66.1, 456, 3.64, 50, 45] },
    { topic: 7, fa: "دسترسی و جابه‌جایی کندوها", en: "Hive access & relocation", pose: [445, 8.2, 63, 454, 3.45, 51, 46] },
    {
      topic: 7,
      fa: "بررسی ذخیرهٔ قاب‌ها",
      en: "Checking frame stores",
      pose: [458.51, 4.91, 59.07, 459.18, 4, 58, 43],
      minHeight: 0.7,
    },
    { topic: 8, fa: "بازدید قاب‌ها", en: "Frame inspection", pose: [459.51, 5, 58.49, 459.175, 4.1, 58, 43], minHeight: 0.9 },
    {
      topic: 8,
      fa: "شناسه و سابقهٔ کندو",
      en: "Hive identification & records",
      pose: [458.77, 4.39, 59.21, 459.09, 3.94, 58.29, 40],
      minHeight: 0.63,
    },
  ],
};
