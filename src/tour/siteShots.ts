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

const officeLink = [131.44,2.59,159.05,130.58,2.27,157.18,43];
const officeScreen = [126,2.4,158.46,126,2.35,157,46];
const link = { ...office, minWidth: 2.15 };
const fanView = [-46.95,2.4,37.28,-47.4,2.13,40,47];

export const siteShots: Record<string,Shot[]> = {
  overview:[
    shot(1,"حسگر دما و رطوبت","DHT22 probe",[-41.50,2.51,36.48,-41.55,2.417,36,43],{...tomato,minWidth:.28,cutaway:true}),
    shot(2,"تابلوی خورشیدی غرب","West solar cabinet",[-40.7,2.14,47.55,-41,1.76,44,55],{cabinet:"ghA.climate",minWidth:2.55}),
    shot(3,"از برد حسگر تا اکسس‌پوینت","EndDevice to AccessPoint",[-40.96,2.04,45.66,-41,1.92,44.18,38],{cabinet:"ghA.climate",minWidth:1.32}),
    shot(4,"دادهٔ گلخانه در ساختمان مدیریت","Greenhouse · HAT to Fog",officeLink,link),
    shot(5,"داشبورد اقلیم گلخانه","Greenhouse dashboard",officeScreen,monitor),
    shot(6,"دبی‌سنج خط اصلی","Main line flow meter",[-60.48,1.98,223.94,-60.95,1.31,222,44],{minWidth:1.75}),
    shot(7,"تابلوی ایستگاه پمپاژ","Pumping station cabinet",[-76,2.05,239.82,-76,1.94,238.18,39],{cabinet:"water.flow",minWidth:1.32}),
    shot(8,"دادهٔ پمپاژ در ساختمان مدیریت","Water · HAT to Fog",officeLink,link),
    shot(9,"داشبورد دبی آب","Water dashboard",officeScreen,monitor),
    shot(10,"شبکهٔ مزرعه","Farm network",[75,560,443,118,0,66,63],{overlay:"network",minWidth:990}),
    shot(11,"جریان داده‌ها از هت به فاگ","All readings from HAT to Fog",officeLink,link),
    shot(12,"کنترل خودکار","Automatic control",fanView,tomato),
    shot(13,"کنترل دستی","Operator control",fanView,tomato),
  ],
  "greenhouse-irrigation":[
    shot(3,"اختلاف فشار فیلتر","Filter pressure drop",views["greenhouse-irrigation"]),
    shot(1,"رطوبت بستر و تابش","Moisture & sun",[-41.44,1.65,37.68,-41.84,1.21,36,42],tomato),
    shot(2,"برنامهٔ شیرها","Valve schedule",[48.66,2.08,60.5,48.48,1.58,58.4,45]),
    shot(3,"نشتی روی کلکتور","Manifold leak",[58,1.6,61.78,58.28,1.24,59.42,54]),
  ],
  fertigation:[
    shot(4,"واحد تزریق","Dosing skid",views.fertigation),
    shot(4,"نمونهٔ محلول و زه‌آب","Feed & drainage",[52.38,1.62,62.12,52.95,.95,60.44,54]),
  ],
  climate:[
    shot(5,"فن و پد","Fans & pad",[-43.75,2.4,37.28,-44.2,2.13,40,47],tomato),
    shot(5,"پایش اقلیم","Climate monitoring",[-41.42,2.48,37.5,-41.42,2.4,36,42],tomato),
    shot(6,"پردهٔ سایه‌بان","Shade screen",[-20,2.8,24,-28,6.2,-4,52]),
    shot(6,"نور مکمل","LED lighting",[-41,3.49,39.12,-41,4.45,35.8,53],tomato),
  ],
  "crop-health":[
    shot(7,"تله و برگ‌های پژمرده","Trap & wilted leaves",[-42.55,1.89,37.64,-42.29,1.64,36,44],tomato),
    shot(8,"شمارش و اندازهٔ میوه","Fruit count & size",[-40.42,1.94,37.79,-40.04,1.78,36,49],tomato),
  ],
  energy:[
    shot(9,"برق گلخانه","Power supply",[45.25,2.52,66,44,1.91,62,54]),
    shot(9,"بازخورد موتور","Motor feedback",[55.54,1.87,60.9,55.78,1.54,58.96,49]),
  ],
  zoning:[shot(1,"پهنه‌های مدیریت","Management zones",views.zoning,{overlay:"zones"})],
  "orchard-irrigation":[
    shot(3,"پمپ باغ","Orchard pump",views["orchard-irrigation"]),
    shot(2,"برش ناحیهٔ ریشه","Root cross-section",[-159.22,1.86,29.74,-158.77,1.25,26.86,51]),
    shot(3,"قرائت کنتور","Water totalizer",[-107.2,2.46,110.44,-107.18,1.59,108.2,44]),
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
    shot(2,"تعمیرگاه و موعد سرویس","Workshop diagnostics",[241.75,2.34,-173.24,241.7,1.44,-176.5,47]),
  ],
  storage:[
    shot(3,"پایش سیلو","Silo monitoring",views.storage),
    shot(3,"رطوبت دانه","Grain moisture",[165.7,2.19,-169.4,165,1.38,-172,42]),
    shot(4,"فن کندانسور","Condenser fan",[-202.4,11.38,106.34,-206.67,6.6,103.5,50]),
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
