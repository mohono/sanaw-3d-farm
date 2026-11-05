import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { deviceKinds } from "../smart/Network";
import type { Thing } from "../smart/devices";
import { momentSpans } from "../tour/chapters";
import { tour } from "../tour/state";
import type { DeviceId } from "./cues";
import { STORY_DEVICES } from "./devices";
import { local, RTL, t, type Tx } from "./lang";
import { PARENT, upPath } from "./network";
import { story } from "./now";

// The SANAW architecture of this farm, live, in the dock under the recording: SANAW Cloud, the 4G modem,
// the on-site server, the SANAW Gateway, the stations, the modules on their buses and the probes on
// their hubs, with how many of each the farm has (counted from what is built) and how each tier is
// linked to the next. At the switch-on its tiers light up as the gateway finds them; at the other
// stops it narrows to the moment's own chain, from its device up to the cloud, and each step lights
// while a packet is on it.

const W = {
  title: { en: "SANAW architecture", fa: "معماری ساناو" },
  path: { en: "Path to the cloud", fa: "مسیر تا ابر" },
  cloud: { en: "SANAW Cloud", fa: "ابر ساناو" },
  modem: { en: "4G modem", fa: "مودم 4G" },
  server: { en: "On-site server", fa: "سرور محلی" },
  gateway: { en: "SANAW Gateway", fa: "گیت‌وی ساناو" },
  stations: { en: "{n} Field Stations · {c} Cellular Station", fa: "{n} ایستگاه میدانی · {c} ایستگاه سلولی" },
  modules: { en: "Modules", fa: "ماژول‌ها" },
  probes: { en: "Probes", fa: "پروب‌ها" },
  air: { en: "wireless · 4G", fa: "بی‌سیم · 4G" },
  lan: { en: "network cable", fa: "کابل شبکه" },
  line: { en: "cable on the poles", fa: "کابل روی تیرها" },
  ground: { en: "buried cable", fa: "کابل زیرزمینی" },
  bus: { en: "wired bus", fa: "باس سیمی" },
  lead: { en: "probe cable", fa: "کابل پروب" },
} satisfies Record<string, Tx>;

const KIND: Partial<Record<Thing, Tx>> = {
  relay: { en: "Relay", fa: "رله" },
  drive: { en: "Drive", fa: "درایو" },
  solar: { en: "Solar", fa: "خورشیدی" },
  hub: { en: "Sensor Hub", fa: "هاب سنسور" },
  climate: { en: "Climate", fa: "اقلیم" },
  light: { en: "Light", fa: "نور" },
  co2: { en: "CO2", fa: "CO2" },
  flow: { en: "Flow", fa: "دبی" },
  tank: { en: "Tank level", fa: "سطح مخزن" },
  pressure: { en: "Pressure", fa: "فشار" },
  soil: { en: "Soil moisture", fa: "رطوبت خاک" },
};
const MODULES: Thing[] = ["relay", "drive", "solar", "hub"];
const PROBES: Thing[] = ["climate", "light", "co2", "flow", "tank", "pressure", "soil"];

const say = (x: Tx, n?: Record<string, number>) => {
  let s = t(x);
  for (const [k, v] of Object.entries(n ?? {})) s = s.replace(`{${k}}`, String(v));
  return local(s);
};

/** How many of each kind the farm's network has (only what is wired into it). */
function counts() {
  const c = new Map<Thing, number>();
  for (const [id, k] of deviceKinds()) if (PARENT[id]) c.set(k, (c.get(k) ?? 0) + 1);
  return c;
}

type Row = { el: HTMLElement; link?: HTMLElement };

/** Where the tree is on screen while it shows, so the device cards keep clear of it. */
export const treeBox = { rect: null as DOMRect | null };

