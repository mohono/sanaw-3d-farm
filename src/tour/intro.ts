// Times include the approach to each subject. Evaluating a scene never needs
// the previous scene to have run (selector, direct link, replay).
export const introScenes = [
  { start: 0, travel: 6, seconds: 12 },
  { start: 12, travel: 5, seconds: 11 },
  { start: 23, travel: 3, seconds: 6 },
  { start: 29, travel: 5, seconds: 26 },
  { start: 55, travel: 5, seconds: 10 },
  { start: 65, travel: 2, seconds: 7 },
  { start: 72, travel: 0, seconds: 9 },
  { start: 81, travel: 0, seconds: 9 },
];
export const source = "ghA.climate",
  target = "ghA.fan1";
export const threshold = 28;
export const sample = { temperature: 28.3, humidity: 58, stamp: "10:24:00" };
const previous = { temperature: 26.5, humidity: 59, stamp: "10:23:00" };
const later = { ...previous, stamp: "10:26:00" };
export function introAt(time: number) {
  const measured = time >= 8,
    fog = time >= 62,
    delivered = time >= 69;
  const reading = time >= 81 ? later : sample;
  const dashboard = delivered ? reading : previous;
  const triggered = fog && reading.temperature > threshold;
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
