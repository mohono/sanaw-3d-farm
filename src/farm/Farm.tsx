import { Combine } from "./Combine";
import { CutEdge } from "./CutEdge";
import { Maize } from "./Maize";
import { WheatCanopy } from "./WheatCanopy";

/** The industrial arable farm east of the greenhouse: Field A's wheat harvest and Field B's pivot maize. */
export function Farm() {
  return (
    <group>
      <WheatCanopy />
      <CutEdge />
      <Maize />
      <Combine />
    </group>
  );
}
