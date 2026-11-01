import * as THREE from "three";
import { Path, Schedule } from "../kit/path";
import { ploughLand, ploughStrip, ploughZ0 } from "./layout";
import { ploughReach } from "./ploughModel";
import { CYCLE, REGROW_START } from "./route";

// Last week's stubble under the plough. Two tractors work as a pair, one ahead of the other, up and
// down the land along x, each turning a strip with the leader's beside the follower's: every pass
// takes two strips, and the ploughed ground grows north from the front of the field toward the
// harvest. At each headland they lift, turn over the reversible plough in a loop turn and drop into
// the next strip, so the soil is always thrown back toward the ground already turned. Planned once
// per harvest cycle, like everything else, so any farm time can be looked up. When the last strip
// is done they stand on the west headland; as the wheat grows back this year's ploughing goes back
// to stubble with it, in the same patches, and they drive round to where they started.

/** Working, turning and running-empty speeds, m/s (about 4.5, 4.7 and 11 km/h). */
const V_WORK = 1.25, V_TURN = 1.3, V_ROAD = 3;
/** The tightest loop this tractor turns on the headland, and the straight before and after each pass. */
const R = 4.5, RUN_IN = 3, RUN_OUT = 2.5;
/** How far ahead of the follower the leader runs. */
const LEAD = 34;
const EAST = 0, WEST = Math.PI;

const { x0, x1, z1, passes, done } = ploughLand;
const LAND = x1 - x0;
/** Along a pass, how far past the land's edge the tractor's axle is when the last body leaves it. */
const END = LAND + ploughReach.last;

/** Team 0 leads (the northern strip of each pass), team 1 follows. */
const stripZ = (team: number, k: number) => z1 - (2 * k + (team === 0 ? 1 : 0) + 0.5) * ploughStrip;
const goesEast = (k: number) => (k - done) % 2 === 0;

const smooth = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

function plan(team: number) {
  const a0 = team === 0 ? LEAD : -RUN_IN;
  const start = { x: x0 + a0, z: stripZ(team, done), h: EAST };
  const path = new Path(start);
  const sched = new Schedule(0, 0);
  /** Path distance where the axle comes onto the land, for each pass from `done` on (the first is behind the start if it began inside). */
  const enter: number[] = [];
  /** Where the plough turns over: start and end of each turn. */
  const turns: [number, number][] = [];
  let vIn = 0;
  for (let k = done; k < passes; k++) {
    const east = goesEast(k), z = stripZ(team, k), last = k === passes - 1;
    enter.push(k === done ? -a0 : path.length + RUN_IN);
    const sOn = enter[enter.length - 1];
    const outAt = sOn + END + RUN_OUT;
    // on the last pass the leader runs on along the headland, so the follower has room to stop behind it
    const park = last && team === 0 ? 12 : 0;
    const dist = outAt + park - path.length;
    path.line(path.end.x + (east ? dist : -dist), z);
    sched.drive(path.length, vIn, V_WORK, last ? 0 : V_TURN);
    vIn = V_TURN;
    if (!last) {
      const s0 = path.length;
      path.to((east ? x1 + RUN_IN : x0 - RUN_IN), stripZ(team, k + 1), east ? WEST : EAST, R);
      sched.ramp(path.length, V_TURN, V_TURN);
      turns.push([s0, path.length]);
    }
  }
  // round the west headland to the start of the next cycle (the follower lets the leader by first)
  sched.waitUntil(REGROW_START + (team === 0 ? 0 : 12));
  const s0 = path.length;
  path.to(start.x - (team === 0 ? 16 : 0), start.z, EAST, R);
  if (team === 0) path.line(start.x, start.z);
  sched.drive(path.length, 0, V_ROAD, 0);
  turns.push([s0, path.length]);
  if (sched.t > CYCLE && import.meta.env.DEV) console.warn(`[farm plough] team ${team} late back by ${(sched.t - CYCLE).toFixed(1)} s`);
  return { path, sched, enter, turns, a0, finish: path.length };
}

const plans = [plan(0), plan(1)];
if (import.meta.env.DEV) console.info(`[farm plough] last strip done at t = ${Math.round(plans[1].sched.legs.find((g) => g.s1 >= plans[1].enter[plans[1].enter.length - 1] + END)!.t1)} s of ${Math.round(CYCLE)}`);

