import * as THREE from "three";
import { fieldB, inRect, pivot, pivotRadius, towerRadii } from "./layout";

// How the center pivot moves: round and round its field, at pivot.revSeconds a turn, much faster
// than a real one so that you can watch it work. The end tower sets the pace; the inner tower lags
// it by a slight bow that comes and goes, as a real line ripples on its alignment switches. All of
// it is worked out from the time alone, so any moment can be looked up.

/** At farm time 0 the arm points west. */
const THETA0 = Math.PI;
const OMEGA = (Math.PI * 2) / pivot.revSeconds;

export type PivotState = { theta: number[]; dist: number[] };

/** The pivot at farm time t. */
export function pivotAt(time: number): PivotState {
  const t = Math.max(0, time), a = THETA0 + OMEGA * t, n = towerRadii.length - 1;
  return {
    theta: towerRadii.map((r, i) => a - (i === n ? 0 : (0.22 + 0.12 * Math.sin(t * 0.9 + i * 2)) / r)),
    dist: towerRadii.map((r) => r * OMEGA * t),
  };
}

let held = 0, lastT = NaN;
/**
 * The pivot's own clock: farm time less the time it has stood still. It stands still only while the
 * tour's platform story holds it off, before its recording switches it on; everywhere else it is
 * farm time itself. (A jump of the farm clock isn't counted as standing time.)
 */
export function pivotClock(farmT: number, running: boolean) {
  const d = farmT - lastT;
  if (!running && d > 0 && d < 0.5) held += d;
  lastT = farmT;
  return farmT - held;
}

/** Whether the end gun is throwing: only in the corners of the square round the pivot, where the field reaches beyond the end of the arm. */
export function gunOn(theta: number) {
  const r = pivotRadius + pivot.gunReach * 0.7, half = (fieldB.z1 - fieldB.z0) / 2 - 4;
  return inRect(pivot.x + Math.cos(theta) * r, pivot.z + Math.sin(theta) * r, { x0: pivot.x - half, z0: pivot.z - half, x1: pivot.x + half, z1: pivot.z + half });
}

/** Shared by reference with the maize canopy: (arm angle, end gun on). */
export const pivotUniform = { value: new THREE.Vector2(THETA0, 0) };
