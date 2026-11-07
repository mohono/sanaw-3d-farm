import { LABELS, stateAt, type Cue, type DeviceId, type StoryState } from "./cues";
import { formatField, numbersIn, STRUCTURES } from "./structures";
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

/** A device's packet at video time `at` of a moment: what its cue carries, the rest as the device works it out. */
export function rowOf(m: Moment, id: DeviceId, at: number, given?: number[]) {
  const d = STORY_DEVICES[id];
  return d?.row ? d.row(at * 3.7 + 11, stateAt(m.rec.cues, at), id, given) : undefined;
}

/** What a chip shows of a packet: its first field (the first two for the air), and how many more ride with it. */
export function chipOf(id: DeviceId, row: number[] | undefined) {
  const st = STORY_DEVICES[id]?.structure, S = st !== undefined ? STRUCTURES[st] : undefined;
  if (!S || !row) return undefined;
  // the field that says what it does: the air's two, a relay's or a drive's output, a contact's first input; else the first
  const at = st === 96 ? [0, 1] : st !== undefined && [88, 89, 90, 91].includes(st) ? [6] : st === 87 && id.includes("door") ? [4] : [0];
  const shown = at.map((i) => formatField(S.fields[i], row[i]));
  const rest = S.fields.length - at.length;
  return rest > 0 ? `${shown.join(" · ")} · +${local(String(rest))}` : shown.join(" · ");
}

/** The labels for a moment's packets, worked out once. */
export function labelsFor(m: Moment): Labels {
  const hit = cache.get(m.id);
  if (hit) return hit;
  const cues = m.rec.cues;
  const rows = cues.map((c) => (c.name === "data" ? rowOf(m, c.from, c.t, c.v ? numbersIn(c.v) : undefined) : undefined));
  const data = cues.map((c, i) => (c.name !== "data" ? undefined : chipOf(c.from, rows[i]) ?? (c.v ? local(c.v) : say("reading"))));
  const cmd = cues.map((c, i) => (c.name === "cmd" ? asked(cues, i) : undefined));
  const l: Labels = {
    data: (i) => data[i],
    row: (i) => rows[i],
    cmd: (i) => cmd[i],
    answer: (i) => (cmd[i] ? `✓ ${cmd[i]}` : undefined),
    alarm: `⚠ ${LABELS.connectionLost}`,
    sms: LABELS.smsSent,
  };
  cache.set(m.id, l);
  return l;
}

/** A device's packet when no data cue carries one: the one its last health check took (relays and drives: as they are now). */
const held = new Map<string, number[] | undefined>();
export function heldRow(m: Moment, id: DeviceId, at: number) {
  const key = `${m.id}|${id}|${at.toFixed(1)}`;
  if (!held.has(key)) {
    if (held.size > 600) held.clear();
    held.set(key, rowOf(m, id, at));
  }
  return held.get(key);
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
  const wired = n && n > 1 && id !== "gateway" ? say("devices", n) : "";
  const checked = hc !== undefined ? say("checked", Math.max(1, Math.floor(hc))) : "";
  return [wired, checked].filter(Boolean).join(" · ");
}
