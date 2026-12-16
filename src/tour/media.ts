import { LANG, THEME, type Tx } from "../story/lang";
import type { Recording } from "../story/cues";
import { tx, type Step } from "./scenario";
import { deviceWidgets, playlists, recordings } from "./dashboard";
import widgetSamples from "./widget-samples.json";

export type Clip = {
  id: string;
  title: Tx;
  path: string;
  rec: Recording;
  lang: string;
  widget: boolean;
};

const files = import.meta.glob<Recording>("../story/rec/*/*/{office-*,arrival,orMonitor,water}.json", {
  eager: true,
  import: "default",
});
const sample: Recording = { duration: 6, cues: [] };

function isDevice(id: string): id is keyof typeof deviceWidgets {
  return Object.hasOwn(deviceWidgets, id);
}

export function clipsFor(step: Step, subject = 0): Clip[] {
  const clips: Clip[] = [];
  for (const id of playlists[step.id]?.[subject] ?? []) {
    if (isDevice(id)) {
      clips.push({
        id,
        title: widgetSamples[id],
        lang: LANG,
        rec: sample,
        widget: true,
        path: import.meta.env.BASE_URL + "platform/widgets/" + LANG + "/" + id,
      });
      continue;
    }
    const [fa, en] = recordings[id];
    const themes = [THEME, THEME === "light" ? "dark" : "light"];
    const langs = LANG === "en" ? ["en", "fa"] : ["fa"];
    const key = langs
      .flatMap((lang) => themes.map((theme) => lang + "/" + theme + "/" + id))
      .find((key) => files["../story/rec/" + key + ".json"]);
    if (!key) continue;
    const lang = key.split("/")[0];
    clips.push({
      id,
      title: tx(fa, lang === LANG ? en : en + " (Persian)"),
      lang,
      widget: false,
      rec: files["../story/rec/" + key + ".json"],
      path: import.meta.env.BASE_URL + "platform/rec/" + key,
    });
  }
  return clips;
}
