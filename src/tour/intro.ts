// Camera travel is part of each scene. Shared office shots also reuse the same
// illustrated asset when WebGL is unavailable.
export const introScenes = [
  { start: 0, travel: 5, seconds: 9, view: "sensor", asset: 0 },
  { start: 9, travel: 3, seconds: 5, view: "cabinet", asset: 1 },
  { start: 14, travel: 1, seconds: 5, view: "boards", asset: 2 },
  { start: 19, travel: 4, seconds: 7, view: "ethernet", asset: 4 },
  { start: 26, travel: 1.5, seconds: 6, view: "dashboard", asset: 5, recording: "monitor" },
  { start: 32, travel: 0, seconds: 5, view: "sensor", asset: 8 },
  { start: 37, travel: 3, seconds: 7, view: "boards", asset: 9 },
  { start: 44, travel: 3.5, seconds: 6, view: "ethernet", asset: 4 },
  { start: 50, travel: 1.5, seconds: 5, view: "dashboard", asset: 10, recording: "flow" },
  { start: 55, travel: 3, seconds: 10, view: "network", asset: 3 },
  { start: 65, travel: 0, seconds: 7, view: "stream", asset: 4 },
  { start: 72, travel: 0, seconds: 9, view: "fan", asset: 6 },
  { start: 81, travel: 0, seconds: 9, view: "fan", asset: 7 },
] as const;
export const source = "ghA.climate",
  flowSource = "water.flow",
  target = "ghA.fan3";
export const threshold = 28;
export const sample = { temperature: 28.5, humidity: 59, stamp: "10:24:00" };
const previous = { temperature: 27.9, humidity: 60, stamp: "10:23:00" };
const later = { temperature: 26.5, humidity: 59, stamp: "10:26:00" };
export const flowSample = { rate: 2.7, stamp: "10:24:30" };

// Arrival and departure for the same seven devices in both examples.
// The position of the gold packet, board indicator and dashboard all follow
// this clock, including after a direct jump or replay.
export const hops = ["sensor", "endDevice", "accessPoint", "hat", "fog", "cloud", "dashboard"] as const;
type Route = Record<(typeof hops)[number], [number, number]>;
const climate: Route = {
  sensor: [6, 7.5],
  endDevice: [12, 15.4],
  accessPoint: [17.4, 19],
  hat: [23, 23.6],
  fog: [25, 26],
  cloud: [27.8, 28.3],
  dashboard: [29.4, 32],
};
const water: Route = {
  sensor: [33.5, 35],
  endDevice: [40, 40.9],
  accessPoint: [42.6, 44],
  hat: [47.5, 48],
  fog: [49.3, 50],
  cloud: [51.5, 51.9],
  dashboard: [53, 55],
};
export function introAt(time: number) {
  const view = (introScenes.findLast((s) => time >= s.start) ?? introScenes[0]).view;
  const flow = time >= 32 && time < 55;
  const network = view === "network" || view === "stream";
  const channel = flow ? flowSource : source;
  const route = flow ? water : climate;
  const hop = hops.reduce((at, key) => (time >= route[key][0] ? key : at), hops[0]);
  const index = hops.indexOf(hop);
  const next = hops[index + 1];
  const departure = route[hop][1];
  const transit = next ? Math.max(0, (time - departure) / (route[next][0] - departure)) : 0;
  const measured = time >= route.sensor[0],
    fog = time >= route.fog[0],
    delivered = hop === "dashboard";
  const reading = time >= 81 ? later : sample;
  const dashboard = time >= climate.dashboard[0] ? reading : previous;
  const value = flow ? flowSample.rate + " m³/h" : reading.temperature + " °C · " + reading.humidity + " %";
  const stamp = flow ? flowSample.stamp : reading.stamp;
  const screen = flow
    ? delivered
      ? "flow-received"
      : "flow-prior"
    : time >= climate.dashboard[0]
      ? "monitor-received"
      : "monitor-prior";
  const triggered = time >= climate.fog[0] && reading.temperature > threshold;
  // A cooler sample does not cancel the latched relay command.
  const started = sample.temperature > threshold && time >= 75;
  const on = started && time < 86;
  const confirmedOn = started && time >= 77 && time < 88;
  const manual = time >= 81;
  const command = manual ? 84 : 73;
  const phase =
    time < command ? "ready" : time < command + 2 ? "sending" : time < command + 4 ? "applied" : "confirmed";
  const progress = (time - command) / 2;
  const cursor = Math.min(1, Math.max(0, (time - 81.6) / 1.9));
  // Integrate a two-second spin-up and three-second coast-down. Seeking
  // directly to the operator scene must start with the fan already running.
  const up = Math.min(2, Math.max(0, time - 75));
  const steady = Math.min(9, Math.max(0, time - 77));
  const down = Math.min(3, Math.max(0, time - 86));
  const speed = started ? up / 2 - down / 3 : 0;
  const fullSpeedSeconds = started ? (up * up) / 4 + steady + down - (down * down) / 6 : 0;
  return {
    time,
    view,
    flow,
    network,
    channel,
    value,
    stamp,
    screen,
    networkTime: Math.max(0, time - 58),
    hop,
    index,
    transit,
    measured,
    fog,
    delivered,
    reading,
    dashboard,
    triggered,
    on,
    confirmedOn,
    manual,
    phase,
    progress,
    cursor,
    speed,
    fullSpeedSeconds,
  };
}
export type IntroFrame = ReturnType<typeof introAt>;
