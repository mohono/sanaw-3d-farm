import { Lands } from "./Lands";
import { Tags } from "./Tags";
import { Tree } from "./Tree";
import { useStoryClock } from "./now";
import { Wires } from "./Wires";

/** The platform story's layer on the farm during the tour: its clock, the device tags, and the network's lines and packets. */
export function Story() {
  useStoryClock();
  return (
    <>
      <Tags />
      <Tree />
      <Wires />
      <Lands />
    </>
  );
}
