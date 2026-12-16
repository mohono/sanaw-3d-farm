import type { Shot } from "./shot";
import views from "./views.json";

function shot(topic:number,fa:string,en:string,pose:number[],options:Partial<Shot>={}):Shot {
  return {topic,fa,en,pose,...options};
}

// Shared approach through the HQ canopy and open double doors, also used in reverse.
const office = { via:[[126,2.7,169.5,126,2.4,164,58],[126,2.55,162.6,126,2.3,157,54]] };
const monitor = { ...office, minWidth: 1.55 };
const line = { via:[[-34,3.4,86,-34,1.4,70,53]] };
const dock = { via:[[-21,3.6,86,-21,1.5,72,51]] };
const tomato = { via:[[-41,4.81,44,-41,3,33,55]] };

export const siteShots: Record<string,Shot[]> = {
  overview:[
    shot(1,"زمین‌های مزرعه","Farm plots",views.overview),
    shot(2,"مقایسهٔ قطعه‌ها","Plot comparison",[-83,301,248,-79,0,45,57],{overlay:"zones"}),
  ],
  platform:[
    shot(1,"اتاق مدیریت مزرعه","Farm management office",views.platform,{ ...office, minWidth: 4.65 }),
    shot(1,"نقشهٔ مزرعه","Farm map",[124.79,2.44,158.46,124.62,2.35,157,46],monitor),
    shot(2,"نمودارهای داشبورد","Dashboard charts",[126,2.4,158.46,126,2.35,157,46],monitor),
    shot(3,"داشبورد تجهیزات","Device dashboard",[127.23,2.43,158.46,127.38,2.35,157,46],monitor),
  ],
  hardware:[
    shot(1,"گره‌های محلی","Local devices",views.hardware),
    shot(1,"فن و رله","Fan & relay",[129.87,2.53,158.85,129.95,2.36,157,46],office),
    shot(2,"گیت‌وی و سیم‌کارت","Gateway & SIM",[131.4,2.61,158.62,131.4,2.44,157,47],office),
    shot(2,"مسیر ارسال داده","Network paths",[119,209,337,32,1,87,56],{overlay:"network"}),
    shot(3,"شبیه‌ساز و نسخهٔ جدید","Simulator & update",[130.65,2.36,158.34,131.04,2.01,157.29,44],office),
  ],
  "greenhouse-irrigation":[
    shot(3,"اختلاف فشار فیلتر","Filter pressure drop",views["greenhouse-irrigation"]),
    shot(1,"رطوبت بستر و تابش","Moisture & sun",[-41.5,2.19,37.88,-41.55,1.87,36,49],tomato),
    shot(2,"برنامهٔ شیرها","Valve schedule",[49.8,2.43,62.12,49.34,1.9,58.4,47]),
    shot(3,"نشتی روی کلکتور","Manifold leak",[58,1.6,61.78,58.28,1.24,59.42,54]),
  ],
  fertigation:[
    shot(4,"واحد تزریق","Dosing skid",views.fertigation),
    shot(4,"نمونهٔ محلول و زه‌آب","Feed & drainage",[52.38,1.62,62.12,52.95,.95,60.44,54]),
  ],
  climate:[
    shot(5,"فن و پد","Fans & pad",views.climate),
    shot(5,"پایش اقلیم","Climate monitoring",views["crop-health"]),
    shot(6,"پردهٔ سایه‌بان","Shade screen",[-20,2.8,24,-28,6.2,-4,52]),
    shot(6,"نور مکمل","LED lighting",[-41,3.49,39.12,-41,4.45,35.8,53],tomato),
  ],
  "crop-health":[
    shot(7,"تله و برگ‌های پژمرده","Trap & wilted leaves",[-42.55,1.89,37.64,-42.29,1.64,36,44],tomato),
    shot(8,"شمارش و اندازهٔ میوه","Fruit count & size",[-40.42,1.94,37.79,-40.04,1.78,36,49],tomato),
  ],
  energy:[
    shot(9,"برق گلخانه","Power supply",views.energy),
    shot(9,"بازخورد موتور","Motor feedback",[55.54,1.87,60.9,55.78,1.54,58.96,49]),
  ],
  zoning:[shot(1,"پهنه‌های مدیریت","Management zones",views.zoning,{overlay:"zones"})],
  "orchard-irrigation":[
    shot(3,"پمپ باغ","Orchard pump",views["orchard-irrigation"]),
    shot(2,"برش ناحیهٔ ریشه","Root cross-section",[-159.22,1.86,29.74,-158.77,1.25,26.86,51]),
    shot(3,"قرائت کنتور","Water totalizer",[-103.55,1.86,111.28,-103,1.18,109,48]),
  ],
  "field-intelligence":[
    shot(4,"ایستگاه هواشناسی","Weather station",views["field-intelligence"]),
    shot(4,"باران‌سنج","Rain gauge",[189.09,3.04,177.33,189.88,2.19,175,46]),
    shot(5,"پهپاد پایش باغ","Survey drone",[-164.23,10.64,29.18,-165,9,24,49]),
    shot(5,"پوشش گیاهی","Vegetation index",[-161,110,120,-174,0,-18,55],{overlay:"health"}),
    shot(7,"کالیبراسیون ادوات","Application rates",[278.45,2.14,-168,279,1.41,-172,48]),
    shot(9,"رسیدگی سیب","Apple ripeness",[-155.09,2.13,28.24,-155.36,1.444,26.61,49]),
    shot(10,"وزن برداشت","Harvested weight",[-135,182,156,-180,0,-24,55],{overlay:"zones"}),
  ],
  pests:[
    shot(6,"شمارش تله","Trap counts",[-153.15,1.79,28.7,-152.48,1.55,26.64,44]),
    shot(6,"علف هرز","Weed patch",[-152.85,1.39,28.49,-152.67,.713,26.85,43],{minHeight:.7}),
    shot(6,"بازدید موضعی","Inspection area",[-154,64,76,-153,0,14,54],{overlay:"health"}),
  ],
  guidance:[
    shot(8,"عرض گذر","Pass width",views.guidance,{track:"combine",overlay:"passes"}),
    shot(8,"گیرندهٔ ماهواره‌ای","GNSS receiver",[126,10,42,123,3.7,38,43],{track:"combine"}),
  ],
  machinery:[
    shot(1,"کمباین در حال کار","Combine telemetry",views.machinery,{track:"combine",overlay:"passes"}),
    shot(2,"تعمیرگاه و موعد سرویس","Workshop diagnostics",[241.75,2.34,-173.24,241,1.53,-176.5,47]),
  ],
  storage:[
    shot(3,"پایش سیلو","Silo monitoring",views.storage),
    shot(3,"رطوبت دانه","Grain moisture",[165.7,2.19,-169.4,165,1.38,-172,42]),
    shot(4,"درب و کمپرسور","Door & compressor",[-196.2,2.4,105.4,-201,1.8,103.4,48]),
    shot(5,"دوربین سورت","Optical grader",[-33.27,2.02,69.94,-33.5,1.59,67.18,48],line),
    shot(6,"شست‌وشو و خشک‌کن","Washer & dryer",[-29.33,2.61,71.69,-29.65,1.4,67.16,46],line),
    shot(7,"ترازو و چاپگر","Scale & printer",[-35.75,1.78,75.99,-36,1.31,74.18,46],line),
    shot(8,"اولویت خروج","Dispatch queue",[-23.94,2.66,78.51,-21.3,1.36,74.88,49],dock),
  ],
  delivery:[
    shot(9,"بارگیری","Loading",[-22.28,2.65,72.7,-17.32,1.81,71,49],dock),
    shot(9,"مسیر ارسال","Dispatch route",[144,156,292,52,1,160,52],{overlay:"route"}),
    shot(10,"دمای محموله","Cargo temperature",[-1,5.28,87,-4,2.03,71,48]),
    shot(11,"رهگیری سری تولید","Scan lot code",[-36.22,1.63,75.24,-36.11,1.2,74.29,42],line),
  ],
};
