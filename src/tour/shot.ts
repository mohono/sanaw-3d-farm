/** Each subject points at an actual scene location and one numbered PDF topic. */
export type Shot = {
  topic: number;
  fa: string;
  en: string;
  pose: number[];
  via?: number[][];
  /** Minimum horizontal span at the subject, in metres. */
  minWidth?: number;
  minHeight?: number;
  seconds?: number;
  /** Circuit followed inside the open cabinet. */
  cabinet?: string;
  cutaway?: boolean;
  track?: "combine";
  overlay?: "zones" | "health" | "passes" | "route" | "herd" | "network" | "fish";
};
