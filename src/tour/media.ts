import { LANG, THEME, type Tx } from "../story/lang";
import type { Recording } from "../story/cues";
import { tx, type Step } from "./scenario";
import { dashboard } from "./dashboard";
import widgetSamples from "./widget-samples.json";

export type Clip = { id: string; title: Tx; path: string; rec: Recording; lang: string; widget: boolean };

// Full platform recordings available alongside the individual widget samples.
const names: Record<string, Tx> = {
  "office-farms": tx("مدیریت مزرعه‌ها", "Farm management"),
  "office-map": tx("نقشهٔ مزرعه", "Farm map"),
  "office-dashboards": tx("داشبورد و نمودارها", "Dashboard charts"),
  "office-reports": tx("گزارش‌ها", "Reports"),
  arrival: tx("کشف دستگاه‌ها", "Device discovery"),
  ghMonitor: tx("ویجت‌های گلخانه", "Greenhouse widgets"),
  orMonitor: tx("ویجت‌های باغ", "Orchard widgets"),
  pivot: tx("دستگاه پیوت", "Pivot device"),
  water: tx("تجهیزات آب", "Water devices"),
  wxMonitor: tx("ایستگاه هواشناسی", "Weather station"),
  weather: tx("ویجت‌های هواشناسی", "Weather widgets"),
};
const files = import.meta.glob<Recording>(
  "../story/rec/*/*/{office-*,arrival,ghMonitor,orMonitor,pivot,water,weather,wxMonitor}.json",
  { eager: true, import: "default" },
);
const sample: Recording = { duration: 6, cues: [] };

// In the office the first four recordings follow the camera, one per view.
export function defaultClip(step: Step, subject: number, clips: Clip[]) {
  if (step.id !== "platform") return 0;
  return Math.max(0, clips.findIndex(c => c.id === step.clips[subject]));
}

export function clipsFor(step: Step, subject = 0): Clip[] {
  const widgets = dashboard[step.id][subject].map((id) => ({
    id,
    title: widgetSamples[id],
    path: import.meta.env.BASE_URL + "platform/widgets/" + LANG + "/" + id,
    rec: sample,
    lang: LANG,
    widget: true,
  }));
  const originals = step.clips.flatMap((id) => {
    if (!Object.hasOwn(names, id)) return [];
    for (const lang of LANG === "en" ? ["en", "fa"] : ["fa"]) {
      for (const theme of [THEME, THEME === "light" ? "dark" : "light"]) {
        const key = lang + "/" + theme + "/" + id;
        const rec = files["../story/rec/" + key + ".json"];
        const title = lang === LANG ? names[id] : tx(names[id].fa, names[id].en + " (Persian)");
        if (rec) return [{ id, title, path: import.meta.env.BASE_URL + "platform/rec/" + key, rec, lang, widget: false }];
      }
    }
    return [];
  });
  return [...widgets, ...originals];
}
