import type { Cue, DeviceId } from "./cues";
import { downPath, PARENT, upPath } from "./network";

// The packets on the wire at one moment of a recording: the main site's rules (farmAt in its
// network/story.ts), on this farm's topology. A reading lands on screen at its cue, so it left the
// device a few hops earlier; a command goes down and the device's answer comes back up before the
// state cue; every link checks in on its own steady rhythm.

export type PacketKind = "data" | "cmd" | "health" | "alarm";
/** A packet in flight: `p` runs 0 → 1 over the whole path, one equal share of time per hop. */
export type Packet = { kind: PacketKind; path: DeviceId[]; p: number };

/** Seconds per hop for packets not timed by a following cue. */
const HOP = 0.42;

/** Stable pseudo-random in [0, 1), so heartbeats don't jump when seeking. */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function travel(out: Packet[], kind: PacketKind, path: DeviceId[], start: number, length: number, t: number) {
  if (path.length < 2 || t < start || t > start + length) return;
  out.push({ kind, path, p: length > 0 ? (t - start) / length : 1 });
}

/** The station a device reports through (itself if it is one). */
const stationOf = (d: DeviceId) => upPath(d).find((x) => PARENT[x] === "gateway" || PARENT[x] === "cloud") ?? d;

/**
 * Packets at video time t. `links` are the moment's links (child ids), for the heartbeats; `linkDown`
 * says whether the internet is down now (no heartbeats to the cloud then).
 */
export function packetsAt(cues: Cue[], t: number, links: DeviceId[], linkDown: boolean, alarmed: Set<DeviceId>): Packet[] {
  const out: Packet[] = [];
  let syncStart = -1;
  for (const [i, c] of cues.entries()) {
    switch (c.name) {
      case "alarm":
        // the station reports the lost device up to the cloud
        travel(out, "alarm", upPath(stationOf(c.device)), c.t, 2 * HOP, t);
        break;
      case "sms":
        travel(out, "alarm", ["cloud", "phone"], c.t - 0.9, 0.9, t);
        break;
      case "sync":
        syncStart = c.t;
        break;
      case "synced":
        // buffered readings stream up while the gateway catches up
        if (syncStart >= 0) for (let k = 0; syncStart + k * 0.55 < c.t; k++) travel(out, "data", ["gateway", "cloud"], syncStart + k * 0.55, HOP * 1.3, t);
        break;
      case "data": {
        const path = upPath(c.from, c.to);
        const length = (path.length - 1) * HOP;
        travel(out, "data", path, c.t - length, length, t);
        break;
      }
      case "cmd": {
        const down = downPath(c.to, c.from ?? "cloud");
        const next = cues.slice(i + 1).find((n) => (n.name === "state" || n.name === "found") && n.device === c.to);
        const gap = next && next.t - c.t < 3 ? next.t - c.t : (down.length - 1) * HOP * 2;
        travel(out, "cmd", down, c.t, gap / 2, t);
        travel(out, "data", [...down].reverse(), c.t + gap / 2, gap / 2, t);
        break;
      }
    }
  }
  // heartbeats on every link of the moment
  for (const [k, child] of links.entries()) {
    const parent = PARENT[child];
    if (!parent || alarmed.has(child) || (parent === "cloud" && linkDown)) continue;
    const period = 3.2 + hash(k) * 2.6, phase = hash(k + 40) * period;
    const n = Math.floor((t - phase) / period);
    travel(out, "health", [child, parent], phase + n * period, HOP * 1.4, t);
  }
  return out;
}
