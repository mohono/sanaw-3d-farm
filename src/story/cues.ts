// A platform recording's cue file: when, in video time, each thing happens on the farm. The names are
// the main site's (tools/platform-capture in SANAW_Main_Website writes them), and the state they make
// is the main site's `farmAt` and `badgeFor` (src/components/site/network/story.ts), so one recording
// tells the same story on its 2D diagram and on this farm.

import { LANG, local } from "./lang";

/** A device on the farm, by zone: "water.pump", "ghA.fan1" and so on; plus "gateway" and "cloud". */
export type DeviceId = string;

export type Cue = { t: number } & (
  | { name: "data"; from: DeviceId; to?: DeviceId; /** the reading it carries, as the platform shows it (virtual farm scenes) */ v?: string }
  | { name: "cmd"; to: DeviceId; from?: DeviceId }
  | { name: "state"; device: DeviceId; on?: boolean; timer?: number; registered?: boolean; /** a Variable Drive Controller's level, 0–100 */ pct?: number }
  | { name: "found"; device: DeviceId }
  | { name: "pending"; device: DeviceId }
  | { name: "alarm" | "restore"; device: DeviceId }
  | { name: "link"; down: boolean }
  | { name: "sms" }
  | { name: "run"; at: DeviceId }
  /** a node of a rule chain ran, in the platform's editor: its node id, the device it names, the value it gave */
  | { name: "node"; node: string; device?: DeviceId; value?: string; ok?: boolean }
  | { name: "sync" | "synced" }
);

export type Recording = { duration: number; cues: Cue[] };

/** What the main site's six farm chapters are; a moment tells one of them. */
export type MomentKind = "add" | "monitor" | "control" | "automate" | "alert" | "offline";

/** The farm as the recording has it at one moment of the video. */
export type StoryState = {
  /** installed but not registered yet: shown dimmed until confirmed */
  pending: Set<DeviceId>;
  foundAgo: Record<DeviceId, number>;
  registeredAgo: Record<DeviceId, number>;
  on: Record<DeviceId, boolean>;
  /** seconds since a device last switched on */
  onAgo: Record<DeviceId, number>;
  /** seconds left on a device's off-timer */
  timer: Record<DeviceId, number>;
  alarm: Set<DeviceId>;
  restoredAgo: Record<DeviceId, number>;
  /** the internet link between the gateway and the cloud is down */
  linkDown: boolean;
  runAgo?: { at: DeviceId; ago: number };
  smsAgo?: number;
  sync: "none" | "syncing" | "synced";
  syncedAgo?: number;
  /** the gateway is searching the field: seconds since it asked */
  searchingAgo?: number;
  /** each device's last reading that a cue carried */
  value: Record<DeviceId, string>;
  /** each drive's level, %, as a command last set it */
  pct: Record<DeviceId, number>;
  /** each rule-chain node that has run: seconds since, its value, and whether a condition came out true */
  nodes: Record<string, { ago: number; value?: string; ok?: boolean; device?: DeviceId }>;
};

/** The farm's state at video time t. A pure function of the cues, so seeking and pausing just work. */
export function stateAt(cues: Cue[], t: number): StoryState {
  const s: StoryState = { pending: new Set(), foundAgo: {}, registeredAgo: {}, on: {}, onAgo: {}, timer: {}, alarm: new Set(), restoredAgo: {}, linkDown: false, sync: "none", value: {}, pct: {}, nodes: {} };
  for (const c of cues) if (c.name === "pending") s.pending.add(c.device);
  for (const c of cues) {
    const ago = t - c.t;
    if (ago < 0) continue;
    switch (c.name) {
      case "found":
        s.foundAgo[c.device] = ago;
        break;
      case "state":
        if (c.registered) {
          s.registeredAgo[c.device] = ago;
          s.pending.delete(c.device);
        }
        if (c.on !== undefined) {
          if (c.on && !s.on[c.device]) s.onAgo[c.device] = ago;
          s.on[c.device] = c.on;
        }
        if (c.timer) s.timer[c.device] = Math.max(0, c.timer - ago);
        if (c.pct !== undefined) s.pct[c.device] = c.pct;
        break;
      case "node":
        s.nodes[c.node] = { ago, value: c.value, ok: c.ok, device: c.device };
        break;
      case "alarm":
        s.alarm.add(c.device);
        break;
      case "restore":
        s.alarm.delete(c.device);
        s.restoredAgo[c.device] = ago;
        break;
      case "link":
        s.linkDown = c.down;
        break;
      case "sms":
        s.smsAgo = ago;
        break;
      case "run":
        s.runAgo = { at: c.at, ago };
        break;
      case "sync":
        s.sync = "syncing";
        break;
      case "synced":
        s.sync = "synced";
        s.syncedAgo = ago;
        break;
      case "cmd":
        if (c.from === "gateway" && /station2?$/.test(c.to)) s.searchingAgo = ago;
        break;
      case "data":
        // the reading lands on screen a moment after its cue
        if (c.v && ago > 0.8) s.value[c.from] = c.v;
        break;
    }
  }
  if (s.searchingAgo !== undefined && s.searchingAgo > 3) s.searchingAgo = undefined;
  return s;
}

