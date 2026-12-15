import { Crop } from "./Crop";
import { Field } from "./Field";
import { Office } from "./Office";

export function Showcase() {
  return <group name="farm-instruments"><Office/><Crop/><Field/></group>;
}
