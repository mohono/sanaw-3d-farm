import { farmClock } from "../kit/clock";
import { TOUR } from "../tour/flag";
import { tour } from "../tour/state";
import { OPENING_T } from "./logistics";

export const touringPond = () => TOUR && tour.chapterNames[tour.chapter] === "aquaculture";
export const pondTime = () => TOUR ? tour.elapsedFrom("aquaculture") : farmClock.t - OPENING_T + 10;
