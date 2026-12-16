import {demonstration} from "../story/now";
import { farmClock } from "../kit/clock";
import { OPENING_T } from "./logistics";

// The free farm clock continues underneath a guided feeding cycle.
export function pondTime() {
  const { event, state } = demonstration;
  if (event?.target === "pond.feed") {
    return state?.on["pond.feed"] ? 12 + state.since["pond.feed"] : 8;
  }
  return farmClock.t - OPENING_T + 10;
}
