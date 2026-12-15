// The existing platform-capture sidecars also contain editorial events we don't draw.
export type Cue = { t: number; name: string; device?: string; on?: boolean; pct?: number; from?: string; v?: string };
export type Recording = { duration: number; cues: Cue[] };
export type Playback = { on: Record<string, boolean>; since: Record<string, number>; level: Record<string, number>; reading?: string };

export function stateAt(cues: Cue[], time: number): Playback {
  const state: Playback = { on: {}, since: {}, level: {} };
  for (const cue of cues) {
    if (cue.t > time) continue;
    if (cue.name === "data" && cue.v) state.reading = cue.v;
    if (cue.name !== "state" || !cue.device) continue;
    const id = cue.device;
    if (cue.on !== undefined) {
      if (cue.on && !state.on[id]) state.since[id] = time - cue.t;
      state.on[id] = cue.on;
    }
    if (cue.pct !== undefined) state.level[id] = cue.pct / 100;
  }
  return state;
}
