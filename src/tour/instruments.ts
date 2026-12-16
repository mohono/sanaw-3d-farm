import { MathUtils } from "three";
import { pondAt } from "../farm/pondSim";

type Title = [string, string];
type Rows = (seconds: number, input?: number) => string[];
function meter(title: Title, rows: string[] | Rows) {
  return { title, read: typeof rows === "function" ? rows : () => rows };
}

export const heating = (t: number) => t % 8 < 4;
export const angle = (t: number) => (Math.PI / 4) * Math.sin(t * 1.23);
const cycle = (v: number) => v - Math.floor(v);
const ramp = (v: number) => MathUtils.smoothstep(v, 0, 1);
export const milking = (t: number) => ramp((cycle(t / 8) - 0.115) * 6) * ramp((0.904 - cycle(t / 8)) * 6);
export const speedLabel = (v: number) => (v * 3.6).toFixed(1) + " km/h";
export const fishLengthCm = (size: number) => Math.round(size * 77);
export const plotYield = [22, 16, 20, 24];
export const plotIndex = [0.72, 0.39, 0.61, 0.77];

export const instruments = {
  pond: meter(["کیفیت آب", "Pond probes"], (t) => {
    const s = pondAt(t);
    return [s.oxygen.toFixed(2) + " mg/L", s.temperature.toFixed(1) + " °C", s.ph.toFixed(2), s.level.toFixed(1) + "%"];
  }),
  inlet: meter(["تجهیزات استخر", "Pond equipment"], (t) => {
    const s = pondAt(t);
    return [s.resting ? "3 / 4" : "4 / 4", s.feeding ? "FEED" : "IDLE", s.inlet ? "OPEN" : "CLOSED"];
  }),
} as const;
