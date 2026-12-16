import samples from "../tour/widget-samples.json";
import type { Shot } from "../tour/shot";
import type { Playback } from "./cues";

// The mounted player's current sample. Undefined lets the free farm run its normal simulation.
export const demonstration: { step: string; subject: number; shot?: Shot; paused: boolean; widgetFrame?: number; video?: HTMLVideoElement; clip: string; state?: Playback; arrive?: () => void } = { step: "", subject: 0, paused: false, clip: "" };
// Two playlists split one physical screen across a pair of widgets. Keep
// both halves on the same measurement time while either widget is playing.
type Channel = keyof typeof samples;
const paired: Partial<Record<Channel, Channel>> = {
  pond: "inlet", inlet: "pond", tomato: "cucumber", cucumber: "tomato",
};
export function widgetReading(id: Channel) {
  const {clip, widgetFrame} = demonstration;
  if (widgetFrame === undefined || (clip !== id && clip !== paired[id])) return;
  const frames = samples[id].frames;
  return frames[Math.min(widgetFrame,frames.length-1)];
}

export const storyOn = (id: string) => demonstration.state?.on[id];
export const storyLevel = (id: string) => demonstration.state?.level[id];
export const storyOnFor = (id: string) => storyOn(id) ? demonstration.state?.since[id] : undefined;
