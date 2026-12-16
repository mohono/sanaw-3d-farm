// The greenhouse's own climate logic: one state, read by every machine. The two compartments
// always run opposite modes, swapping every few minutes:
//   cooling – roof vents shut, pads wet, exhaust fans staged on one by one, shade screen drawn;
//   venting – fans off and shutters closed, roof vents open, circulation fans on, fog pulsing,
//             screen pulled back so the hot air can rise.
// Fans and pads with open vents would only pull air in through the roof, so a compartment never
// does both. Everything else (irrigation shifts, the well, the boiler) runs on its own clock.
// The machines read these numbers as shader uniforms, so nothing is rebuilt per frame.

import { demonstration, storyLevel, storyOn } from "../story/now";

export const PERIOD = 180;
/** Irrigation: one valve zone after another, then a rest. */
const ZONES = 8, SHIFT = 12, REST = 24;
const FAN_TOP = 19;

export const GATE = { fog0: 0, fog1: 1, haze0: 2, haze1: 3, plume: 4, co2: 5, splash: 6, pad: 7, mist0: 8, mist1: 9 } as const;

/** The clock as a shader uniform, shared by reference. */
export const ghTime = { value: 0 };

export const gh = {
  t: 0,
  /** exhaust fans: three stages in each compartment (compartment × 3 + stage) */
  fanSpeed: [0, 0, 0, 0, 0, 0],
  fanAngle: [0, 0, 0, 0, 0, 0],
  /** shutter slats' swing, radians (negative: out), per fan group */
  shutter: [0, 0, 0, 0, 0, 0],
  /** per compartment */
  padWet: [0, 0],
  vent: [0, 0],
  /** each vent section's opening, 0–1: two per compartment (its west and east four spans), each on its own drive */
  section: [0, 0, 0, 0],
  /** roof vent angle, radians, for the hinge, per section */
  ventAngle: [0, 0, 0, 0],
  /** rack travel, metres, per section */
  ventLift: [0, 0, 0, 0],
  haf: [0, 0],
  hafAngle: [0, 0],
  screen: [0, 0],
  /** 0: well motor fan, 1: pumps and mixers, 2: packing and boiler auxiliaries */
  spin: [0, 0, 0],
  /** sprite layers' strength, see GATE */
  gate: [0, 0, 0, 0, 0.55, 0.5, 1, 0, 0, 0],
  /** active irrigation zone, -1 between shifts; and the x range it waters */
  zone: -1,
  zoneRange: [0, 0],
  wellOn: true,
  dosing: false,
  /** the compartments' mode names, 0 cooling or 1 venting */
  mode: [0, 1],
  /** roller doors, 0 shut to 1 open (the crew drives these) */
  door: [0, 0],
  /** belts in the packing hall, metres travelled */
  belt: 0,
};

const approach = (v: number, target: number, step: number) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

