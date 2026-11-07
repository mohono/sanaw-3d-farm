import { DURATION, momentSpans, type MomentSpan } from "../tour/chapters";

// Inside a platform moment the recording is the clock, as on the main site: the tour reads the
// video's time, so the camera, the farm and the screen never drift apart, and it waits while the
// video can't play. Outside a moment the tour runs on the frame clock as before.

/** The dock's video, with the moment it holds in `data-moment`; set by the dock. */
export const media: { video: HTMLVideoElement | null } = { video: null };

/** Whether the dock is showing, and how much of the screen's width it covers from the right. */
export const dock = { open: false, cover: 0 };

/** The moment playing at tour time t. */
export const momentAt = (t: number) => momentSpans.find((m) => t >= m.t0 && t < m.t1) ?? null;

/** The moment playing at t, or else the next one (round the loop), so its video can load in time. */
export function momentNear(t: number): MomentSpan | null {
  if (!momentSpans.length) return null;
  return momentAt(t) ?? momentSpans.find((m) => m.t0 > t) ?? momentSpans[0];
}

/** Seconds the dock comes in before its recording starts, and stays after it ends. */
export const DOCK_LEAD = 1.2, DOCK_TAIL = 0.4;
export const dockShows = (t: number, m: MomentSpan | null) => !!m && t >= m.t0 - DOCK_LEAD && t < m.t1 + DOCK_TAIL;

let active: string | null = null;
let last = NaN;

/** The tour's next time from `time`, while playing. */
export function follow(time: number, delta: number): number {
  const m = momentAt(time), v = media.video;
  // no video (a moment not recorded yet, playing its script): the frame clock, as between moments
  if (!m || !v || v.dataset.moment !== m.id || !v.getAttribute("src")) {
    active = null;
    return (last = Math.min(time + Math.min(delta, 0.1), DURATION));
  }
  // just arrived, or someone moved the tour (the rail, a script): put the video there
  if (active !== m.id || time !== last) {
    v.currentTime = time - m.t0;
    active = m.id;
  }
  if (v.paused && !v.ended) v.play().catch(() => {});
  if (v.seeking || v.readyState < 3) return (last = time);
  if (v.ended || v.currentTime >= m.t1 - m.t0 - 0.02) return (last = m.t1);
  return (last = m.t0 + v.currentTime);
}

/** Every frame: outside a moment, or with the tour stopped, the video holds still on the tour's time. */
export function settle(time: number, playing: boolean) {
  const v = media.video;
  if (!v) return;
  const m = momentAt(time);
  if (!playing || !m) {
    if (!v.paused) v.pause();
    active = null;
  }
  if (!playing && m && v.dataset.moment === m.id && !v.seeking && Math.abs(v.currentTime - (time - m.t0)) > 0.05) v.currentTime = time - m.t0;
}
