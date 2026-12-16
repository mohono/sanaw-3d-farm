import { Vector3, type PerspectiveCamera } from "three";
import { antenna, cabinets, circuit, hat } from "../smart/topology";
import { local } from "../story/lang";

// Each AccessPoint sends once per round. Spread six other field samples
// through the round so individual readings are easy to follow.
export const channels = [
  {
    id: "ghA.climateMid",
    fa: "مرکز بخش غربی",
    en: "West · middle row",
    unit: "°C",
    values: [27.9, 28.0, 28.1, 28.4, 28.2],
  },
  { id: "house1.co2", fa: "گاز سالن طیور", en: "Poultry CO₂", unit: "ppm", values: [430, 436, 442, 435, 431] },
  { id: "orchard.soil8", fa: "مکش خاک باغ", en: "Orchard soil", unit: "kPa", values: [22, 24, 23, 22, 21] },
  { id: "ghA.climate2", fa: "دمای شرق", en: "East air", unit: "°C", values: [26.3, 26.5, 26.4, 26.6, 26.5] },
  { id: "ghA.feedFlow", fa: "دبی آبیاری", en: "Irrigation flow", unit: "m³/h", values: [11.8, 12.4, 12.6, 12.2, 12.4] },
  { id: "milk.temp", fa: "دمای شیر", en: "Milk tank", unit: "°C", values: [4.2, 4.6, 4.5, 4.3, 4.2] },
].map((channel) => ({ ...channel, cab: circuit(channel.id).cab }));

const order = cabinets.filter((cab) => !channels.some((channel) => channel.cab === cab));
channels.forEach(({ cab }, i) => {
  order.splice(Math.round((i * cabinets.length) / channels.length), 0, cab);
});
const spacing = 0.23,
  transit = 1.65,
  period = spacing * order.length;
export const packetCount = (time: number) => Math.max(0, Math.floor((time - transit) / spacing) + 1);
export function networkAt(time: number) {
  const count = packetCount(time);
  const links = order.map((cab, i) => {
    const start = time - i * spacing;
    const age = start % period;
    const progress = age >= 0 && age < transit ? age / transit : null;
    const version = Math.ceil(Math.max(0, count - i) / order.length);
    return { cab, progress, version };
  });
  const readings = channels.map((channel) => {
    const link = links[order.indexOf(channel.cab)];
    const sample = (n: number) => channel.values[n % channel.values.length] + " " + channel.unit;
    return { ...channel, ...link, value: sample(link.version), incoming: sample(link.version + 1) };
  });
  return { count, links, readings };
}

// A packet leaves HAT at the same instant it arrives over LoRa.
// Keep the highlighted reading distinct from background Ethernet traffic.
export const ethernetSeconds = 1.4;
export const cloudSeconds = 1.1;
export function ethernetAt(time: number) {
  const count = packetCount(time);
  const packets = [];
  for (let n = packetCount(time - ethernetSeconds); n < count; n++) {
    packets.push((time - transit - n * spacing) / ethernetSeconds);
  }
  return packets;
}

const pt = new Vector3();
export function drawNetwork(canvas: HTMLCanvasElement, camera: PerspectiveCamera, time: number, still = false) {
  const g = canvas.getContext("2d");
  if (!g) return;
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    k = Math.min(2, window.devicePixelRatio);
  if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) {
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
  }
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, w, h);
  const small = w < 560 || h < 330;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const width = still ? Math.min(w, h * camera.aspect) : w,
    height = still ? width / camera.aspect : h;
  function project(p: number[]) {
    pt.fromArray(p).project(camera);
    return { x: (w + pt.x * width) / 2, y: (h - pt.y * height) / 2 };
  }
  const dot = (x: number, y: number, r: number, color: string) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  };
  const hub = project(hat),
    { links, readings } = networkAt(time);
  const mint = "#69ffce",
    gold = "#ffcb5a",
    ink = "#052d29";
  const points = links.map((link) => ({ ...link, ...project(antenna(link.cab)) }));
  for (const p of points) {
    g.beginPath();
    g.moveTo(p.x, p.y);
    g.lineTo(hub.x, hub.y);
    g.strokeStyle = p.progress === null ? "#9effe1a6" : mint;
    g.lineWidth = p.progress === null ? 1.3 : 2.2;
    g.stroke();
  }
  for (const { x, y, progress } of points) {
    const r = small ? 2.5 : 4;
    dot(x, y, r + 1.5, ink);
    dot(x, y, r, progress === null ? mint : gold);
    if (progress === null || reduced) continue;
    const px = x + (hub.x - x) * progress,
      py = y + (hub.y - y) * progress;
    dot(px, py, r + 4, "#fff4ae60");
    dot(px, py, r + 1, gold);
    dot(px, py, r * 0.58, "#fff");
  }
  const pulse = time < transit ? 0 : 1 - ((time - transit) % spacing) / spacing;
  dot(hub.x, hub.y, 10 + (reduced ? 0 : 6 * pulse), "#ffcb5a55");
  dot(hub.x, hub.y, 8, ink);
  dot(hub.x, hub.y, 5, gold);
  const badgeY = small ? 20 : hub.y + 30;
  g.save();
  g.translate(hub.x, badgeY);
  if (small) g.scale(0.73, 0.73);
  g.fillStyle = ink;
  g.beginPath();
  g.roundRect(-33, -16, 66, 32, 8);
  g.fill();
  g.direction = "ltr";
  g.textAlign = "left";
  g.font = "bold 13px sans-serif";
  g.fillStyle = "white";
  g.textAlign = "center";
  g.fillText("HAT", 0, 5);
  g.restore();
  const sending = readings.find((r) => r.progress !== null && r.progress < 0.46);
  if (!sending) return;
  const origin = project(antenna(sending.cab));
  g.save();
  g.font = "bold " + (small ? 11 : 14) + "px sans-serif";
  g.textAlign = "center";
  g.direction = "ltr";
  const value = local(sending.incoming),
    span = g.measureText(value).width + 18;
  const x = Math.min(w - span / 2 - 4, Math.max(span / 2 + 4, origin.x)),
    y = Math.max(16, origin.y - 21);
  g.fillStyle = ink;
  g.beginPath();
  g.roundRect(x - span / 2, y - 13, span, 26, 6);
  g.fill();
  g.fillStyle = gold;
  g.fillText(value, x, y + 5);
  g.restore();
}
