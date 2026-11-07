import { fanWallSlots, house, spanX } from "../greenhouse/layout";

// Each greenhouse's exhaust fans, one Relay Controller each, numbered west to east along the fan wall
// (01–46). A fan's stage is the platform's grouping (Fans.tsx `fanGroup`: its compartment, and its
// place in the span); the stage ids (ghA.fan1–6) the recordings switch are those fans' relays together.
// Pure, so the story's topology can read it without building the scene.

export type FanRelay = { n: number; x: number; comp: 0 | 1; stage: number };

let cache: FanRelay[] | null = null;
export function fanRelays(): FanRelay[] {
  if (cache) return cache;
  const { fans } = fanWallSlots();
  return (cache = [...fans]
    .sort((a, b) => a - b)
    .map((x, i) => {
      const s = Math.floor((x - house.x0) / house.span);
      const k = Math.floor(((x - spanX(s)) / house.span) * 3);
      const comp = (s < 8 ? 0 : 1) as 0 | 1;
      return { n: i + 1, x, comp, stage: comp * 3 + k };
    }));
}

/** A fan's relay id in a greenhouse zone (ghA, ghB): ghA.f07. */
export const fanId = (zone: string, n: number) => `${zone}.f${String(n).padStart(2, "0")}`;

/** The station a compartment's devices hang off: the west one is the zone's first. */
export const ghStation = (zone: string, comp: 0 | 1) => (comp ? `${zone}.station2` : `${zone}.station`);
/** A compartment's own id suffix: "" west, "2" east. */
export const ghSuffix = (comp: 0 | 1) => (comp ? "2" : "");

/** The stage ids the platform switches (ghA.fan1–6), each the relays of its fans. */
export function fanGroups(zone: string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const f of fanRelays()) (out[`${zone}.fan${f.stage + 1}`] ??= []).push(fanId(zone, f.n));
  return out;
}

/** Every device of a greenhouse zone and the one it reports to (fans, the compartments' modules, hubs and probes). */
export function ghParents(zone: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fanRelays()) out[fanId(zone, f.n)] = ghStation(zone, f.comp);
  for (const comp of [0, 1] as const) {
    const st = ghStation(zone, comp), n = ghSuffix(comp);
    out[st] = "gateway";
    for (const m of ["pad", "vents", "screen", "haf"]) out[`${zone}.${m}${n}`] = st;
    // each probe on its own Sensor Hub, each hub on the station's bus
    for (const p of ["climate", "light", "co2"]) {
      out[`${zone}.${p}Hub${n}`] = st;
      out[`${zone}.${p}${n}`] = `${zone}.${p}Hub${n}`;
    }
  }
  return out;
}
