// The estate's one clock. Everything that works on it (the combine, the cart, the truck, the
// pivot, the orchard's machines) is a function of this one time, so the scene can be paused, sped up or jumped to
// any moment and always shows the same thing there (screenshots, the dev tools below).

export const farmClock = {
  /** farm seconds since the page opened, offset to the opening moment */
  t: 0,
  rate: 1,
  paused: false,
};

/** Advance by a frame's delta (clamped, so a stalled tab doesn't jump the farm forward). */
export function tickFarm(delta: number) {
  if (!farmClock.paused) farmClock.t += Math.min(delta, 0.1) * farmClock.rate;
}

if (import.meta.env.DEV)
  Object.assign(window, {
    __vf_farm: {
      get t() {
        return farmClock.t;
      },
      seek: (t: number) => void (farmClock.t = t),
      jump: (s: number) => void (farmClock.t += s),
      rate: (r: number) => void (farmClock.rate = r),
      pause: () => void (farmClock.paused = true),
      resume: () => void (farmClock.paused = false),
      moments: () => import("../farm/logistics").then((m) => m.moments),
    },
  });