/** Advance everything by dt seconds. */
export function stepClimate(dt: number, zoneOf: (zone: number) => [number, number]) {
  gh.t += dt;
  ghTime.value = gh.t;
  const block = Math.floor(gh.t / PERIOD);
  const tau = gh.t - block * PERIOD;
  for (let c = 0; c < 2; c++) {
    // the tour's platform story may drive the west compartment's fan stages (Greenhouse A's recording);
    // then the compartment stays in its cooling mode, as it must for its fans to run
    const story = c === 0 ? [1, 2, 3].map((k) => storyOn(`ghA.fan${k}`)) : [];
    // and the compartment's own modules, when a rule chain drives them: the roof vents' drive (a level), the pad pump, the screen's drive
    const sfx = c ? "2" : "", ventSet = storyLevel(`ghA.vents${sfx}`), ventSetB = storyLevel(`ghA.vents${sfx}b`), padSet = storyOn(`ghA.pad${sfx}`), screenSet = storyLevel(`ghA.screen${sfx}`);
    const hafSet = storyLevel(`ghA.haf${sfx}`), fogSet = storyOn(`ghA.fog${sfx}`);
    const driven = story.some((x) => x !== undefined) || ventSet !== undefined || padSet !== undefined;
    const cooling = driven ? (ventSet ?? 1) < 0.05 || !!padSet || story.some(Boolean) : (block + c) % 2 === 0;
    gh.mode[c] = cooling ? 0 : 1;
    // vents first: shut before the fans start, open only after they have stopped (a drive moves the rack at its own pace)
    const ventTo = ventSet ?? (cooling ? 0 : tau > 10 ? 0.86 + 0.14 * Math.sin(tau * 0.09) : gh.vent[c]);
    gh.vent[c] = approach(gh.vent[c], ventTo, dt * (ventSet !== undefined ? 0.12 : 0.05));
    // each section follows its own drive when a chain sets it, else the compartment's opening
    ([ventSet, ventSetB ?? ventSet] as const).forEach((set, h) => {
      const k = c * 2 + h;
      gh.section[k] = set !== undefined ? approach(gh.section[k], set, dt * 0.12) : gh.vent[c];
      gh.ventAngle[k] = gh.section[k] * 0.62;
      gh.ventLift[k] = gh.section[k] * 1.45;
    });
    const wet = padSet ?? (cooling && tau > 4);
    gh.padWet[c] = approach(gh.padWet[c], wet ? 1 : 0, dt * (wet ? 0.05 : 0.018));
    gh.haf[c] = approach(gh.haf[c], hafSet ?? (cooling ? 0.25 : 1), dt * 0.4);
    gh.hafAngle[c] = (gh.hafAngle[c] + gh.haf[c] * dt * 15) % 6283.185;
    gh.screen[c] = approach(gh.screen[c], screenSet ?? (cooling ? 0.62 : 0), dt / (screenSet !== undefined ? 20 : 45));
    for (let k = 0; k < 3; k++) {
      const g = c * 3 + k;
      const frame = demonstration.intro;
      if (g === 2 && frame) {
        gh.fanSpeed[g] = FAN_TOP * frame.speed;
        gh.fanAngle[g] = FAN_TOP * frame.fullSpeedSeconds;
        gh.shutter[g] = -1.2 * Math.min(1, 3 * frame.speed);
        continue;
      }
      const on = driven ? !!story[k] : cooling && tau > 18 + k * 10;
      gh.fanSpeed[g] = approach(gh.fanSpeed[g], on ? FAN_TOP : 0, dt * (on ? 7 : 3.5));
      gh.fanAngle[g] = (gh.fanAngle[g] + gh.fanSpeed[g] * dt) % 6283.185;
      gh.shutter[g] = approach(gh.shutter[g], gh.fanSpeed[g] > 2 ? -1.2 : 0, dt * 1.6);
    }
    const fog = fogSet ?? (!cooling && tau > 35 && (tau - 35) % 34 < 15);
    gh.gate[GATE.fog0 + c] = approach(gh.gate[GATE.fog0 + c], fog ? 1 : 0, dt * (fog ? 0.5 : 0.22));
    const running = (gh.fanSpeed[c * 3] + gh.fanSpeed[c * 3 + 1] + gh.fanSpeed[c * 3 + 2]) / (3 * FAN_TOP);
    gh.gate[GATE.haze0 + c] = running * gh.padWet[c];
    // the nursery's mist lines (Greenhouse B): pulsing through the warm evening, or as a chain switches them
    const mistSet = storyOn(`ghB.mist${sfx}`);
    const mist = mistSet ?? (tau + c * 40) % 50 < 9;
    gh.gate[GATE.mist0 + c] = approach(gh.gate[GATE.mist0 + c], mist ? 1 : 0, dt * (mist ? 0.8 : 0.3));
  }
  gh.gate[GATE.pad] = Math.max(gh.padWet[0], gh.padWet[1]);
  // the CO2 vaporiser's plume: dosing, unless a chain has shut both compartments' valves
  const co2 = [storyOn("ghA.co2v"), storyOn("ghA.co2v2")];
  const dosing = co2.every((x) => x === undefined) ? true : co2.some(Boolean);
  gh.gate[GATE.co2] = approach(gh.gate[GATE.co2], dosing ? 0.5 : 0, dt * 0.15);

  const cycle = ZONES * SHIFT + REST, at = gh.t % cycle;
  gh.zone = at < ZONES * SHIFT ? Math.floor(at / SHIFT) : -1;
  // a fertigation chain opens the zones' latching valves one at a time: the zone it has open waters
  const told = Array.from({ length: ZONES }, (_, i) => storyOn(`ghA.zone${i + 1}`));
  if (told.some((x) => x !== undefined)) gh.zone = told.findIndex(Boolean);
  gh.dosing = storyOn("ghA.dosing") ?? gh.zone >= 0;
  if (gh.zone >= 0) {
    const [a, b] = zoneOf(gh.zone);
    gh.zoneRange[0] = a;
    gh.zoneRange[1] = b;
  } else gh.zoneRange[0] = gh.zoneRange[1] = 1e6;

  gh.wellOn = storyOn("ghA.wellPump") ?? gh.t % 300 < 255;
  gh.gate[GATE.splash] = approach(gh.gate[GATE.splash], gh.wellOn ? 1 : 0, dt * 0.5);
  gh.spin[0] = (gh.spin[0] + (gh.wellOn ? 16 : 0) * dt) % 6283.185;
  gh.spin[1] = (gh.spin[1] + 14 * dt) % 6283.185;
  gh.spin[2] = (gh.spin[2] + 9 * dt) % 6283.185;
  gh.belt += dt * 0.35;
}

/** Jump the climate to a block and a time into it, with every machine already caught up. */
export function jumpClimate(block: number, tau: number, zoneOf: (zone: number) => [number, number]) {
  gh.t = block * PERIOD + tau - 150;
  for (let i = 0; i < 300; i++) stepClimate(0.5, zoneOf);
}
