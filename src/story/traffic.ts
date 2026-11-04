import type { Cue, DeviceId } from "./cues";
import { downPath, PARENT, upPath } from "./network";

// The packets on the wire at one moment of a recording: the main site's rules (farmAt in its
// network/story.ts), on this farm's topology, at a calm pace: each hop takes the time its real length
// takes at a steady speed (`hopTime`, from the drawn cable), so a bead never darts. A reading lands
// on screen at its cue, so it left the device that long before; a command goes down and the device's
// answer comes back up before the state cue; every link checks in on its own slow rhythm.

export type PacketKind = "data" | "cmd" | "health" | "alarm";
/**
 * A packet in flight: `p` runs 0 → 1 over the whole path, which takes `dur` seconds; `w` is each
 * hop's share of that time. `label` is what it carries, as the platform will show it.
 */
export type Packet = { kind: PacketKind; path: DeviceId[]; p: number; w: number[]; dur: number; label?: string };

/** What a packet carries, by cue: the reading a data cue lands, the state a command asks for. */
export type Labels = {
  data: (i: number) => string | undefined;
  /** the packet a data cue carries, field by field (its device's command structure) */
  row: (i: number) => number[] | undefined;
  cmd: (i: number) => string | undefined;
  answer: (i: number) => string | undefined;
  alarm: string;
  sms: string;
};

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

/** How long after it lands a packet's arrival is still drawn (a ripple at the device), s. */
export const LINGER = 0.9;

function travel(out: Packet[], kind: PacketKind, path: DeviceId[], start: number, length: number, t: number, w: number[], label?: string) {
  if (path.length < 2 || t < start || t > start + length + LINGER) return;
  out.push({ kind, path, p: length > 0 ? (t - start) / length : 1, w, dur: Math.max(length, 0.01), label });
}

/** A command's time down and back up: what the recording leaves before the device's state shows, when that is room enough. */
function cmdGap(cues: Cue[], i: number, total: number) {
  const c = cues[i] as Extract<Cue, { name: "cmd" }>;
  const next = cues.slice(i + 1).find((n) => (n.name === "state" || n.name === "found") && n.device === c.to);
  return next && next.t - c.t < total * 2 + 2 ? next.t - c.t : total * 2;
}

/** Heartbeat timing on the k-th link of a moment: its period, phase and the time it takes. */
const beat = (k: number, child: DeviceId, hopTime: HopTime) => {
  const period = 7 + hash(k) * 4;
  return { period, phase: hash(k + 40) * period, dur: hopTime(child, PARENT[child]) * 1.6 };
};

/** What each device has sent and been asked, as of video time t: what its tag says and when. */
export type Ledger = {
  /** its last reading: the value, and how long ago it left and (once there) landed in the cloud */
  read: Map<DeviceId, { v?: string; row?: number[]; sentAgo: number; landedAgo?: number }>;
  /** its last command: how long ago it was sent, and whether its answer is on the way back or done */
  cmd: Map<DeviceId, { label?: string; sentAgo: number; phase: "down" | "up" | "done"; doneAgo?: number }>;
  /** its last health check, how long ago it got through */
  health: Map<DeviceId, number>;
};

export function ledgerAt(cues: Cue[], t: number, links: DeviceId[], linkDown: boolean, hopTime: HopTime, labels?: Labels): Ledger {
  const L: Ledger = { read: new Map(), cmd: new Map(), health: new Map() };
  for (const [i, c] of cues.entries()) {
    if (c.name === "data") {
      const total = timing(upPath(c.from, c.to), hopTime).total, left = c.t - total;
      if (left <= t) L.read.set(c.from, { v: labels?.data(i), row: labels?.row(i), sentAgo: t - left, landedAgo: t >= c.t ? t - c.t : undefined });
    } else if (c.name === "cmd" && c.t <= t) {
      const total = timing(downPath(c.to, c.from ?? "cloud"), hopTime).total, gap = cmdGap(cues, i, total);
      const ago = t - c.t;
      L.cmd.set(c.to, { label: labels?.cmd(i), sentAgo: ago, phase: ago < gap / 2 ? "down" : ago < gap ? "up" : "done", doneAgo: ago >= gap ? ago - gap : undefined });
    }
  }
  for (const [k, child] of links.entries()) {
    const parent = PARENT[child];
    if (!parent || (parent === "cloud" && linkDown)) continue;
    const { period, phase, dur } = beat(k, child, hopTime);
    const n = Math.floor((t - phase - dur) / period);
    if (n >= 0) L.health.set(child, t - (phase + n * period + dur));
  }
  return L;
}

/** The station a device reports through (itself if it is one). */
const stationOf = (d: DeviceId) => upPath(d).find((x) => PARENT[x] === "gateway" || PARENT[x] === "cloud") ?? d;

/**
 * Packets at video time t. `links` are the moment's links (child ids), for the heartbeats; `linkDown`
 * says whether the internet is down now (no heartbeats to the cloud then).
 */
export function packetsAt(cues: Cue[], t: number, links: DeviceId[], linkDown: boolean, alarmed: Set<DeviceId>, hopTime: HopTime, labels?: Labels): Packet[] {
  const out: Packet[] = [];
  const go = (kind: PacketKind, path: DeviceId[], start: number, length?: number, label?: string) => {
    const { total, w } = timing(path, hopTime);
    travel(out, kind, path, start, length ?? total, t, w, label);
  };
  let syncStart = -1;
  for (const [i, c] of cues.entries()) {
    switch (c.name) {
      case "alarm":
        // the station reports the lost device up to the cloud
        go("alarm", upPath(stationOf(c.device)), c.t, undefined, labels?.alarm);
        break;
      case "sms": {
        // the text comes down from the cloud and lands on the phone at its cue
        const { total } = timing(["cloud", "phone"], hopTime);
        go("alarm", ["cloud", "phone"], c.t - total, undefined, labels?.sms);
        break;
      }
      case "sync":
        syncStart = c.t;
        break;
      case "synced":
        // buffered readings stream up while the gateway catches up
        if (syncStart >= 0) for (let k = 0; syncStart + k * 0.8 < c.t; k++) go("data", ["server", "modem", "cloud"], syncStart + k * 0.8);
        break;
      case "data": {
        const path = upPath(c.from, c.to);
        go("data", path, c.t - timing(path, hopTime).total, undefined, labels?.data(i));
        break;
      }
      case "cmd": {
        const down = downPath(c.to, c.from ?? "cloud");
        const { total } = timing(down, hopTime);
        // down and the answer back up before the device's state shows; when the recording leaves less
        // room than that, the two halves share what there is
        const gap = cmdGap(cues, i, total);
        go("cmd", down, c.t, gap / 2, labels?.cmd(i));
        go("data", [...down].reverse(), c.t + gap / 2, gap / 2, labels?.answer(i));
        break;
      }
    }
  }
  // heartbeats on every link of the moment, slow and unhurried
  for (const [k, child] of links.entries()) {
    const parent = PARENT[child];
    if (!parent || alarmed.has(child) || (parent === "cloud" && linkDown)) continue;
    const { period, phase, dur } = beat(k, child, hopTime);
    const n = Math.floor((t - phase) / period);
    go("health", [child, parent], phase + n * period, dur);
    // the one before, while its ripple fades
    go("health", [child, parent], phase + (n - 1) * period, dur);
  }
  return out;
}
