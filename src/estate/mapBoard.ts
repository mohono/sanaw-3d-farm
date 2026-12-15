import { apiary, dairy, drives, expansion, names, poultry, grazing, sheepField } from "../animal/layout";
import { FARM_NAME, faNum, paintedTexture, TEAL } from "../kit/signs";
import { feedYard, fieldA, maizeRadius, pivot, pond, pumpPad, weatherPlot, yard } from "../farm/layout";
import { fieldBOutline, tracks } from "../land/layout";
import { greenhouseLot, shell } from "../greenhouse/layout";
import { lot as orchardLot, yard as orchardYard } from "../orchard/layout";
import { estate, farmRoadX, hq, mainGate, mainRoadX, ring, solar } from "./layout";

// The farm map at the main gate, drawn from the estate's own layout so it is always true to it:
// north up (as you stand at the gate, looking in), the four zones, the HQ corner, the roads, and
// where you are standing.

const Wc = 1200, Hc = 820;

export function mapTexture() {
  return paintedTexture(Wc, Hc, (c) => {
    const g = c.getContext("2d")!;
    g.fillStyle = "#f2f1ec";
    g.fillRect(0, 0, Wc, Hc);
    // the band: the title, Persian right and English left
    g.fillStyle = TEAL;
    g.fillRect(0, 0, Wc, 92);
    g.fillStyle = "#f2f1ec";
    g.direction = "rtl";
    g.textAlign = "right";
    g.font = "bold 52px Vazirmatn, Tahoma, sans-serif";
    g.fillText(`نقشه ${FARM_NAME.fa}`, Wc - 34, 64);
    g.direction = "ltr";
    g.textAlign = "left";
    g.font = "bold 34px Inter, sans-serif";
    g.fillText(`${FARM_NAME.en} · SITE MAP`, 34, 60);

    // the plan: metres to pixels, the estate fitted into the area under the band
    const pad = expansion ? 148 : 46, top = 92 + 30;
    const s = Math.min((Wc - pad * 2) / (estate.x1 - estate.x0), (Hc - top - 66) / (estate.z1 - estate.z0));
    const ox = (Wc - (estate.x1 - estate.x0) * s) / 2, oy = expansion ? top + 32 : top;
    const X = (x: number) => ox + (x - estate.x0) * s, Y = (z: number) => oy + (z - estate.z0) * s;
    const rect = (r: { x0: number; x1: number; z0: number; z1: number }, fill: string, stroke?: string) => {
      g.fillStyle = fill;
      g.fillRect(X(r.x0), Y(r.z0), (r.x1 - r.x0) * s, (r.z1 - r.z0) * s);
      if (stroke) {
        g.strokeStyle = stroke;
        g.lineWidth = 2;
        g.strokeRect(X(r.x0), Y(r.z0), (r.x1 - r.x0) * s, (r.z1 - r.z0) * s);
      }
    };
    // the land inside the hedge, the hedge, then the zones
    rect(estate, "#dfe3c9");
    g.strokeStyle = "#3f5a2e";
    g.lineWidth = 7;
    g.strokeRect(X(estate.x0), Y(estate.z0), (estate.x1 - estate.x0) * s, (estate.z1 - estate.z0) * s);
    rect(orchardLot, "#7fa45a", "#4d6b35");
    rect(orchardYard, "#c9c6bd", "#8f8b80");
    rect(greenhouseLot, "#cfd6dc", "#8a959c");
    rect(shell, "#aebcc4", "#7f8d95");
    rect({ x0: fieldA.x0, x1: fieldA.x1, z0: fieldA.z0, z1: fieldA.z1 }, "#e3c77e", "#b39550");
    rect(yard, "#c9c6bd", "#8f8b80");
    g.beginPath();
    fieldBOutline.forEach(([x, z], i) => i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z)));
    g.closePath();
    g.fillStyle = "#d9cfa6";
    g.fill();
    g.strokeStyle = "#b0a378";
    g.stroke();
    g.fillStyle = "#6f9a48";
    g.beginPath();
    g.arc(X(pivot.x), Y(pivot.z), maizeRadius * s, 0, Math.PI * 2);
    g.fill();
    rect(pumpPad, "#c9c6bd");
    rect(feedYard, "#c9c6bd");
    rect(pond, "#267f85");
    rect(hq.pad, "#d6d2c6");
    rect(hq.office, TEAL);
    rect(hq.house, "#9a8a74");
    rect(solar, "#33456a", "#1f2a40");
    g.fillStyle = "#b34a2e";
    g.beginPath();
    g.arc(X(weatherPlot.x), Y(weatherPlot.z), 6, 0, Math.PI * 2);
    g.fill();

    if (expansion) {
      rect(apiary, "#f5b52a", "#885d07");
      rect(poultry, "#decbb8", "#946648");
      rect(sheepField, "#d4d69f", "#657747");
      rect(grazing, "#adbf8f", "#516638");
      rect(dairy, "#ccc6b8", "#8f8b80");
    }

    // the roads
    g.strokeStyle = "#a8865a";
    g.lineCap = "round";
    g.lineWidth = 6;
    g.strokeRect(X(ring.x0), Y(ring.z0), (ring.x1 - ring.x0) * s, (ring.z1 - ring.z0) * s);
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(X(mainRoadX), Y(estate.z1));
    g.lineTo(X(mainRoadX), Y(ring.z0));
    if (expansion) {
      g.moveTo(X(farmRoadX), Y(estate.z0));
      g.lineTo(X(farmRoadX), Y(ring.z1));
    }
    for (const [start, ...points] of [tracks.orchard, tracks.greenhouse, tracks.pivotRoad, tracks.west, tracks.hub, tracks.feed, ...(expansion ? drives : [])]) {
      g.moveTo(X(start[0]), Y(start[1]));
      for (const [x, z] of points) g.lineTo(X(x), Y(z));
    }
    g.stroke();

    // the labels: Persian over English, centred on each place
    const label = (fa: string, en: string, x: number, z: number, light = false) => {
      g.textAlign = "center";
      g.fillStyle = light ? "#f2f1ec" : "#1f2b27";
      g.direction = "rtl";
      g.font = expansion ? "bold 21px Vazirmatn, Tahoma, sans-serif" : "bold 27px Vazirmatn, Tahoma, sans-serif";
      g.fillText(faNum(fa), X(x), Y(z), en === names.sheep.en ? 45 : Wc);
      g.direction = "ltr";
      g.font = expansion ? "600 13px Inter, sans-serif" : "600 17px Inter, sans-serif";
      g.fillStyle = light ? "#e3e8e4" : "#47544f";
      g.fillText(en, X(x), Y(z) + 22);
    };
    const mid = (r: { x0: number; x1: number; z0: number; z1: number }) => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2] as const;
    label("باغ سیب", "APPLE ORCHARD", ...mid(orchardLot));
    label("مجتمع گلخانه‌ای", "GREENHOUSE", ...mid(greenhouseLot));
    label("انبار غله", "GRAIN YARD", ...mid(yard));
    label("مزرعه الف · گندم", "FIELD A · WHEAT", (fieldA.x0 + fieldA.x1) / 2, (fieldA.z0 + fieldA.z1) / 2);
    label("مزرعه ب · ذرت", "FIELD B · MAIZE", pivot.x, pivot.z, true);
    // A leader links small sites to labels in the right margin.
    const margin = (fa: string, en: string, fromX: number, z: number) => {
      const y = Y(z), mx = X(estate.x1) + 22;
      g.strokeStyle = "#1f2b27";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(X(fromX), y);
      g.lineTo(mx - 6, y);
      g.stroke();
      g.fillStyle = "#1f2b27";
      g.beginPath();
      g.arc(X(fromX), y, 3.5, 0, Math.PI * 2);
      g.fill();
      const cx = (mx + Wc - 12) / 2;
      g.textAlign = "center";
      g.direction = "rtl";
      g.font = "bold 22px Vazirmatn, Tahoma, sans-serif";
      g.fillText(faNum(fa), cx, y - 3);
      g.direction = "ltr";
      g.font = "600 13px Inter, sans-serif";
      g.fillStyle = "#47544f";
      g.fillText(en, cx, y + 16);
    };
    label("پرورش ماهی", "AQUACULTURE", ...mid(pond), true);
    if (!expansion) {
      margin("نیروگاه خورشیدی", "SOLAR PLANT", solar.x1 - 20, solar.z0 + 75);
      margin("دفتر مرکزی", "HEADQUARTERS", hq.office.x1, (hq.office.z0 + hq.office.z1) / 2);
    } else {
      label("دفتر مرکزی", "HEADQUARTERS", 167, 193);
      label("خورشیدی", "SOLAR", ...mid(solar), true);
      label(names.cattle.fa,names.cattle.en, ...mid(grazing));
      label(names.sheep.fa,names.sheep.en, ...mid(sheepField));
      label(names.poultry.fa, names.poultry.en, ...mid(poultry));
      label(names.livestock.fa, names.livestock.en, ...mid(dairy));
      margin(names.beekeeping.fa, names.beekeeping.en, ...mid(apiary));
    }

    // you are here
    const yx = X(mainGate.x), yy = Y(mainGate.z);
    g.fillStyle = "#c8321e";
    g.beginPath();
    g.arc(yx, yy, 13, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#f2f1ec";
    g.lineWidth = 4;
    g.stroke();
    g.fillStyle = "#c8321e";
    g.textAlign = "left";
    g.direction = "rtl";
    g.font = "bold 25px Vazirmatn, Tahoma, sans-serif";
    g.fillText("شما اینجا هستید", yx + 8, yy + 40);
    g.direction = "ltr";
    g.textAlign = "right";
    g.font = "600 18px Inter, sans-serif";
    g.fillText("YOU ARE HERE", yx - 8, yy + 39);
    // Keep the north arrow opposite the apiary label.
    const northX = expansion ? 40 : Wc - 40;
    g.fillStyle = "#1f2b27";
    g.beginPath();
    g.moveTo(northX, top + 4);
    g.lineTo(northX - 12, top + 34);
    g.lineTo(northX + 12, top + 34);
    g.fill();
    g.textAlign = "center";
    g.font = "bold 18px Inter, sans-serif";
    g.fillText("N", northX, top + 54);
    g.strokeStyle = TEAL;
    g.lineWidth = 8;
    g.strokeRect(4, 4, Wc - 8, Hc - 8);
  });
}
