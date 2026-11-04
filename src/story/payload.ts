import { LABELS, stateAt, type Cue, type DeviceId, type StoryState } from "./cues";
import { STORY_DEVICES } from "./devices";
import { local, t } from "./lang";
import type { Moment } from "./moments";
import { PARENT } from "./network";
import type { Labels, Ledger } from "./traffic";

// What the packets carry and what the tags say about them: the reading a data cue lands (the value the
// recording gives it, else the probe's own reading taken at that cue, so it holds until the next one),
// the state a command asks for, and a line of metadata under each tag: when its reading left and landed,
// where its command is, when it last checked in. Everything changes only as a packet comes or goes.

const W = {
  sending: { en: "↑ sending to SANAW Cloud", fa: "↑ در حال ارسال به ابر ساناو" },
  landed: { en: "✓ on the dashboard", fa: "✓ روی داشبورد" },
  updated: { en: "updated {n} s ago", fa: "به‌روزرسانی {n} ثانیه پیش" },
  command: { en: "↓ command: {s}", fa: "↓ فرمان: {s}" },
  confirming: { en: "↑ confirming…", fa: "↑ در حال تأیید…" },
  confirmed: { en: "✓ confirmed by the device", fa: "✓ تأیید دستگاه" },
  checked: { en: "checked {n} s ago", fa: "بررسی سلامت {n} ثانیه پیش" },
  devices: { en: "{n} devices wired", fa: "{n} دستگاه متصل" },
  reading: { en: "reading", fa: "خوانش" },
  silent: { en: "◌ no answer to its health checks", fa: "◌ بدون پاسخ به بررسی سلامت" },
};
const say = (k: keyof typeof W, n?: number | string) => local(t(W[k]).replace("{n}", String(n ?? "")).replace("{s}", String(n ?? "")));

/** The state the next state cue gives the device a command was sent to. */
function asked(cues: Cue[], i: number) {
  const c = cues[i] as Extract<Cue, { name: "cmd" }>;
  const next = cues.slice(i + 1).find((n) => n.name === "state" && n.device === c.to) as Extract<Cue, { name: "state" }> | undefined;
  if (!next) return undefined;
  return next.on === undefined ? (next.registered ? LABELS.registered : undefined) : next.on ? LABELS.on : LABELS.off;
}

const cache = new Map<string, Labels>();

/** The labels for a moment's packets, worked out once. */
export function labelsFor(m: Moment): Labels {
  const hit = cache.get(m.id);
  if (hit) return hit;
  const cues = m.rec.cues;
  const data = cues.map((c) => {
    if (c.name !== "data") return undefined;
    if (c.v) return local(c.v);
    const r = STORY_DEVICES[c.from]?.reading;
    return r ? local(r(c.t * 3.7 + 11, stateAt(cues, c.t))) : say("reading");
  });
  const cmd = cues.map((c, i) => (c.name === "cmd" ? asked(cues, i) : undefined));
  const l: Labels = {
    data: (i) => data[i],
    cmd: (i) => cmd[i],
    answer: (i) => (cmd[i] ? `✓ ${cmd[i]}` : undefined),
    alarm: `⚠ ${LABELS.connectionLost}`,
    sms: LABELS.smsSent,
  };
  cache.set(m.id, l);
  return l;
}

/** A device's reading at video time t when no data cue carries one: its own, taken at its last health check (else at the start). */
const held = new Map<string, string>();
export function heldReading(m: Moment, id: DeviceId, at: number) {
  const key = `${m.id}|${id}|${at.toFixed(1)}`;
  let v = held.get(key);
  if (v === undefined) {
    const r = STORY_DEVICES[id]?.reading;
    v = r ? local(r(at * 3.7 + 11, stateAt(m.rec.cues, at))) : "";
    if (held.size > 400) held.clear();
    held.set(key, v);
  }
  return v;
}

const children = new Map<DeviceId, number>();
for (const parent of Object.values(PARENT)) children.set(parent, (children.get(parent) ?? 0) + 1);

/** The line of metadata under a device's tag. */
export function metaFor(id: DeviceId, L: Ledger | null, s?: StoryState | null): string {
  if (!L || id === "cloud" || id === "phone") return "";
  if (s?.alarm.has(id)) return say("silent");
  const cmd = L.cmd.get(id);
  if (cmd) {
    if (cmd.phase === "down") return say("command", cmd.label ?? "");
    if (cmd.phase === "up") return say("confirming");
    if ((cmd.doneAgo ?? 0) < 4) return say("confirmed");
  }
  const read = L.read.get(id);
  if (read) {
    if (read.landedAgo === undefined) return say("sending");
    if (read.landedAgo < 2.5) return say("landed");
    return say("updated", Math.floor(read.landedAgo));
  }
  const hc = L.health.get(id);
  const n = children.get(id);
  const wired = n && id !== "gateway" ? say("devices", n) : "";
  const checked = hc !== undefined ? say("checked", Math.max(1, Math.floor(hc))) : "";
  return [wired, checked].filter(Boolean).join(" · ");
}
