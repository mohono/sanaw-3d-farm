import type { Recording } from "./cues";

// The platform moments of the tour: at a stop, a real recording of the SANAW platform plays in the
// dock while the farm answers it. Each is named after its chapter; its video is
// public/platform/rec/<locale>/<theme>/<id>.mp4 and its cue file sits beside this file under rec/.
// The copy follows the main site's public wording and nothing more.

export type MomentId = "water";

const LOCALE = "en";
const THEME = "dark";

const files = import.meta.glob<Recording>("./rec/*/*/*.json", { eager: true, import: "default" });
const rec = (id: MomentId) => {
  const r = files[`./rec/${LOCALE}/${THEME}/${id}.json`];
  if (!r) throw new Error(`no recording for the ${id} moment`);
  return r;
};

export type Moment = {
  id: MomentId;
  rec: Recording;
  video: string;
  poster: string;
  /** where on the farm, and which part of the platform */
  place: string;
  title: string;
  desc: string;
  /** what happens in the field, in order */
  fields: string[];
};

const moment = (id: MomentId, text: Pick<Moment, "place" | "title" | "desc" | "fields">): Moment => ({
  id,
  rec: rec(id),
  video: `/platform/rec/${LOCALE}/${THEME}/${id}.mp4`,
  poster: `/platform/rec/${LOCALE}/${THEME}/${id}.webp`,
  ...text,
});

export const MOMENTS: Record<MomentId, Moment> = {
  // placeholder: the main site's Control recording, until this farm's own is made
  water: moment("water", {
    place: "Water hub",
    title: "Control",
    desc: "Switch a pump from the dashboard. You get a few seconds to cancel, the switch waits for the device to confirm, and a schedule can turn it off for you later.",
    fields: [
      "The command travels down to the relay that drives the pump.",
      "The relay answers, and only then does the switch show On.",
      "The timer runs on the device itself, even through a power cut.",
    ],
  }),
};

/** How long a moment's recording runs, seconds: the length of the camera move it plays over. */
export const momentLength = (id: MomentId) => MOMENTS[id].rec.duration;
