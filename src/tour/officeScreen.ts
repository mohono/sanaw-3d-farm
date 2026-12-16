import { RTL, local } from "../story/lang";
import type { IntroFrame } from "./intro";

// A single update paints both the office monitor texture and its lite equivalent.
export function paintOffice(canvas: HTMLCanvasElement, { dashboard, delivered }: IntroFrame) {
  const g = canvas.getContext("2d")!;
  const { temperature, humidity, stamp } = dashboard;
  const text = (value: string, x: number, y: number, size: number, color: string) => {
    g.font = "600 " + size + "px Vazirmatn, Inter, sans-serif";
    g.fillStyle = color;
    g.fillText(local(value), x, y);
  };
  const rect = (x: number, y: number, w: number, h: number, color: string, r = 0) => {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  };
  rect(0, 0, 960, 600, "#e9f1ef");
  rect(0, 0, 960, 96, "#0c403c");
  text("SANAW", 35, 62, 38, "white");
  g.textAlign = "right";
  text(RTL ? "داشبورد گلخانهٔ غربی" : "West greenhouse dashboard", 925, 60, 31, "white");
  g.textAlign = "left";
  rect(28, 120, 444, 180, delivered ? "#b3f6d5" : "white", 18);
  rect(488, 120, 444, 180, "white", 18);
  text(RTL ? "دمای هوا" : "Air temperature", 56, 171, 29, "#346661");
  text(temperature + " °C", 56, 260, 70, "#103d37");
  text(RTL ? "رطوبت نسبی" : "Relative humidity", 516, 171, 29, "#346661");
  text(humidity + " %", 516, 260, 70, "#103d37");
  rect(28, 326, 904, 244, "white", 18);
  text("DHT22    ·    " + stamp, 56, 380, 29, "#144941");
  text(RTL ? "دمای هوا" : "Temperature", 702, 380, 28, "#144941");
  const points = [26, 26.2, 26.1, 26.4, 26.3, 26.5];
  if (delivered) points.push(temperature);
  g.strokeStyle = "#118364";
  g.lineWidth = 7;
  g.beginPath();
  points.forEach((v, i) => g.lineTo(62 + 138 * i, 528 - (v - 26) * 51));
  g.stroke();
  g.beginPath();
  g.arc(62 + 138 * (points.length - 1), 528 - (temperature - 26) * 51, 12, 0, 2 * Math.PI);
  g.fillStyle = "#118364";
  g.fill();
}