export type Tone = "ok" | "bad" | "info" | "pending" | "idle";
export type Badge = { text: string; tone: Tone };

/** The main site's words (messages/en.json and fa.json: Story, PlatformUi, PlatformDemo). */
const WORDS = {
  en: {
  found: "Found",
  registered: "Registered",
  searching: "Searching the field…",
  on: "On",
  off: "Off",
  offIn: "Off in {time}",
  runsOffline: "Runs offline",
  chainRun: "Run started",
  connectionLost: "Connection lost",
  connectionBack: "Connection restored",
  offline: "No internet connection",
  onSite: "On-site gateway console",
  cloudRecovering: "Cloud is recovering",
  synced: "Synced with the cloud",
  smsSent: "SMS sent to the manager",
  smsReceived: "SMS: connection lost",
  },
  fa: {
    found: "پیدا شد",
    registered: "ثبت‌شده",
    searching: "در حال جست‌وجوی مزرعه…",
    on: "روشن",
    off: "خاموش",
    offIn: "خاموش تا {time}",
    runsOffline: "قابل اجرا به‌صورت آفلاین",
    chainRun: "اجرا آغاز شد",
    connectionLost: "قطع ارتباط",
    connectionBack: "ارتباط برقرار شد",
    offline: "اتصال اینترنت برقرار نیست",
    onSite: "کنسول محلی گیت‌وی",
    cloudRecovering: "در حال بازیابی ابری",
    synced: "با ابر همگام شد",
    smsSent: "پیامک برای مدیر ارسال شد",
    smsReceived: "پیامک: قطع ارتباط",
  },
};
export const LABELS = WORDS[LANG];

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The status a device shows now, if any: the main site's rules, plus "Off" for a switch that isn't on. */
export function badgeFor(d: DeviceId, s: StoryState, kind: MomentKind, isSwitch: boolean): Badge | undefined {
  const L = LABELS;
  if (s.alarm.has(d)) return { text: L.connectionLost, tone: "bad" };
  if ((s.restoredAgo[d] ?? Infinity) < 4) return { text: L.connectionBack, tone: "ok" };
  if (d === "cloud" && s.linkDown) return { text: L.offline, tone: "bad" };
  if (d === "cloud" && s.smsAgo !== undefined && s.smsAgo < 5) return { text: L.smsSent, tone: "info" };
  if (d === "phone") return s.smsAgo !== undefined ? { text: L.smsReceived, tone: "bad" } : undefined;
  // the gateway searches the field; the on-site server runs the chains and keeps the farm going offline; the modem is the internet
  if (d === "gateway" && s.searchingAgo !== undefined) return { text: L.searching, tone: "info" };
  if (d === "server") {
    if (s.sync === "syncing") return { text: L.cloudRecovering, tone: "info" };
    if (s.sync === "synced" && (s.syncedAgo ?? 0) < 6) return { text: L.synced, tone: "ok" };
    if (s.runAgo?.at === "server" && s.runAgo.ago < 5) return { text: kind === "automate" ? L.runsOffline : L.chainRun, tone: "info" };
    if (s.linkDown) return { text: L.onSite, tone: "info" };
  }
  if (d === "modem" && s.linkDown) return { text: L.offline, tone: "bad" };
  const pct = s.pct[d];
  if (pct !== undefined) return { text: local(`${Math.round(pct)} %`), tone: pct > 0 ? "ok" : "idle" };
  const timer = s.timer[d];
  if (timer) return { text: L.offIn.replace("{time}", mmss(timer)), tone: "pending" };
  if (s.on[d]) return { text: L.on, tone: "ok" };
  const reg = s.registeredAgo[d];
  if (reg !== undefined && reg < 6) return { text: L.registered, tone: "ok" };
  if (kind === "add" && s.foundAgo[d] !== undefined) return { text: L.found, tone: "info" };
  if (isSwitch) return { text: L.off, tone: "idle" };
  return undefined;
}
