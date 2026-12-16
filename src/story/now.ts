import type { IntroFrame } from "../tour/intro";
import type { Shot } from "../tour/shot";
import type { Playback } from "./cues";

// The mounted player's current sample. Undefined lets the free farm run its normal simulation.
export const demonstration: {
  step: string;
  intro?: IntroFrame;
  walkthroughSlot?: number;
  networkTime?: number;
  subject: number;
  shot?: Shot;
  paused: boolean;
  event?: { source: string; target?: string; t: number; phase: number; value: string; active: string };
  video?: HTMLVideoElement;
  clip: string;
  state?: Playback;
  arrive?: () => void;
} = { step: "", subject: 0, paused: false, clip: "" };

export const storyOn = (id: string) => demonstration.state?.on[id];
export const storyLevel = (id: string) => demonstration.state?.level[id];
export const storyOnFor = (id: string) => (storyOn(id) ? demonstration.state?.since[id] : undefined);
