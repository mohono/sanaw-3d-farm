export const times = [0, 2, 5, 8, 14, 36];

export async function collectSamples(vite) {
  const { instruments } = await vite.ssrLoadModule("/src/tour/instruments.ts");
  const { deviceWidgets } = await vite.ssrLoadModule("/src/tour/dashboard.ts");
  return Object.fromEntries(
    Object.keys(deviceWidgets).map((id) => {
      const meter = instruments[id];
      const frames = times.map((t) => meter.read(t));
      return [id, { fa: meter.title[0], en: meter.title[1], frames }];
    }),
  );
}
