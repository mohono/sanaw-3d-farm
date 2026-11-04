import type { Cue, DeviceId } from "./cues";
import { downPath, PARENT, upPath } from "./network";

// The packets on the wire at one moment of a recording: the main site's rules (farmAt in its
// network/story.ts), on this farm's topology, at a calm pace: each hop takes the time its real length
// takes at a steady speed (`hopTime`, from the drawn cable), so a bead never darts. A reading lands
// on screen at its cue, so it left the device that long before; a command goes down and the device's
// answer comes back up before the state cue; every link checks in on its own slow rhythm.

export type PacketKind = "data" | "cmd" | "health" | "alarm";
/** A packet in flight: `p` runs 0 → 1 over the whole path; `w` is each hop's share of its time. */
export type Packet = { kind: PacketKind; path: DeviceId[]; p: number; w: number[] };

/** Seconds a hop takes, from its two ends. */
export type HopTime = (a: DeviceId, b: DeviceId) => number;

/** Stable pseudo-random in [0, 1), so heartbeats don't jump when seeking. */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Each hop's time along a path, and their sum. */
function timing(path: DeviceId[], hopTime: HopTime) {
  const times = path.slice(1).map((b, i) => hopTime(path[i], b));
  const total = times.reduce((a, b) => a + b, 0);
  return { total, w: times.map((x) => (total > 0 ? x / total : 1 / times.length)) };
}

function travel(out: Packet[], kind: PacketKind, path: DeviceId[], start: number, length: number, t: number, w: number[]) {
  if (path.length < 2 || t < start || t > start + length) return;
  out.push({ kind, path, p: length > 0 ? (t - start) / length : 1, w });
}

/** The station a device reports through (itself if it is one). */
const stationOf = (d: DeviceId) => upPath(d).find((x) => PARENT[x] === "gateway" || PARENT[x] === "cloud") ?? d;

/**
 * Packets at video time t. `links` are the moment's links (child ids), for the heartbeats; `linkDown`
 * says whether the internet is down now (no heartbeats to the cloud then).
 */
export function packetsAt(cues: Cue[], t: number, links: DeviceId[], linkDown: boolean, alarmed: Set<DeviceId>, hopTime: HopTime): Packet[] {
  const out: Packet[] = [];
  const go = (kind: PacketKind, path: DeviceId[], start: number, length?: number) => {
    const { total, w } = timing(path, hopTime);
    travel(out, kind, path, start, length ?? total, t, w);
  };
  let syncStart = -1;
  for (const [i, c] of cues.entries()) {
    switch (c.name) {
      case "alarm":
        // the station reports the lost device up to the cloud
        go("alarm", upPath(stationOf(c.device)), c.t);
        break;
      case "sms": {
        // the text comes down from the cloud and lands on the phone at its cue
        const { total } = timing(["cloud", "phone"], hopTime);
        go("alarm", ["cloud", "phone"], c.t - total);
        break;
      }
      case "sync":
        syncStart = c.t;
        break;
      case "synced":
        // buffered readings stream up while the gateway catches up
        if (syncStart >= 0) for (let k = 0; syncStart + k * 0.8 < c.t; k++) go("data", ["gateway", "cloud"], syncStart + k * 0.8);
        break;
      case "data": {
        const path = upPath(c.from, c.to);
        go("data", path, c.t - timing(path, hopTime).total);
        break;
      }
      case "cmd": {
        const down = downPath(c.to, c.from ?? "cloud");
        const { total } = timing(down, hopTime);
        // down and the answer back up before the device's state shows; when the recording leaves less
        // room than that, the two halves share what there is
        const next = cues.slice(i + 1).find((n) => (n.name === "state" || n.name === "found") && n.device === c.to);
        const gap = next && next.t - c.t < total * 2 + 2 ? next.t - c.t : total * 2;
        go("cmd", down, c.t, gap / 2);
        go("data", [...down].reverse(), c.t + gap / 2, gap / 2);
        break;
      }
    }
  }
  // heartbeats on every link of the moment, slow and unhurried
  for (const [k, child] of links.entries()) {
    const parent = PARENT[child];
    if (!parent || alarmed.has(child) || (parent === "cloud" && linkDown)) continue;
    const period = 7 + hash(k) * 4, phase = hash(k + 40) * period;
    const n = Math.floor((t - phase) / period);
    go("health", [child, parent], phase + n * period, hopTime(child, parent) * 1.6);
  }
  return out;
}
