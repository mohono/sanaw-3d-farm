import * as THREE from "three";
import { storyOn } from "../story/now";
import { farmClock } from "../kit/clock";
import { Path, Schedule } from "../kit/path";
import { alleyX, BIN, binStack, coldRoom, grading, headland, mixPad } from "./layout";
import { rng } from "../land/Wheat";

/** Stable random numbers for what's built once. */
export const wr = rng(99);

// The orchard's working day, every part of it a function of the farm clock, so any moment can be
// sought and always shows the same thing. Irrigation: four valve zones in shifts. Spraying: a narrow
// tractor with a trailed air-blast sprayer fills at the mix pad, works every second alley of the open
// block, comes back to fill, then works the alleys it skipped. Mowing: a second tractor in the
// next alleys. Harvest: a tractor and bin trailer between the Golab rows' ends and the yard, with
// the forklift swapping bins at the yard end. Summer tying: a platform creeping along an alley.

const TAU = Math.PI * 2;
const NORTH = -Math.PI / 2, SOUTH = Math.PI / 2, WEST = Math.PI, EAST = 0;

// ── shifts ──────────────────────────────────────────────────────────────────────────────────
export const SHIFT = 45, REST = 15;

/** Emitters for the puffs: sprayer, mower, filter backflush, unused. */
export const EMIT = { spray: 0, mow: 1, flush: 2 } as const;

export const orch = {
  t: 0,
  /** the zone being watered, -1 between shifts */
  zone: -1,
  /** how wet each zone's strip looks, 0–1 */
  wet: [0, 0, 0, 0],
  /** puffs: strength of each emitter */
  gate: [0, 0, 0, 0],
  /** spinning parts, radians: 0 pumps and mixers, 1 condenser fans, 2 grading rollers */
  spin: [0, 0, 0],
  pumpOn: false,
  dosing: false,
  flushing: false,
  /** cold-room door, 0 shut to 1 open */
  door: 0,
  /** metres the grading belt has run */
  belt: 0,
};

export const emitPos = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
export const emitFwd = [new THREE.Vector4(1, 0, 0, 0), new THREE.Vector4(1, 0, 0, 0), new THREE.Vector4(1, 0, 0, 0), new THREE.Vector4(1, 0, 0, 0)];

// ── routes ──────────────────────────────────────────────────────────────────────────────────
export type Track = { path: Path; sched: Schedule; T: number; passes: [number, number][] };

/** Serpentine up and down alleys `xs` of the block between z −186.5 and −111.5. Returns where each pass is along the path. */
function serpentine(p: Path, xs: number[], north: boolean, turn: number, back = -186.5, front = -111.5) {
  const passes: [number, number][] = [];
  xs.forEach((x, i) => {
    const goingN = north === (i % 2 === 0);
    const a = p.length;
    p.line(x, goingN ? back : front);
    passes.push([a, p.length]);
    const nx = xs[i + 1];
    if (nx !== undefined) p.to(nx, goingN ? back : front, goingN ? SOUTH : NORTH, turn);
  });
  return passes;
}

const PAD = { x: mixPad.x1 - 3.5, z: (mixPad.z0 + mixPad.z1) / 2 };

function sprayerTrack(): Track {
  const p = new Path({ x: PAD.x, z: PAD.z, h: EAST });
  const sched = new Schedule(0, 0);
  const passes: [number, number][] = [];
  const road = 3, work = 1.7;
  const load = (xs: number[]) => {
    sched.wait(32); // filling at the pad
    // out: off the east end of the pad, up to the lane behind the row, along it to the lot's east margin
    p.line(-120.5, PAD.z).to(-116.7, -45.4, NORTH, 3.8).line(-116.7, -50).to(-112.2, -55, EAST, 4).line(-102, -55).to(-98.7, -58.3, NORTH, 3).line(-98.7, -103).to(xs[0], -111.5, NORTH, 3);
    sched.drive(p.length, 0, road, work);
    const ps = serpentine(p, xs, true, 3.5);
    for (const [a, b] of ps) {
      sched.ramp(a, work, work);
      sched.ramp(b, work, work);
    }
    passes.push(...ps);
    // home: along the cross alley, down the margin, back through the lane to the pad
    p.to(xs[xs.length - 1] + 5, -108, EAST, 3).line(-103, -108).to(-98.7, -103, SOUTH, 3).line(-98.7, -58.3).to(-102, -55, WEST, 3).line(-126.5, -55).to(PAD.x, PAD.z, EAST, 6.8);
    sched.drive(p.length, work, road, 0);
  };
  load([-103.25, -110.25, -117.25, -124.25, -131.25, -138.25]);
  load([-106.75, -113.75, -120.75, -127.75, -134.75, -141.75]);
  sched.wait(0.01);
  return { path: p, sched, T: sched.t, passes };
}

