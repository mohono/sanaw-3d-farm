import { LANG, THEME, type Tx } from "../story/lang";
import type { Recording } from "../story/cues";
import { tx, type Step } from "./scenario";
import { playlists, recordings } from "./dashboard";

export type Clip = {
  id: string;
  title: Tx;
  path: string;
  rec: Recording;
  lang: string;
};

const files = import.meta.glob<Recording>("../story/rec/*/*/{office-*,arrival}.json", {
  eager: true,
  import: "default",
});
export function clipsFor(step: Step, subject = 0): Clip[] {
  const clips: Clip[] = [];
  for (const id of playlists[step.id]?.[subject] ?? []) {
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
      rec: files["../story/rec/" + key + ".json"],
      path: import.meta.env.BASE_URL + "platform/rec/" + key,
    });
  }
  return clips;
}
