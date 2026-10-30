import type { CombineState } from "./route";

/** What the farm's machines are doing this frame, worked out once and read by everything that draws them. */
export const farm: { combine: CombineState | null } = { combine: null };
