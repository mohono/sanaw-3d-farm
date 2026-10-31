import { Boundary } from "./Boundary";
import { HQ } from "./HQ";
import { Power } from "./Power";
import { Solar } from "./Solar";

// The estate the four zones belong to: its edge and gates, its power network, and its HQ corner.

export function Estate() {
  return (
    <group name="estate">
      <Boundary />
      <Power />
      <HQ />
      <Solar />
    </group>
  );
}
