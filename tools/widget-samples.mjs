export const times = [0, 2, 5, 8, 14, 36];

export async function collectSamples(vite) {
  const { instruments } = await vite.ssrLoadModule("/src/tour/instruments.ts");
  const { jumpClimate } = await vite.ssrLoadModule("/src/greenhouse/climate.ts");
  return Object.fromEntries(
    Object.entries(instruments).map(([id, meter]) => {
      const frames = times.map((t) => {
        if (id === "tomato" || id === "cucumber") jumpClimate(0, t + 10, () => [0, 1]);
        return meter.read(t);
      });
      return [id, { fa: meter.title[0], en: meter.title[1], frames }];
    }),
  );
}
