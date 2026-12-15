// Compiled against workspace-front by record-widgets.mjs. Only the data source
// is local. The dashboard tabs, grid, cards, icons and tooltips are SANAW's.
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { NextIntlClientProvider } from "next-intl";
import fa from "@/i18n/messages/fa/common.json";
import en from "@/i18n/messages/en/common.json";
import BackgroundPattern from "@/components/BackgroundPattern/BackgroundPattern";
import DashboardPageTabs from "@/app/[locale]/(dashboard)/components/DashboardPageTabs/DashboardPageTabs";
import SortableContainer from "@/components/dnd/SortableContainer";
import SortableItem from "@/components/dnd/SortableItem";
import { DeviceIcon } from "@/components/DeviceIcon/DeviceIcon";
import { LiveSignalStatusEnum } from "@/app/[locale]/(devices)/enums/LiveSignalStatusEnum";
import Smps from "widgets/SmpsV2/SmpsV2";
import devicesFa from "@/i18n/messages/fa/devices.json";
import devicesEn from "@/i18n/messages/en/devices.json";
import NoProb from "widgets/NoProbV2/NoProbV2";
import Dht22 from "widgets/Dht22V2/Dht22V2";
import CO2 from "widgets/CarbonDioxideSensor/CarbonDioxideSensor";
import Flowmeter from "widgets/FlowmeterV2/FlowmeterV2";
import Pressure from "widgets/PressureDoubleV2/PressureDoubleV2";
import Soil from "widgets/SoilTensiometerTripleV2/SoilTensiometerTripleV2";
import Level from "widgets/LevelMeasurementSensor/LevelMeasurementSensor";
import Lux from "widgets/LuxSensor/LuxSensor";

const root = createRoot(document.querySelector("main"));
// Keep compound instrument strings left-to-right even under Persian labels.
const field = (name, value, unit = "1") => ({
  name,
  value: typeof value === "string" ? "\u2066" + value + "\u2069" : value,
  unit,
});
const icon = (iconId, value = 0, display = "", unit = "", vars) => (
  <DeviceIcon {...{ iconId, value, display, unit, vars }} size={120} state="normal" />
);
const t = (fa, en) => (document.documentElement.lang === "fa" ? fa : en);

function climate(name, reading) {
  const [, temp, rh] = reading.match(/([\d.]+)\s*°C\s*(?:RH\s*)?([\d.]+)\s*%/);
  const sat = 0.61078 * Math.exp((17.27 * temp) / (237.3 + Number(temp)));
  const vapor = (sat * rh) / 100;
  const gamma = Math.log(vapor / 0.61078);
  const dew = (237.3 * gamma) / (17.27 - gamma);
  return card(
    Dht22,
    name,
    icon("humidity-digital", +rh, "", "", {
      "--hy-temp": temp,
      "--hy-temp-text": JSON.stringify(temp + "°"),
      "--hy-humidity": rh,
      "--hy-hum-text": JSON.stringify(rh + "%"),
    }),
    {
      heatIndexCProps: {},
      temperatureCProps: field(t("دما", "Temperature"), temp, "Cel"),
      relativeHumidityProps: field(t("رطوبت نسبی", "Humidity"), rh, "%"),
      absoluteHumidityProps: field(
        t("رطوبت مطلق", "Abs. humid."),
        ((2167 * vapor) / (273.15 + Number(temp))).toFixed(0),
        "g/m³",
      ),
      saturationVaporPressureKpaProps: field(t("فشار اشباع", "Saturation"), sat.toFixed(2), "kPa"),
      actualVaporPressureKpaProps: field(t("فشار بخار", "Vapour"), vapor.toFixed(2), "kPa"),
      dewPointCProps: field(t("نقطه شبنم", "Dew point"), dew.toFixed(1), "Cel"),
    },
  );
}

