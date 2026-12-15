import { farmClock } from "../kit/clock";
import { OPENING_T } from "./logistics";

let offset = 0;
export const pondTime = () => farmClock.t - OPENING_T + 10 + offset;

// Cue the pond alone during the approach, so a short visit catches a feeding pass.
export function cueFeeder() {
  offset += 10 - pondTime();
}
