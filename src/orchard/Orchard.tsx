import { useEffect } from "react";
import { refreshShadows } from "../perf";
import { Rows } from "./Rows";

// The apple orchard zone: one part per system, each its own file.

/** Dev only: leave parts out by name for A/B timing, e.g. `?orchoff=rows` or `?orchoff=all`. */
const OFF = new Set(import.meta.env.DEV ? (new URLSearchParams(location.search).get("orchoff")?.split(",") ?? []) : []);

export function Orchard() {
  useEffect(() => refreshShadows(), []);
  if (OFF.has("all")) return null;
  const systems: [string, React.ReactNode][] = [["rows", <Rows />]];
  return <group name="orchard">{systems.map(([k, el]) => !OFF.has(k) && <group key={k}>{el}</group>)}</group>;
}