function card(Component, endDeviceName, icon, fields) {
  const lang = document.documentElement.lang;
  return (
    <Component
      data={{
        endDeviceName,
        lang,
        icon,
        isActive: true,
        liveSignalStatus: LiveSignalStatusEnum.Connected,
        ...fields,
      }}
    />
  );
}

// NoProb is SANAW's configurable input widget. Use its standard CPU fallback
// when the platform has no specific illustration for the device.
function inputs(title, first, second, deviceIcon = icon()) {
  return card(NoProb, title, deviceIcon, {
    analogInputProps: first,
    inputVoltageProps: second,
    limitSwitch1Props: {},
    limitSwitch2Props: {},
    power1Props: {},
    power2Props: {},
  });
}

function flowmeter(name, flow, total) {
  return card(Flowmeter, name, icon("flowmeter-analog", parseFloat(flow), total.split(" ")[0], "m³"), {
    flowmeterProps: { ...field(t("دبی", "Flow rate"), flow), max: undefined },
    lastVolume: field(t("حجم کل", "Total volume"), total),
  });
}

function devices(id, frame) {
  const lang = document.documentElement.lang;
  const meter = window.channels[id];
  const title = meter[lang];
  const names = window.labels[id][lang === "fa" ? 0 : 1].split("|");
  const values = meter.frames[frame];
  const [a, b, c, d, e, f] = values;
  const props = values.map((v, i) => field(names[i], v));
  const pair = (i, deviceIcon, name = title) => inputs(name, props[i], props[i + 1], deviceIcon);
  switch (id) {
    case "well":
      return [flowmeter(title, a, b)];
    case "filter": {
      const [inlet, outlet] = a.split(" → ");
      const diff = b.split(" ")[0];
      return [
        card(
          Pressure,
          title,
          icon("water-pressure-analog", outlet * 10, outlet, "bar", {
            "--wp-value-prev": String(inlet * 10),
            "--wp-delta-text": JSON.stringify(b),
          }),
          {
            pressure1Props: field(t("ورودی", "Inlet"), inlet, "bar"),
            pressure2Props: field(t("خروجی", "Outlet"), outlet, "bar"),
            pressureDifferenceProps: field(names[1], diff, "bar"),
          },
        ),
      ];
    }
    case "soil": {
      const depth = values.map((v) => v.split(/\s+/));
      return [
        card(
          Soil,
          title + " · " + depth.map(([cm]) => cm).join("/") + " cm",
          icon("soil-sensor-analog", +depth[0][2]),
          Object.fromEntries(
            depth.map(([cm, , kpa], i) => [
              "depthTension" + (i + 1) + "Props",
              field(cm + " cm", kpa, "kPa"),
            ]),
          ),
        ),
      ];
    }
    case "climate":
      return [
        climate(title, a + " " + b),
        card(CO2, names[2], icon("co2-analog", parseFloat(c) / 20), {
          carbonDioxideProps: field(names[2], parseFloat(c), "ppm"),
        }),
      ];
    case "hiveAir":
      return [climate(names[0], a), climate(names[1], b)];
    case "pond":
      return [
        pair(0, icon("water-requirement-analog", parseFloat(a) * 10), names[0]),
        inputs("pH", props[2], props[3], icon("water-tank-level-analog", parseFloat(d))),
      ];
    case "root":
      return [pair(0, icon("soil-sensor-analog", parseFloat(a)))];
    case "demand":
      return [pair(0, icon("water-requirement-analog", parseFloat(a) / 10))];
    case "brooder": {
      const [lux, hours] = b.split(/\s{2,}/);
      return [
        climate(title, a),
        inputs(
          names[1],
          field(t("روشنایی", "Illuminance"), lux),
          field(t("مدت", "Duration"), hours),
          icon("grow-lamp-analog", parseFloat(lux)),
        ),
      ];
    }
    case "incubator":
    case "barn":
    case "relay":
    case "ventilation": {
      const [first, second] = id === "ventilation" ? [b, a] : b.split(/\s{2,}/);
      const state = id === "relay" ? b : id === "ventilation" ? first : second;
      return [
        climate(title, id === "ventilation" ? a + " " + c : a),
        inputs(
          t("تهویه", "Ventilation"),
          field(t("فن", "Fan"), state),
          id === "relay" || id === "ventilation"
            ? field(t("دما", "Temperature"), a.split(" ")[0], "Cel")
            : field(id === "barn" ? "THI" : t("زاویه", "Tilt"), first),
          icon("exhaust-fan-digital", state.endsWith("0") ? 0 : 100),
        ),
      ];
    }
    case "weather":
    case "cold":
      return [
        climate(title, a),
        pair(1, icon(id === "cold" ? "circulate-fan-digital" : undefined), names[1]),
      ];
    case "grain":
      return [
        climate(title, a),
        inputs(names[1], props[1], field(names[0], a), icon("soil-sensor-analog", 13.2)),
      ];
    case "tomato":
    case "cucumber":
      return [
        inputs(
          a,
          props[1],
          field(names[2] + " / " + names[5], c + " / " + f),
          icon("exhaust-fan-digital", (parseInt(b) * 100) / 3),
        ),
        inputs(names[3], props[3], props[4], icon("roof-hatch-analog", parseFloat(d))),
      ];
    case "zone":
      return [
        inputs(names[0], props[0], props[1], icon("electric-valve-digital", a === "IDLE" ? 0 : 100)),
        flowmeter(title, b, c),
      ];
    case "lights":
      return [
        card(Lux, names[0], icon("lux-analog", parseFloat(a)), { luxProps: props[0] }),
        inputs(names[1], props[1], props[0], icon("grow-lamp-digital", b.endsWith("1") ? 100 : 0)),
      ];
    case "air": {
      const ppm = Number(a.split(/\s+/)[1]);
      return [
        card(CO2, names[0], icon("co2-analog", ppm / 20), {
          carbonDioxideProps: field(names[0], ppm, "ppm"),
        }),
        inputs(names[1], props[1], props[0]),
      ];
    }
    case "silo":
      return [
        card(Level, names[0], icon("water-tank-level-analog", parseFloat(b.split(/\s+/)[1])), {
          distanceProps: props[0],
        }),
        inputs(names[1], props[1], props[0]),
      ];
    case "power":
    case "motor": {
      const [solar, other] = a.split(/\s{2,}/);
      const voltage = id === "power" ? other : b;
      const charge = id === "power" ? b : other;
      const smps = card(Smps, t("منبع تغذیه", "Power supply"), null, {
        batteryPercentage: { value: parseFloat(charge) },
        batteryVoltage: field(t("باتری", "Battery"), parseFloat(voltage), "V"),
        solarPower: field(t("خورشیدی", "Solar"), parseFloat(solar), "W"),
        inputSolarVoltage: field(t("ورودی", "Input"), undefined, "V"),
        solarCurrent: field(t("جریان پنل", "Solar I"), undefined, "A"),
        outputCurrent: field(t("جریان خروجی", "Output I"), undefined, "A"),
        outputPower: field(t("خروجی", "Output"), undefined, "W"),
        caseTemp: field(t("دمای بدنه", "Case temp"), undefined, "Cel"),
        outputFuse: field(t("فیوز", "Fuse"), 1),
        chargeStatus: field(t("شارژ", "Charge"), 1),
      });
      return c
        ? [smps, inputs(names[2], props[2], props[1], icon("water-pump-digital", c.endsWith("1") ? 100 : 0))]
        : [smps];
    }
    case "heater":
    case "entries":
    case "sound": {
      const [first, last] = a.split(/\s+→\s+|\s{2,}|(?<=OFF) /);
      return [
        inputs(
          title,
          field(names[0], first),
          field(
            id === "entries"
              ? t("اکنون", "Now")
              : id === "heater"
                ? t("دما", "Temperature")
                : t("دامنه", "Amplitude"),
            last,
          ),
          icon(id === "heater" ? "stand-heater-digital" : undefined, first === "ON" ? 100 : 0),
        ),
      ];
    }
    case "chemistry":
      return [
        inputs(names[2], props[2], props[0], icon("water-requirement-analog")),
        inputs(names[3], props[3], props[1], icon("water-requirement-analog")),
      ];
    case "inlet":
    case "irrigation":
    case "model":
    case "airStore":
    case "pasture":
    case "service":
    case "inspect":
      return [
        pair(
          0,
          icon(
            id === "inlet" ? "circulate-fan-digital" : id === "irrigation" ? "water-pump-analog" : undefined,
            parseFloat(a) || 0,
          ),
          names[0],
        ),
        inputs(
          names[2],
          props[2],
          props[1],
          icon(["irrigation", "inlet"].includes(id) ? "electric-valve-digital" : undefined),
        ),
      ];
    case "camera":
    case "passes":
    case "growth":
      return [pair(0, icon(), names[0]), pair(2, icon(), names[2])];
    default: {
      if (values.length !== 2) throw Error("Unmapped inputs " + id);
      const image = {
        fan: "exhaust-fan-digital",
        filterPump: "water-pump-digital",
        drinker: "flowmeter-analog",
        water: "flowmeter-analog",
        drain: "water-requirement-analog",
        spray: "mist-sprayer-digital",
        tank: "water-tank-level-analog",
        wash: "water-pump-digital",
        milk: "flowmeter-analog",
      }[id];
      return [pair(0, icon(image, b.includes("ALARM") ? 0 : 100))];
    }
  }
}