function mowerTrack(xs: number[], back: number[], zBack: number, zFront: number): Track {
  const p = new Path({ x: xs[0], z: zFront, h: NORTH });
  const a = serpentine(p, xs, true, 3.5, zBack, zFront);
  p.to(back[0], zBack, SOUTH, 2.8);
  const b = serpentine(p, back, false, 3.5, zBack, zFront);
  p.to(xs[0], zFront, NORTH, 2.8);
  const sched = new Schedule(0, 0);
  const v = 2;
  sched.ramp(p.length, v, v);
  sched.wait(0.01);
  return { path: p, sched, T: sched.t, passes: [...a, ...b] };
}

export const sprayer = sprayerTrack();
export const mower = mowerTrack([-176.75, -169.75, -162.75, -155.75, -148.75], [-145.25, -152.25, -159.25, -166.25, -173.25], -186.5, -111.5);
/** The second mower, on the south orchard's near section, up and down the alleys east of the wide one. */
export const mowerSouth = mowerTrack([-162.75, -155.75, -148.75, -141.75, -134.75], [-131.25, -138.25, -145.25, -152.25, -159.25], 65.5, 124.5);

/** Length from tractor axle to trailer axle. */
export const TRAILER_L = { spray: 3.3, bins: 3.5 };

/** Where along `track.path` a tractor is at time t, with how far it has rolled. */
export function trackAt(tr: Track, t: number) {
  const tc = ((t % tr.T) + tr.T) % tr.T;
  const { s, v } = tr.sched.at(tc);
  return { s, v, working: tr.passes.some(([a, b]) => s > a + 1 && s < b - 1) };
}

/** The path as a loop: distance s wraps round. */
export function loopAt(p: Path, s: number) {
  const L = p.length;
  return p.at(((s % L) + L) % L);
}

// ── the harvest ─────────────────────────────────────────────────────────────────────────────
/** The harvest's oval behind the building row: east along the north lane past the rows' ends, back along the south one, the bins between them on the trailer's loader side. */
const LANE_E = headland.front + 2.9, LANE_W = -52;
/** Filling at the Golab rows' ends, where the alleys open on the lane (in the order the trailer reaches them). */
export const fieldBins = [
  { x: alleyX(-46), z: LANE_E + 3 },
  { x: alleyX(-45), z: LANE_E + 3 },
];
/** The bin trailer's two deck places, along its length from its axle. */
export const DECK_X = [-0.72, 0.72];
export const DECK_Y = 0.72;
/** The tractor's stop, on the north lane, with the trailer behind the gap between the bins and the grading line. */
const APRON = { x: -168.5, z: LANE_E };
/** Where the forklift tips (the north lip of the line's dump tank) and collects. */
const LINE_Z = grading.z0 + 7;
export const tipper = { x: grading.x1 - 1.95, z: LINE_Z - 0.85 };
export const stackPick = { x: binStack.x0 - 0.6, z: -42 };
/** A graded bin at the west end of the line, on the side toward the yard. */
export const gradedOut = { x: grading.x0 + 1.1, z: LINE_Z - 1.4 };
export const coldDoor = { x: coldRoom.x1 + 0.2, z: coldRoom.doorZ };
/** Empties for the forklift to take (it reaches in from the west side of the stacks). */

function binTrack() {
  const p = new Path({ x: APRON.x, z: APRON.z, h: EAST });
  const sAtX = (x: number) => x - APRON.x;
  // heading east: the deck's rear place reaches the first bin, the front place the second
  const L = TRAILER_L.bins;
  const stop0 = sAtX(fieldBins[0].x + L - DECK_X[0]);
  const stop1 = sAtX(fieldBins[1].x + L - DECK_X[1]);
  const U = (LANE_W - LANE_E) / 2 - 0.05; // a touch under half the lanes' spacing, so each turn is an arc and a short straight
  p.line(-146, LANE_E).to(-146, LANE_W, WEST, U).line(-178, LANE_W).to(-178, LANE_E, EAST, U).line(APRON.x, APRON.z);
  const s = new Schedule(0, 0);
  const YARD_WAIT = 98, SWAP = 13;
  const road = 2.6;
  s.wait(YARD_WAIT);
  s.drive(stop0, 0, road, 0);
  const swap0 = s.t;
  s.wait(SWAP);
  s.drive(stop1, 0, 1, 0);
  const swap1 = s.t;
  s.wait(SWAP);
  s.drive(p.length, 0, road, 0);
  const arrive = s.t;
  // a little while for the field bins to fill: the whole round is one bin's filling time
  s.wait(30);
  return { path: p, sched: s, T: s.t, swap: [swap0, swap1], SWAP, arrive, YARD_WAIT };
}

