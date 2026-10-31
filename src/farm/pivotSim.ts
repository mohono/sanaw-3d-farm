import * as THREE from "three";
import { fieldB, inRect, pivot, towerRadii } from "./layout";

// How the center pivot moves. Only the end tower is set to a speed, by the percent timer: its
// motor runs for 55% of every minute. Each inner tower has an alignment switch that starts its
// motor when the tower outside it has got far enough ahead, and stops it once it has caught up,
// so the line advances in small ripples from the end inwards, never as one rigid bar. All motors
// drive at the same ground speed. Worked out in quarter-second steps from a checkpoint kept
// every minute of farm time, so any moment can be looked up.

/** Tower ground speed while its motor runs, m/s (about 2.4 m/min). */
const V = 0.04;
const PERIOD = 60, DUTY = 0.55;
/** Inner tower alignment: start when the next tower leads by this much (m), stop when back within this. */
const START = 0.12, STOP = 0.02;
const DT = 0.25;
/** At farm time 0 the arm points west, toward the farm road. */
const THETA0 = Math.PI;

export type PivotState = { theta: number[]; on: boolean[]; dist: number[] };

const fresh = (): PivotState => ({ theta: towerRadii.map(() => THETA0), on: towerRadii.map(() => false), dist: towerRadii.map(() => 0) });
const copy = (s: PivotState): PivotState => ({ theta: [...s.theta], on: [...s.on], dist: [...s.dist] });

function step(s: PivotState, t: number) {
  const n = towerRadii.length - 1;
  s.on[n] = ((t % PERIOD) + PERIOD) % PERIOD < PERIOD * DUTY;
  for (let i = n; i >= 0; i--) {
    if (i < n) {
      const lead = (s.theta[i + 1] - s.theta[i]) * towerRadii[i];
      if (s.on[i] && lead < STOP) s.on[i] = false;
      else if (!s.on[i] && lead > START) s.on[i] = true;
    }
    if (s.on[i]) {
      s.theta[i] += (V / towerRadii[i]) * DT;
      s.dist[i] += V * DT;
    }
  }
}

const checkpoints: PivotState[] = [fresh()];

/** The pivot at farm time t. */
export function pivotAt(time: number): PivotState {
  const t = Math.max(0, time);
  const k = Math.floor(t / PERIOD);
  while (checkpoints.length <= k) {
    const s = copy(checkpoints[checkpoints.length - 1]);
    const t0 = (checkpoints.length - 1) * PERIOD;
    for (let x = t0; x < t0 + PERIOD - 1e-9; x += DT) step(s, x);
    checkpoints.push(s);
  }
  const s = copy(checkpoints[k]);
  for (let x = k * PERIOD; x < t - 1e-9; x += DT) step(s, x);
  return s;
}

/** Whether the end gun is throwing: only where the field reaches beyond the end of the arm (the corners). */
export function gunOn(theta: number) {
  const r = 172;
  return inRect(pivot.x + Math.cos(theta) * r, pivot.z + Math.sin(theta) * r, { x0: fieldB.x0 + 4, z0: fieldB.z0 + 4, x1: fieldB.x1 - 4, z1: fieldB.z1 - 4 });
}

/** Shared by reference with the maize canopy: (arm angle, end gun on). */
export const pivotUniform = { value: new THREE.Vector2(THETA0, 0) };