// A second device from the same part of the farm stays in view, as on the
// workspace grid. Both cards advance on the same simulation clock.
const adjacent = {};
for (const group of [
  "root demand",
  "well filter",
  "soil water irrigation",
  "power relay",
  "gateway security twin model",
  "shift ventilation",
  "zones ndvi",
  "pests apples",
  "seed fertilizer spray",
  "gnss passes",
  "fruit climate",
  "drain zone",
  "print lot",
  "wash grade",
  "expiry cargo",
  "rfid weight",
  "collar visits calving barn",
  "milk tank scc",
  "fan air",
  "drinker silo",
  "scale fcr flock",
  "egg incubator",
  "hive hiveAir",
  "heater hiveAir",
  "sound entries",
  "queen inspect",
  "filterPump pond",
]) {
  const ids = group.split(" ");
  ids.forEach((id, i) => (adjacent[id] ??= ids[(i + 1) % ids.length]));
}
window.renderWidget = (id, frame, lang) => {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
  const cards = devices(id, frame);
  if (cards.length === 1) cards.push(devices(adjacent[id], frame)[0]);
  const tabs = [
    t("نمای کلی مزرعه", "Farm overview"),
    window.channels[id][lang],
    t("تجهیزات", "Equipment"),
  ].map((name, i) => ({ name, id: String(i) }));
  flushSync(() =>
    root.render(
      <NextIntlClientProvider
        locale={lang}
        messages={{ common: lang === "fa" ? fa : en, devices: lang === "fa" ? devicesFa : devicesEn }}
        timeZone="UTC"
      >
        <BackgroundPattern />
        <div className="relative bg-surface px-4 py-2 shadow-100">
          <DashboardPageTabs tabs={tabs} selectedTabIndex={1} />
        </div>
        <div className="relative flex justify-center pt-3">
          <SortableContainer className="flex flex-wrap gap-4" items={["a", "b"]}>
            {cards.map((item, i) => (
              <SortableItem key={id + i} id={i ? "b" : "a"} className="flex w-fit">
                {item}
              </SortableItem>
            ))}
          </SortableContainer>
        </div>
      </NextIntlClientProvider>,
    ),
  );
};