export const binRound = binTrack();

/** arm: it is being swung by the trailer's side-loader. */
export type BinDraw = { x: number; y: number; z: number; yaw: number; fill: number; arm?: boolean };

const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** The forklift's round at the yard end, relative to the start of the bin round: [time, x, z, heading, fork height, carrying]. */
type ForkKey = [number, number, number, number, number, -1 | 0 | 1];
const APRON_DECK = (i: number): [number, number] => [APRON.x - TRAILER_L.bins + DECK_X[i], APRON.z];
/** From the forklift's drive axle to the middle of what it carries. */
export const FORK_REACH = 1.15;
/** Where it waits, in the gap between the bins and the grading line. */
const IDLE: [number, number] = [-172, -46.5];
/** Each trip's keys, and which of them come just before the moments the bins change hands. */
const TRIP = 14, KEY_LIFT = 1, KEY_TIP = 6, KEY_PLACE = 12;
export const forkKeys: ForkKey[] = (() => {
  const k: ForkKey[] = [];
  const deck0 = APRON_DECK(0), deck1 = APRON_DECK(1);
  // it comes up to the deck from the south, the side the bins, the tipper and the stacks are all on
  const at = (x: number, z: number, h: number) => [x - Math.cos(h) * FORK_REACH, z - Math.sin(h) * FORK_REACH] as const;
  const [ax0, az0] = at(deck0[0], deck0[1], NORTH);
  const [ax1, az1] = at(deck1[0], deck1[1], NORTH);
  // the bin sets down just north of the dump tank, the forklift coming in from behind the row
  const [tx, tz] = at(tipper.x, tipper.z - 1.3, SOUTH);
  const [sx, sz] = at(stackPick.x, stackPick.z, EAST);
  const add = (dt: number, x: number, z: number, h: number, y: number, c: -1 | 0 | 1) => k.push([(k.length ? k[k.length - 1][0] : 0) + dt, x, z, h, y, c]);
  const tripBins = (ax: number, az: number) => {
    add(6, ax, az, NORTH, DECK_Y - 0.05, -1); // up to the deck
    add(2.5, ax, az, NORTH, DECK_Y + 0.15, 1); // lift the full bin
    add(2.5, ax, az + 2, NORTH, 0.4, 1); // reverse out
    add(3, tx + 3, tz - 4.2, WEST, 0.5, 1); // round to the tipper
    add(3, tx, tz - 4.2, SOUTH, 0.6, 1);
    add(2.5, tx, tz, SOUTH, 0.95, 1);
    add(2.5, tx, tz, SOUTH, 0.75, -1); // set down
    add(2, tx, tz - 2, SOUTH, 0.4, -1); // reverse
    add(7, sx, sz, EAST, 0.8, -1); // to the empties
    add(2.5, sx, sz, EAST, 1, 0); // take one
    add(2, sx - 2, sz, EAST, 0.5, 0); // reverse
    add(7, ax, az, NORTH, DECK_Y + 0.15, 0); // to the deck
    add(2.5, ax, az, NORTH, DECK_Y - 0.05, -1); // set down
    add(2, ax, az + 2, NORTH, 0.4, -1); // reverse
  };
  add(0, ...IDLE, NORTH, 0.3, -1);
  tripBins(ax0, az0);
  tripBins(ax1, az1);
  add(3, ...IDLE, NORTH, 0.3, -1);
  return k;
})();
export const FORK_END = forkKeys[forkKeys.length - 1][0];
/** Graded fruit from the end of the line into the cold room, once the tractor has gone. */
const [gx, gz] = [gradedOut.x - FORK_REACH, gradedOut.z];
const [dx, dz] = [coldDoor.x + FORK_REACH + 1.2, coldDoor.z];
const GAP_X = (coldRoom.x1 + grading.x0) / 2;
const COLD: [number, number, number, number, number, -1 | 2][] = [
  [0, ...IDLE, NORTH, 0.3, -1],
  [2, ...IDLE, NORTH, 0.3, -1],
  [5, -176, -50, WEST, 0.3, -1],
  [14, GAP_X, -50, WEST, 0.3, -1],
  [17, GAP_X, -46.5, SOUTH, 0.12, -1],
  [20, gx, gz, EAST, 0.12, -1],
  [22.5, gx, gz, EAST, 0.5, 2],
  [24.5, gx - 1.4, gz, EAST, 0.3, 2],
  [28, dx, dz, WEST, 0.4, 2],
  [32, coldDoor.x + FORK_REACH - 2.2, dz, WEST, 0.4, 2], // into the room
  [35, coldDoor.x + FORK_REACH - 2.2, dz, WEST, 0.2, -1],
  [38, dx, dz, WEST, 0.3, -1],
  [41, GAP_X, -46.5, NORTH, 0.3, -1],
  [44, GAP_X, -50, EAST, 0.3, -1],
  [53, -176, -50, EAST, 0.3, -1],
  [56, ...IDLE, NORTH, 0.3, -1],
];
const COLD_T = 56;

