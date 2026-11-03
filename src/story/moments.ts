import type { Cue, DeviceId, MomentKind, Recording } from "./cues";

// The platform moments of the tour: at a stop, a real recording of the SANAW platform plays in the
// dock while the farm answers it. Each is named after its chapter; its video is
// public/platform/rec/<locale>/<theme>/<id>.mp4 and its cue file sits beside this file under rec/.
// The copy follows the main site's public wording and nothing more.

export type MomentId = "water";

const LOCALE = "en";
const THEME = "dark";

const files = import.meta.glob<Recording>("./rec/*/*/*.json", { eager: true, import: "default" });

type V3 = [number, number, number];

export type Moment = {
  id: MomentId;
  kind: MomentKind;
  rec: Recording;
  video: string;
  poster: string;
  /** where on the farm, and which part of the platform */
  place: string;
  title: string;
  desc: string;
  /** what happens in the field, in order */
  fields: string[];
  /** the devices tagged on the farm while it plays */
  tags: DeviceId[];
  /** where the cloud's tag hangs in the sky for this stop's views */
  cloud: V3;
  /** devices the farm switches as the recording says, while the tour is at this stop */
  drives?: DeviceId[];
  /** where the manager's phone is, when the recording sends a text */
  phone?: V3;
};

type Spec = Omit<Moment, "id" | "rec" | "video" | "poster"> & {
  /** the recording's device names → this farm's ids; null leaves that device's cues out at this stop */
  alias?: Record<string, DeviceId | null>;
};

/** A recording's cues in this farm's ids. */
function aliased(rec: Recording, alias: Record<string, DeviceId | null> = {}): Recording {
  const map = (d: DeviceId) => (d in alias ? alias[d] : d);
  const cues: Cue[] = [];
  for (const c of rec.cues) {
    const out = { ...c } as Record<string, unknown>;
    let keep = true;
    for (const k of ["device", "from", "to", "at"]) {
      if (typeof out[k] !== "string") continue;
      const id = map(out[k] as string);
      if (id === null) keep = false;
      else out[k] = id;
    }
    if (keep) cues.push(out as Cue);
  }
  return { duration: rec.duration, cues };
}

function moment(id: MomentId, { alias, ...spec }: Spec): Moment {
  const rec = files[`./rec/${LOCALE}/${THEME}/${id}.json`];
  if (!rec) throw new Error(`no recording for the ${id} moment`);
  return {
    id,
    rec: aliased(rec, alias),
    video: `/platform/rec/${LOCALE}/${THEME}/${id}.mp4`,
    poster: `/platform/rec/${LOCALE}/${THEME}/${id}.webp`,
    ...spec,
  };
}

export const MOMENTS: Record<MomentId, Moment> = {
  // placeholder: the main site's Control recording, until this farm's own is made; its block valve
  // isn't at the water hub, so it is left out here
  water: moment("water", {
    kind: "control",
    alias: { pump: "water.pump", valve: null },
    place: "Water hub",
    title: "Control",
    desc: "Switch a pump from the dashboard. You get a few seconds to cancel, the switch waits for the device to confirm, and a schedule can turn it off for you later.",
    fields: [
      "The command travels down to the relay that drives the pump.",
      "The relay answers, and only then does the switch show On.",
      "The timer runs on the device itself, even through a power cut.",
    ],
    tags: ["water.pump", "water.booster", "water.flow", "water.tank", "water.station", "gateway", "cloud"],
    cloud: [126, 34, 262],
    drives: ["water.pump"],
  }),
};

/** How long a moment's recording runs, seconds: the length of the camera move it plays over. */
export const momentLength = (id: MomentId) => MOMENTS[id].rec.duration;
