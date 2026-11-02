// A platform recording's cue file: when, in video time, each thing happens on the farm. The names are
// the main site's (tools/platform-capture in SANAW_Main_Website writes them), so one recording drives
// its 2D diagram and this farm alike.

/** A device on the farm, by zone: "water.pump", "ghA.fan1" and so on. The placeholder recording still says "pump". */
export type DeviceId = string;

export type Cue = { t: number } & (
  | { name: "data"; from: DeviceId; to?: DeviceId }
  | { name: "cmd"; to: DeviceId; from?: DeviceId }
  | { name: "state"; device: DeviceId; on?: boolean; timer?: number; registered?: boolean }
  | { name: "found"; device: DeviceId }
  | { name: "pending"; device: DeviceId }
  | { name: "alarm" | "restore"; device: DeviceId }
  | { name: "link"; down: boolean }
  | { name: "sms" }
  | { name: "run"; at: DeviceId }
  | { name: "sync" | "synced" }
);

export type Recording = { duration: number; cues: Cue[] };
