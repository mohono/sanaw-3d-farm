import { Mast } from "./Mast";
import { Network } from "./Network";

// The smart layer: what makes the estate a connected one, added on top of the four zones. One part
// per system, each its own file.

/** Dev only: leave parts out by name for A/B counts, e.g. `?smartoff=mast` or `?smartoff=all`. */
const OFF = new Set(import.meta.env.DEV ? (new URLSearchParams(location.search).get("smartoff")?.split(",") ?? []) : []);
const on = (name: string) => !OFF.has("all") && !OFF.has(name);

export function Smart() {
  return (
    <group name="smart">
      {on("mast") && <Mast />}
      {on("network") && <Network />}
    </group>
  );
}
