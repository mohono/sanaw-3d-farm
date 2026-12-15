import { MathUtils } from "three";
import { reservoir } from "./layout";

// Illustrative readings for the virtual farm. All activity follows the same repeatable
// clock, including the first feeding pass when the guided camera reaches the dock.
export const pondLevel = 100 * (reservoir.water - reservoir.floor) / (reservoir.crest - reservoir.floor);

export const pondCycle = 48;
export const pondPhase = (t: number) => MathUtils.euclideanModulo(t, pondCycle);

export function pondAt(t: number) {
  const phase = pondPhase(t);
  const gather = MathUtils.smoothstep(phase, 11, 17) * (1 - MathUtils.smoothstep(phase, 23, 36));
  const resting = phase >= 34 && phase < 40;
  return {
    feeding: phase >= 12 && phase < 22, gather,
    inlet: phase < 28, resting,
    // Fourth motor rests for six seconds per cycle. Its rotor holds position when stopped.
    runTime: t - 6 * Math.floor(t / pondCycle) - MathUtils.clamp(phase - 34, 0, 6),
    oxygen: 7.1 + 0.26 * Math.sin(t * 0.17) - 0.15 * gather,
    temperature: 23.6 + 0.36 * Math.sin(t * 0.06),
    ph: 7.43 + 0.06 * Math.cos(t * 0.11),
    level: pondLevel + 0.08 * Math.sin((phase - 12) * Math.PI / 24),
  };
}
