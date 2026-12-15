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

/** A compartment's roof-and-climate station: its vents', screen's and fans' drives and its probes' hubs. */
export const ghRoof = (zone: string, comp: 0 | 1) => (comp ? `${zone}.roof2` : `${zone}.roof`);

/** The probes of a production compartment, each on its own Sensor Hub on the roof-and-climate station. */
export const GH_PROBES = ["climate", "climateMid", "climatePad", "climateTop", "light", "co2"] as const;

/**
 * Every device of a production greenhouse (Greenhouse A) and the one it reports to: per compartment the
 * fan-wall station (fans, pad pump; the doors' contacts in the west) and the roof-and-climate station
 * (vent sections, screen, circulation fans, fog, the probes' hubs); the boiler station; the yard's mast.
 */
export function ghParents(zone: string, nursery = false): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fanRelays()) out[fanId(zone, f.n)] = ghStation(zone, f.comp);
  for (const comp of [0, 1] as const) {
    const st = ghStation(zone, comp), roof = ghRoof(zone, comp), n = ghSuffix(comp);
    out[st] = "gateway";
    out[roof] = "gateway";
    out[`${zone}.pad${n}`] = st;
    if (!comp) out[`${zone}.doors`] = st;
    for (const m of nursery ? ["vents", "ventsb", "curtain", "haf", "mist", "benchHeat"] : ["vents", "ventsb", "screen", "haf", "fog"]) out[`${zone}.${m}${n}`] = roof;
    const probes = nursery ? ["climate", "climateMid", "climatePad", "light", "soil"] : [...GH_PROBES, ...(comp ? ["soil"] : [])];
    for (const p of probes) {
      out[`${zone}.${p}Hub${n}`] = roof;
      out[`${zone}.${p}${n}`] = `${zone}.${p}Hub${n}`;
    }
  }
  out[`${zone}.boiler`] = "gateway";
  for (const m of ["burner", "heat", "heat2", "co2v", "co2v2"]) out[`${zone}.${m}`] = `${zone}.boiler`;
  // the fertigation room and the water
  out[`${zone}.fert`] = "gateway";
  for (const m of ["irrPump", "irrPump2", "dosing", "fogPump", ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `zone${i}`)]) out[`${zone}.${m}`] = `${zone}.fert`;
  if (!nursery) out[`${zone}.wellPump`] = `${zone}.fert`;
  const fertProbes = ["feedFlow", "filterDp", "stockA", "stockB"];
  if (!nursery) fertProbes.push("rawTank", "treatedTank", "wellFlow");
  for (const p of fertProbes) {
    out[`${zone}.${p}Hub`] = `${zone}.fert`;
    out[`${zone}.${p}`] = `${zone}.${p}Hub`;
  }
  if (!nursery)
    for (const p of ["outClimate", "outLight"]) {
      out[`${zone}.${p}Hub`] = ghStation(zone, 1);
      out[`${zone}.${p}`] = `${zone}.${p}Hub`;
    }
  return out;
}
