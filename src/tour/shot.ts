/** Each subject points at an actual scene location and one numbered PDF topic. */
export type Shot = {
  topic: number;
  demo?: string;
  fa: string;
  en: string;
  pose: number[];
  via?: number[][];
  minHeight?: number;
  seconds?: number;
  track?: "combine";
  overlay?: "zones" | "health" | "passes" | "route" | "herd" | "network" | "fish";
};
