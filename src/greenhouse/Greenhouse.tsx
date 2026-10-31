import { Structure } from "./Structure";

// The greenhouse zone: one part per system, each its own file.

/** Dev only: leave parts out by name for A/B timing, e.g. `?ghoff=structure`. */
const OFF = new Set(import.meta.env.DEV ? (new URLSearchParams(location.search).get("ghoff")?.split(",") ?? []) : []);

export function Greenhouse() {
  const parts: [string, React.ReactNode][] = [["structure", <Structure />]];
  return (
    <group name="greenhouse">
      {parts.map(([k, el]) => !OFF.has(k) && <group key={k}>{el}</group>)}
    </group>
  );
}
