import samples from "../tour/widget-samples.json";
import type { Station } from "../tour/instruments";
import type { Shot } from "../tour/shot";
import type { Playback } from "./cues";

// The mounted player's current sample. Undefined lets the free farm run its normal simulation.
export const demonstration: { step: string; subject: number; shot?: Shot; paused: boolean; widgetFrame?: number; video?: HTMLVideoElement; clip: string; state?: Playback; arrive?: () => void } = { step: "", subject: 0, paused: false, clip: "" };
// Pond chemistry and actuator states share the same physical screen.
export function widgetReading(id: Station) {
  const {clip, widgetFrame} = demonstration;
  const paired = (id === "pond" && clip === "inlet") || (id === "inlet" && clip === "pond");
  if (widgetFrame === undefined || (clip !== id && !paired) || !Object.hasOwn(samples,id)) return;
  const frames = samples[id as keyof typeof samples].frames;
  return frames[Math.min(widgetFrame,frames.length-1)];
}

export const storyOn = (id: string) => demonstration.state?.on[id];
export const storyLevel = (id: string) => demonstration.state?.level[id];
export const storyOnFor = (id: string) => storyOn(id) ? demonstration.state?.since[id] : undefined;