export type ForkPose = { x: number; z: number; h: number; lift: number; carry: -1 | 0 | 1 | 2; v: number };
const forkOut: ForkPose = { x: 0, z: 0, h: 0, lift: 0, carry: -1, v: 0 };

function angleLerp(a: number, b: number, k: number) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return a + d * k;
}

function follow(keys: readonly (readonly number[])[], t: number, out: ForkPose) {
  let i = 0;
  while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1];
  const k = smooth(a[0], b[0], t);
  out.x = a[1] + (b[1] - a[1]) * k;
  out.z = a[2] + (b[2] - a[2]) * k;
  out.h = angleLerp(a[3], b[3], k);
  out.lift = a[4] + (b[4] - a[4]) * k;
  out.carry = a[5] as ForkPose["carry"];
  // what the forks hold while moving is decided by the key it is heading for
  out.carry = (b[5] === a[5] ? a[5] : t > (a[0] + b[0]) / 2 ? b[5] : a[5]) as ForkPose["carry"];
  out.v = Math.hypot(b[1] - a[1], b[2] - a[2]) / Math.max(0.1, b[0] - a[0]);
}

/** Where the forklift is. The bin round starts with the trailer waiting on the apron with two full bins. */
export function forkAt(t: number) {
  const tc = ((t % binRound.T) + binRound.T) % binRound.T;
  if (tc < FORK_END) follow(forkKeys, tc, forkOut);
  else {
    // as many whole trips as fit before the tractor is back, then it waits
    const rest = tc - FORK_END, trips = Math.floor((binRound.T - FORK_END) / COLD_T);
    follow(COLD, rest < trips * COLD_T ? rest % COLD_T : 0, forkOut);
  }
  return forkOut;
}

/** Times, within the round, of when each bin leaves the deck in the yard and when its empty replaces it. */
const forkTimes = (() => {
  const on: [number, number][] = [];
  // what the forks hold changes half way through the lift and the set-down
  const mid = (i: number) => (forkKeys[i][0] + forkKeys[i + 1][0]) / 2;
  for (const i of [0, 1]) on.push([mid(KEY_LIFT + i * TRIP), mid(KEY_PLACE + i * TRIP)]);
  return on;
})();

