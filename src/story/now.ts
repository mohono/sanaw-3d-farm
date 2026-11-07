import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { tour } from "../tour/state";
import { dockShows, momentNear } from "./clock";
import { stateAt, type DeviceId, type StoryState } from "./cues";
import { MOMENTS, type Moment } from "./moments";
import type { Ledger } from "./traffic";
import type { MomentSpan } from "../tour/chapters";

// The platform story at this frame, worked out once and read by the tags, the wires and the farm's
// own machines. Outside the tour it stays empty, so every machine runs exactly as it always has.

export const story = {
  /** the moment showing in the dock now, if any */
  moment: null as Moment | null,
  span: null as MomentSpan | null,
  /** the dock is showing it */
  open: false,
  /** the camera is at the moment's stop: from the chapter's start to just after the recording */
  here: false,
  /** video time, clamped to the recording */
  t: 0,
  state: null as StoryState | null,
  /** what each device has sent and been asked so far (the wires work it out, from the cables' lengths) */
  ledger: null as Ledger | null,
  /** the devices a packet is passing through right now (the hops it is on), for the architecture tree */
  hot: new Set<DeviceId>(),
};

/**
 * What the recording says a device is doing, while the tour is at its stop; undefined otherwise, and
 * for devices this stop doesn't drive, so the farm keeps its own behaviour.
 */
export function storyOn(id: DeviceId): boolean | undefined {
  if (!story.here || !story.moment?.drives?.includes(id) || !story.state) return undefined;
  return !!story.state.on[id];
}

/** The level the recording last set a drive to, 0–1, while the tour is at its stop and drives it; undefined otherwise. */
export function storyLevel(id: DeviceId): number | undefined {
  if (!story.here || !story.moment?.drives?.includes(id) || !story.state) return undefined;
  const p = story.state.pct[id];
  return p === undefined ? undefined : p / 100;
}

/** Seconds since the recording last switched a device on, while it is driven and on. */
export function storyOnFor(id: DeviceId): number | undefined {
  if (storyOn(id) !== true) return undefined;
  return story.state!.onAgo[id];
}

/** Keeps `story` current: after the tour moves (−4), before the farm's machines work out where they are (−3). */
export function useStoryClock() {
  useFrame(() => {
    const span = momentNear(tour.time);
    const m = span ? MOMENTS[span.id] : null;
    story.span = span;
    story.moment = m;
    story.open = dockShows(tour.time, span);
    story.here = !!span && tour.chapter === span.chapter && tour.time < span.t1 + 0.4;
    story.t = m && span ? THREE.MathUtils.clamp(tour.time - span.t0, 0, m.rec.duration) : 0;
    story.state = m && (story.here || story.open) ? stateAt(m.rec.cues, story.t) : null;
  }, -3.5);
}