export function Tree() {
  const ui = useMemo(() => {
    const root = document.createElement("div");
    root.className = "story-tree";
    root.dir = RTL ? "rtl" : "ltr";
    const head = document.createElement("h4");
    const full = document.createElement("ol");
    const chain = document.createElement("ol");
    chain.className = "chain";
    root.append(head, full, chain);
    return { root, head, full, chain, rows: [] as Row[], chainRows: new Map<DeviceId, Row>(), chainOf: "" as string, built: false, mode: "" };
  }, []);

  useEffect(() => () => ui.root.remove(), [ui]);

  /** The whole tree, built once from what the farm has. */
  function buildFull() {
    const c = counts();
    const n = (k: Thing) => c.get(k) ?? 0;
    const list = (kinds: Thing[]) => kinds.filter((k) => n(k)).map((k) => `${t(KIND[k]!)} ×${n(k)}`).join(" · ");
    const tiers: [string, string | undefined][] = [
      [say(W.cloud), say(W.air)],
      [say(W.modem), say(W.lan)],
      [say(W.server), say(W.lan)],
      [say(W.gateway), say(W.line)],
      [say(W.stations, { n: n("station"), c: n("cellular") }), say(W.bus)],
      [`${say(W.modules)}: ${local(list(MODULES))}`, say(W.lead)],
      [`${say(W.probes)}: ${local(list(PROBES))}`, undefined],
    ];
    // one line a tier, how it is linked to the tier below at its end
    for (const [text, link] of tiers) ui.rows.push(row(ui.full, text, undefined, link ? `↕ ${link}` : undefined, true));
    ui.built = true;
  }

  function row(list: HTMLElement, text: string, link?: string, sub?: string, inline = false): Row {
    const li = document.createElement("li");
    const b = document.createElement("span");
    b.textContent = text;
    li.append(b);
    if (sub) {
      const s = document.createElement(inline ? "em" : "small");
      s.textContent = sub;
      li.append(s);
    }
    list.append(li);
    let l: HTMLElement | undefined;
    if (link) {
      l = document.createElement("li");
      l.className = "link";
      l.textContent = link;
      list.append(l);
    }
    return { el: li, link: l };
  }

  /** A moment's chain: its first device up to the cloud, drawn top-down from the cloud. */
  function buildChain(from: DeviceId) {
    ui.chain.textContent = "";
    ui.chainRows.clear();
    const path = upPath(from).reverse();
    path.forEach((id, i) => {
      const d = STORY_DEVICES[id];
      const below = path[i + 1];
      // how this tier is linked to the one below it
      const link = !below ? undefined : say(id === "cloud" ? W.air : id === "modem" || id === "server" ? W.lan : id === "gateway" ? (below === "weather.station" ? W.ground : W.line) : PARENT[id] === "gateway" || PARENT[id] === "cloud" ? W.bus : W.lead);
      ui.chainRows.set(id, row(ui.chain, d?.name ?? id, link ? `${RTL ? "→" : "←"} ${link}` : undefined));
    });
    ui.chainOf = from;
  }

  useFrame(() => {
    // it lives in the dock, under the recording
    if (!ui.root.isConnected) document.querySelector(".story-arch-slot")?.append(ui.root);
    const m = story.open ? story.moment : null;
    const showing = !!m && tour.ready;
    ui.root.classList.toggle("on", showing);
    treeBox.rect = null;
    if (!m || !showing) return;
    const whole = m.id === "switchon" || m.id === "finale";
    // the whole tree takes the place of the moment's notes
    ui.root.closest(".story-dock")?.classList.toggle("arch-full", whole);
    const mode = whole ? "full" : "chain";
    if (mode !== ui.mode) {
      ui.mode = mode;
      ui.root.classList.toggle("whole", whole);
      ui.head.textContent = say(whole ? W.title : W.path);
    }
    if (whole) {
      if (!ui.built) buildFull();
      // at the switch-on the tiers light up as they are found: the office first, then the stations, their modules, their probes
      const s = momentSpans.find((x) => x.id === "switchon");
      const x = m.id === "switchon" && s ? tour.time - s.t0 : 99;
      const lit = [0.4, 0.9, 1.4, 1.9, 4.6, 8, 11];
      ui.rows.forEach((r, i) => {
        const on = x >= lit[i];
        r.el.classList.toggle("lit", on);
        r.link?.classList.toggle("lit", x >= (lit[i + 1] ?? 99));
      });
      return;
    }
    const from = m.tags.find((d) => STORY_DEVICES[d]?.structure !== undefined) ?? m.tags[0];
    if (from !== ui.chainOf) buildChain(from);
    for (const [id, r] of ui.chainRows) {
      r.el.classList.add("lit");
      r.el.classList.toggle("hot", story.hot.has(id));
    }
  }, -1);

  return null;
}