/** Every bin that isn't parked in a stack this moment: on the deck, on the forks, at the rows' ends, at the tipper. */
export function binsAt(t: number, deck: { x: number; z: number; fx: number; fz: number }, fork: ForkPose, out: BinDraw[]) {
  out.length = 0;
  const R = binRound, tc = ((t % R.T) + R.T) % R.T;
  const deckYaw = Math.atan2(-deck.fz, deck.fx);
  for (const i of [0, 1]) {
    const ts = R.swap[i], dur = R.SWAP;
    const sp = fieldBins[i];
    const dx0 = deck.x + deck.fx * DECK_X[i], dz0 = deck.z + deck.fz * DECK_X[i];
    const arc = (k: number, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, lift: number, fill: number) => {
      const e = smooth(0, 1, k);
      out.push({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e + Math.sin(e * Math.PI) * lift, z: a.z + (b.z - a.z) * e, yaw: deckYaw, fill, arm: true });
    };
    // on the deck: full from the swap until the forklift lifts it, then gone, then empty until the next swap
    const [lifted, placed] = forkTimes[i];
    const before = tc < ts, during = tc >= ts && tc < ts + dur;
    const deckPt = { x: dx0, y: DECK_Y, z: dz0 }, spotPt = { x: sp.x, y: 0, z: sp.z };
    if (during) {
      const k = (tc - ts) / dur;
      arc(k, deckPt, spotPt, 1.5, 0); // the empty out, high
      arc(k, spotPt, deckPt, 0.35, 1); // the full one in, low
    } else if (before) {
      if (tc < lifted) out.push({ ...deckPt, yaw: deckYaw, fill: 1 });
      else if (tc >= placed) out.push({ ...deckPt, yaw: deckYaw, fill: 0 });
    } else out.push({ ...deckPt, yaw: deckYaw, fill: 1 });
    // the bin at the row's end: empty when set down, filling for the whole round, until it's taken
    if (!during) {
      const f = ((tc - (ts + dur) + R.T) % R.T) / (R.T - dur);
      out.push({ x: sp.x, y: 0, z: sp.z, yaw: 0, fill: f });
    }
    // at the tipper, emptying, once the forklift has set it down
    const down = (forkKeys[KEY_TIP + i * TRIP][0] + forkKeys[KEY_TIP + i * TRIP + 1][0]) / 2;
    if (tc >= down && tc < down + 34) out.push({ x: tipper.x, y: 0.08, z: tipper.z - 1.3, yaw: 0, fill: 1 - (tc - down) / 34 });
  }
  // on the forks
  if (fork.carry >= 0) {
    const reach = FORK_REACH;
    out.push({ x: fork.x + Math.cos(fork.h) * reach, y: fork.lift, z: fork.z + Math.sin(fork.h) * reach, yaw: -fork.h, fill: fork.carry === 0 ? 0 : 1 });
  }
  return out;
}

// ── the summer crew ─────────────────────────────────────────────────────────────────────────
export const platformLine = { x: alleyX(-38), z0: -101.5, z1: -82.5, speed: 0.1 };
export function platformAt(t: number) {
  const L = platformLine.z1 - platformLine.z0;
  const d = (t * platformLine.speed) % (2 * L);
  const u = d < L ? d : 2 * L - d;
  return { x: platformLine.x, z: platformLine.z0 + u, moved: t * platformLine.speed };
}

// ── the clock ───────────────────────────────────────────────────────────────────────────────
export function tickOrchard(delta: number) {
  const dt = Math.min(delta, 0.1) * farmClock.rate * (farmClock.paused ? 0 : 1);
  const t = farmClock.t;
  orch.t = t;
  const P = 4 * SHIFT + REST;
  const c = ((t % P) + P) % P;
  const zone = c < 4 * SHIFT ? Math.floor(c / SHIFT) : -1;
  orch.zone = zone;
  const into = c < 4 * SHIFT ? c % SHIFT : 0;
  orch.pumpOn = zone >= 0;
  orch.dosing = zone >= 0 && into > 6 && into < SHIFT - 8; // nutrients go in the middle of the shift, plain water flushes the line
  orch.flushing = c >= 4 * SHIFT && c < 4 * SHIFT + 10;
  for (let i = 0; i < 4; i++) orch.wet[i] += ((zone === i ? 1 : 0.18) - orch.wet[i]) * Math.min(1, dt * (zone === i ? 0.22 : 0.012));
  orch.gate[EMIT.flush] += ((orch.flushing ? 1 : 0) - orch.gate[EMIT.flush]) * Math.min(1, dt * 2);
  orch.spin[0] += dt * ((storyOn("orchard.pump") ?? orch.pumpOn) ? 22 : 0);
  orch.spin[1] += dt * 14;
  orch.spin[2] += dt * 5;
  orch.belt += dt * 0.32;
  // the cold-room door opens while the forklift is at it
  const f = forkAt(t);
  const near = f.x < coldDoor.x + 8 && Math.abs(f.z - coldDoor.z) < 3 ? 1 : 0;
  orch.door += (near - orch.door) * Math.min(1, dt * 1.5);
}

/** How far the machine's own shadow should show: rows shade whatever is in an alley. */
export const inOpen = (x: number, z: number) => !(z < headland.front && z > -186 && !(z > -112 && z < -104) && x < -101);

export const BIN_H = BIN.h;
