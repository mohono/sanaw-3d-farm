import { LANG, THEME, type Tx } from "../story/lang";
import type { Recording } from "../story/cues";
import { tx, type Step } from "./scenario";

const names: Record<string, Tx> = {
  "office-dashboards":tx("داشبورد","Dashboard"), "office-map":tx("نقشه","Map"),
  "office-farms":tx("قطعه‌ها","Plots"), "office-reports":tx("گزارش‌ها","Reports"),
  arrival:tx("کشف دستگاه‌ها","Device discovery"), ghFilter:tx("فشار فیلتر","Filter pressure"),
  ghRefill:tx("پر کردن مخزن","Tank refill"), hubBooster:tx("بوستر پمپ","Booster pump"),
  ghFert:tx("تزریق کود","Dosing"), ghCool:tx("سرمایش","Cooling"), ghMonitor:tx("پایش اقلیم","Climate"),
  ghCo2:tx("دی‌اکسید کربن","CO₂"), ghScreen:tx("پرده","Shade"), ghHeat:tx("گرمایش","Heating"),
  greenhouse:tx("فن‌ها","Fan control"), ghAlert:tx("گزارش هشدار","Alert log"), orEt:tx("آبیاری قطره‌ای","Drip control"),
  orMonitor:tx("پایش باغ","Orchard sensors"), pivotSoil:tx("کنترل پیوت","Pivot control"), orchard:tx("آبیاری باغ","Orchard irrigation"),
  pivot:tx("پیوت","Pivot"), wxMonitor:tx("ایستگاه هواشناسی","Weather station"), wxEt:tx("تبخیر و تعرق","Evapotranspiration"),
  orFrost:tx("خطر یخبندان","Frost risk"), weather:tx("هواشناسی","Weather"), orCold:tx("سردخانه","Cold room"), grainAir:tx("تهویهٔ سیلو","Silo fans"),
};
const files = import.meta.glob<Recording>("../story/rec/*/*/*.json", { eager: true, import: "default" });
export function clipsFor(step: Step) {
  const languages = LANG === "en" ? ["en", "fa"] : ["fa"];
  return step.clips.flatMap(id => {
    for (const lang of languages) {
      for (const theme of [THEME, THEME === "light" ? "dark" : "light"]) {
        const key = lang + "/" + theme + "/" + id;
        const rec = files["../story/rec/" + key + ".json"];
        const title = lang === LANG ? names[id] : tx(names[id].fa,names[id].en + " (Persian)");
        if (rec) return [{ id, title, path: "/platform/rec/" + key, rec, lang }];
      }
    }
    return [];
  }).sort((a,b) => Number(a.lang !== LANG) - Number(b.lang !== LANG));
}
export type Clip = ReturnType<typeof clipsFor>[number];