export type PloughState = {
  x: number;
  z: number;
  fx: number;
  fz: number;
  /** speed (m/s) and distance driven (for the wheels) */
  v: number;
  s: number;
  /** 0 in the ground, 1 raised for the headland */
  lift: number;
  /** how far the plough has turned over about its axis, radians */
  flip: number;
  /** the shares are in the soil and moving */
  working: boolean;
  /** passes done (of the whole land), plus how far along the current one */
  progress: number;
};

const within = (t: number) => ((t % CYCLE) + CYCLE) % CYCLE;

export function ploughAt(time: number, team: number): PloughState {
  const P = plans[team];
  const { s, v } = P.sched.at(within(time));
  const a = P.path.at(s);
  // in the ground from just onto the land until the last body leaves it (the leader drops in before the cycle turns over, in its strip)
  let down = team === 0 ? smooth((s - (P.finish - 4)) / 3) : 0;
  let progress = done;
  P.enter.forEach((on, i) => {
    down = Math.max(down, Math.min(smooth((s - on - 0.4) / 2.1), 1 - smooth((s - on - END) / 2)));
    const f = (s - on) / END;
    if (f > 0) progress = done + i + Math.min(1, f);
  });
  let flips = 0;
  for (const [s0, s1] of P.turns) flips += smooth((s - (s0 + (s1 - s0) * 0.2)) / ((s1 - s0) * 0.6));
  return { x: a.x, z: a.z, fx: a.fx, fz: a.fz, v, s, lift: 1 - down, flip: flips * Math.PI, working: down > 0.98 && v > 0.2, progress };
}

/** Shared by reference with the ground and the close-up detail: how far the leader and the follower have got. */
export const ploughUniform = { value: new THREE.Vector2(done, done) };

const f = (n: number) => n.toFixed(3);

/**
 * GLSL (after harvestGLSL, whose regrow patches it shares; declares `uniform vec2 uPlough`):
 *   ploughedAt(p)       1 where the soil at world (x, z) has been turned, else 0 (hard edged)
 *   ploughedCut(p, fw)  the same, anti-aliased over a pixel footprint fw = fwidth(p)
 * The strip's edge in the work is a slant: the first body, on the south side, is furthest ahead.
 */
export const ploughGLSL = /* glsl */ `
uniform vec2 uPlough;
const vec4 PL_R = vec4(${f(x0)}, ${f(ploughZ0)}, ${f(x1)}, ${f(z1)});
const float PL_W = ${f(ploughStrip)};
float ploughedAt(vec2 p) {
  if (p.y < PL_R.y || p.y > PL_R.w) return 0.0;
  float q = (PL_R.w - p.y) / PL_W;
  float j = floor(q);
  // each strip starts and stops where its driver dropped and lifted the plough, a little apart from the last
  if (p.x < PL_R.x + harvestHash(vec2(j * 3.7, 11.0)) * 0.9 || p.x > PL_R.z - harvestHash(vec2(j * 5.3, 29.0)) * 0.9) return 0.0;
  float k = floor(j * 0.5);
  if (k < ${f(done - 0.5)}) return 1.0;
  float pr = j - 2.0 * k < 0.5 ? uPlough.y : uPlough.x;
  float n = floor(pr + 0.0001);
  float c = 0.0;
  if (k < n - 0.5) c = 1.0;
  else if (k < n + 0.5) {
    float along = mod(k - ${f(done)}, 2.0) < 0.5 ? p.x - PL_R.x : PL_R.z - p.x;
    c = step(along, (pr - n) * ${f(END)} - mix(${f(ploughReach.first)}, ${f(ploughReach.last)}, q - j));
  }
  float patchy = mix(harvestHash(p * 0.21), harvestHash(p * 0.9 + 7.0), 0.35);
  return c * step(uHarvest.z, patchy * 0.98);
}
float ploughedCut(vec2 p, vec2 fw) {
  vec2 o = fw * 0.3;
  return 0.25 * (ploughedAt(p + vec2(-o.x, -o.y)) + ploughedAt(p + vec2(o.x, -o.y)) + ploughedAt(p + vec2(-o.x, o.y)) + ploughedAt(p + vec2(o.x, o.y)));
}
`;
