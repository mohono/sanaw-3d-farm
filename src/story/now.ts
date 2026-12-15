import type { Shot } from "../tour/shot";
import type { Playback } from "./cues";

// The mounted player's current sample. Undefined lets the free farm run its normal simulation.
export const demonstration: { step: string; subject: number; shot?: Shot; paused: boolean; clip: string; state?: Playback; arrive?: () => void } = { step: "", subject: 0, paused: false, clip: "" };
const alias = (id: string) => demonstration.clip === "orchard"
  ? id === "orchard.pump" ? "pump" : id === "orchard.vN2" ? "valve" : id
  : id;
export const storyOn = (id: string) => demonstration.state?.on[alias(id)];
export const storyLevel = (id: string) => demonstration.state?.level[id];
export const storyOnFor = (id: string) => storyOn(id) ? demonstration.state?.since[alias(id)] : undefined;
