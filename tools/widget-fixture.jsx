// Render the pinned SANAW components with simulated readings. Tour-only
// illustrations cover instruments without an existing widget.
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { NextIntlClientProvider } from "next-intl";
import fa from "@/i18n/messages/fa/common.json";
import en from "@/i18n/messages/en/common.json";
import { DeviceIcon } from "@/components/DeviceIcon/DeviceIcon";
import { LiveSignalStatusEnum } from "@/app/[locale]/(devices)/enums/LiveSignalStatusEnum";
import Actuator from "widgets/ActuatorSingleFixedV2/ActuatorSingleFixedV2";
import devicesFa from "@/i18n/messages/fa/devices.json";
import devicesEn from "@/i18n/messages/en/devices.json";
import { isDeviceIconId } from "@/components/DeviceIcon/deviceIconMeta";
import Dht22 from "widgets/Dht22V2/Dht22V2";
import CO2 from "widgets/CarbonDioxideSensor/CarbonDioxideSensor";
import Flowmeter from "widgets/FlowmeterV2/FlowmeterV2";
import Pressure from "widgets/PressureDoubleV2/PressureDoubleV2";
import Soil from "widgets/SoilTensiometerTripleV2/SoilTensiometerTripleV2";
import Lux from "widgets/LuxSensor/LuxSensor";

const root = createRoot(document.querySelector("main"));
// Keep compound instrument strings left-to-right even under Persian labels.
const field = (name, value, unit = "1") => ({
  name,
  value: typeof value === "string" ? "\u2066" + value + "\u2069" : value,
  unit,
});
const icon = (iconId, value = 0, display = "", unit = "", vars) => {
  if (!isDeviceIconId(iconId)) throw Error("Missing device icon " + iconId);
  return <DeviceIcon {...{ iconId, value, display, unit, vars }} size={120} state="normal" />;
};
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

function flowmeter(name, flow, total) {
  return card(Flowmeter, name, icon("flowmeter-analog", parseFloat(flow), total.split(" ")[0], "m³"), {
    flowmeterProps: { ...field(t("دبی", "Flow rate"), flow), max: undefined },
    lastVolume: field(t("حجم کل", "Total volume"), total),
  });
}

function actuator(name, image, on, timer) {
  const valve = image === "electric-valve-digital";
  const value = {
    name,
    value: Number(on),
    unit: "1",
    translationEquations: [
      { numericValue: 0, equivalent: valve ? { fa: "بسته", en: "Closed" } : { fa: "خاموش", en: "Off" } },
      { numericValue: 1, equivalent: valve ? { fa: "باز", en: "Open" } : { fa: "روشن", en: "On" } },
    ],
  };
  return card(Actuator, name, icon(image, on ? 100 : 0), {
    value,
    afterValue: { ...value, value: 0 },
    time: timer,
    inputVoltage: field(t("ولتاژ ورودی", "Voltage"), 12.6, "V"),
    analogInput: { name: t("ورودی آنالوگ", "Analog input") },
    limitSwitch1: {},
    limitSwitch2: {},
    power1: {},
    power2: {},
  });
}

function lux(name, reading) {
  return card(Lux, name, icon("lux-analog", parseFloat(reading)), { luxProps: field(name, reading) });
}

function co2(name, ppm) {
  return card(CO2, name, icon("co2-analog", ppm / 20), { carbonDioxideProps: field(name, ppm, "ppm") });
}

// Distinct instrument illustrations for devices without a matching platform design.
const drawings = {
  battery: (
    <>
      <rect x="14" y="23" width="92" height="62" rx="8" />
      <path d="M22 23V13H38V23M82 23V13H98V23M24 42H38M82 42H96M89 35V49" />
      <path d="M63 29L44 57H57L52 76L76 46H62Z" fill="#ffdd91" />
    </>
  ),
  wind: (
    <path
      d="M14 40H69a14 14 0 1 0-14-14M10 52H94a14 14 0 1 0-14-14M21 64H64a13 13 0 1 1-13 13"
      fill="none"
      strokeWidth="5"
      strokeLinecap="round"
    />
  ),
  rain: (
    <>
      <path d="M31 59a17 17 0 0 1 0-34 25 25 0 0 1 45 4 16 16 0 1 1 6 30Z" />
      <path d="M36 69L31 81M55 74L50 86M76 69L71 81" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  thermometer: (
    <>
      <path d="M49 57V18a10 10 0 0 1 20 0v39a18 18 0 1 1-20 0Z" />
      <path d="M59 40V72" strokeWidth="7" stroke="#ea7553" />
      <circle cx="59" cy="72" r="10" fill="#ea7553" stroke="none" />
      <path d="M76 22H90M76 34H84M76 46H90" />
    </>
  ),
  moisture: (
    <>
      <path d="M14 60h92v33H14zM37 60v-7h46v7M44 53V26h32v27M50 60v25M70 60v25" />
      <path d="M85 34q-18 25 0 25t0-25" fill="#9adfff" />
    </>
  ),
  probe: (
    <>
      <path d="M12 61q12-8 24 0t24 0t24 0t24 0v30H12z" fill="#c6eaff" />
      <path d="M51 18h18v60H51zM60 18V7h22M51 36h18M52 72h16" />
      <circle cx="33" cy="75" r="4" />
      <circle cx="84" cy="47" r="5" />
    </>
  ),
  silo: (
    <>
      <path d="M30 78V25l30-16 30 16v53L65 91H55zM30 25h60M30 78h60M30 78v17M90 78v17" />
      <path d="M35 42h50v31H35z" fill="#f3cf86" stroke="none" />
      <path d="M60 29v10m-5-5 5 5 5-5" />
    </>
  ),
  hive: (
    <>
      <path d="M22 78h76v10H22zM29 72V31h62v41zM24 31l36-18 36 18zM29 51h62M51 41h18M51 61h18" />
      <path d="M39 88v5M81 88v5" />
    </>
  ),
  tray: (degrees) => (
    <>
      <path d="M17 77h86M46 76l14-30 14 30" />
      <g transform={`rotate(${-degrees} 60 49)`}>
        <rect x="17" y="46" width="86" height="9" rx="3" />
        {[34, 60, 86].map((x) => (
          <ellipse key={x} cx={x} cy="32" rx="10" ry="14" fill="#fff5df" />
        ))}
      </g>
    </>
  ),
  aerator: (
    <>
      <path d="M12 72q12-8 24 0t24 0t24 0t24 0M20 85h80M21 45h78" />
      <circle cx="60" cy="45" r="22" />
      {[0, 60, 120].map((a) => (
        <path key={a} transform={"rotate(" + a + " 60 45)"} d="M60 23v44" />
      ))}
    </>
  ),
  level: (
    <>
      <path d="M15 35v53h90V35M15 48q10-6 22 0t23 0t23 0t22 0v40H15z" />
      <path d="M48 20h24v67H48zM48 29h10M48 39h15M48 49h10M48 59h15M48 69h10M48 79h15" />
    </>
  ),
  closedDoor: <path d="M26 89V14h62v75zM73 55h5M16 89h86" />,
  door: <path d="M26 89V14h62v75M26 14l39 10v72L26 89M54 55h3M16 89h10M65 89h36" />,
};

function illustration(kind, value) {
  if (!Object.hasOwn(drawings, kind)) throw Error("Missing instrument artwork " + kind);
  return (
    <svg
      width="142"
      height="117"
      viewBox="0 0 120 100"
      fill="#e1edff"
      stroke="#3369c9"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {typeof drawings[kind] === "function" ? drawings[kind](value) : drawings[kind]}
    </svg>
  );
}

function concept(name, artwork, value, readings, alarm = false) {
  return (
    <div
      data-concept
      className="w-64"
      style={{
        height: 355,
        padding: 14,
        background: "white",
        borderRadius: 16,
        border: "1px solid #e1e7eb",
        color: "#203543",
      }}
    >
      <strong style={{ display: "block", fontSize: 16, lineHeight: "32px" }}>{name}</strong>
      <div
        style={{
          background: alarm ? "#fff1eb" : "#f3f7fb",
          borderRadius: 12,
          height: 172,
          display: "grid",
          justifyItems: "center",
          alignContent: "center",
        }}
      >
        {artwork}
        <b dir="auto" style={{ fontSize: 24, color: alarm ? "#ad3825" : "#173e68" }}>
          {value}
        </b>
      </div>
      {readings.map(([label, reading]) => (
        <div
          key={label}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 15,
            borderBottom: "1px solid #e5ecee",
            height: 40,
          }}
        >
          <span>{label}</span>
          <bdi style={{ fontWeight: 600 }}>{reading}</bdi>
        </div>
      ))}
    </div>
  );
}

function devices(id, values, title, extra) {
  const [a, b, c, d] = values;
  const on = t("روشن", "On"),
    off = t("خاموش", "Off");
  switch (id) {
    case "flow":
      return [flowmeter(title, a, b)];
    case "airTemp":
      return [climate(title, a)];
    case "readout":
      return [concept(title, illustration(extra.art || "probe"), a, extra.rows)];
    case "command": {
      const reading = a.endsWith("klx")
        ? lux(title, a)
        : concept(title, illustration(extra.art || "probe"), a, extra.rows);
      const active = b === "1";
      if (extra.target === "ghA.screen")
        return [reading, concept(extra.label, icon(extra.icon, active ? 62 : 0), active ? "62 %" : "0 %", [])];
      if (extra.target === "pond.aerator1")
        return [reading, concept(extra.label, illustration("aerator"), active ? on : off, [])];
      if (extra.target === "pond.feed" || extra.target === "orchard.coldComp")
        return [
          reading,
          concept(
            extra.label,
            illustration(extra.target === "pond.feed" ? "silo" : "closedDoor"),
            active ? on : off,
            [],
          ),
        ];
      return [reading, actuator(extra.label, extra.icon, active)];
    }
    case "filter": {
      const [inlet, outlet] = a.split(" → ");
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
            pressureDifferenceProps: field(t("افت فشار", "Pressure drop"), b.split(" ")[0], "bar"),
          },
        ),
      ];
    }
    case "soil": {
      const depths = values.map((v) => v.split(/\s+/));
      return [
        card(
          Soil,
          title + " · " + depths.map(([cm]) => cm).join("/") + " cm",
          icon("soil-sensor-analog", +depths[0][2]),
          Object.fromEntries(
            depths.map(([cm, , kpa], i) => ["depthTension" + (i + 1) + "Props", field(cm + " cm", kpa, "kPa")]),
          ),
        ),
      ];
    }
    case "climate":
      return [climate(title, a + " " + b), co2(t("دی‌اکسید کربن", "Carbon dioxide"), parseFloat(c))];
    case "hiveAir":
      return [climate(t("داخل کندو", "Inside hive"), a), climate(t("بیرون کندو", "Outside hive"), b)];
    case "brooder":
      return [climate(title, a), lux(t("نور در ارتفاع جوجه‌ها", "Chick-level light"), b.split(/\s{2,}/)[0])];
    case "relay":
      return [
        climate(t("دما و رطوبت", "Temperature & humidity"), a),
        actuator(
          extra.label,
          extra.icon,
          b === "1",
          b === "1" && extra.target === "ghA.fan1" ? { hours: 0, minutes: 3, seconds: 0 } : undefined,
        ),
      ];
    case "zone": {
      const [, zone, seconds] = a.split(/\s+/);
      return [
        actuator(
          t("شیر ناحیهٔ ", "Zone valve ") + (zone ?? "1"),
          "electric-valve-digital",
          a !== "IDLE",
          seconds ? { hours: 0, minutes: Math.floor(+seconds / 60), seconds: +seconds % 60 } : undefined,
        ),
        flowmeter(t("کنتور آبیاری", "Irrigation meter"), b, c),
      ];
    }
    case "drain": {
      const [input, output] = a.slice(3).split(" → ");
      const [, ph] = b.split(/\s+/);
      return [
        concept(t("هدایت الکتریکی", "Conductivity"), illustration("probe"), "EC", [
          [t("محلول ورودی", "Feed"), input + " mS/cm"],
          [t("زه‌آب", "Drain"), output],
        ]),
        concept(t("حسگر اسیدیته", "Acidity probe"), illustration("probe"), "pH " + ph, []),
      ];
    }
    case "pond":
      return [
        concept(t("حسگر چندکارهٔ آب", "Water quality probe"), illustration("probe"), "O₂ · " + a, [
          [t("دمای آب", "Water temperature"), b],
          ["pH", c],
        ]),
        concept(t("حسگر سطح آب", "Water level sensor"), illustration("level"), d, []),
      ];
    case "air":
      return [
        co2(t("دی‌اکسید کربن", "Carbon dioxide"), Number(a.split(/\s+/)[1])),
        concept(
          t("حسگر آمونیاک", "Ammonia sensor"),
          <strong style={{ fontSize: 48, lineHeight: "110px", color: "#3267cd" }}>NH₃</strong>,
          b.split(/\s+/).slice(1).join(" "),
          [],
        ),
      ];
    case "incubator": {
      const tilt = b.split(" ")[0];
      return [
        climate(t("هوای محفظه", "Chamber climate"), a),
        concept(t("حسگر زاویهٔ سینی", "Tray angle"), illustration("tray", parseFloat(tilt)), tilt, []),
      ];
    }
    case "silo":
      return [
        concept(t("حسگر سطح دان", "Feed silo level"), illustration("silo"), b.split(/\s+/)[1], [
          [t("فاصله تا سطح دان", "Distance"), a],
        ]),
      ];
    case "hive":
      return [concept(title, illustration("hive"), a, [[t("تغییر وزن", "Weight change"), b]])];
    default:
      throw Error("No dedicated device design for " + id);
  }
}
window.renderWidget = (id, values, title, lang, extra) => {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
  const cards = devices(id, values, title, extra);
  const old = Array.from(document.querySelectorAll("main *"), (el) => el.textContent);
  flushSync(() =>
    root.render(
      <NextIntlClientProvider
        locale={lang}
        messages={{ common: lang === "fa" ? fa : en, devices: lang === "fa" ? devicesFa : devicesEn }}
        timeZone="UTC"
      >
        {cards.map((item, i) => (
          <div key={id + i}>{item}</div>
        ))}
      </NextIntlClientProvider>,
    ),
  );
  if (old.length && !matchMedia("(prefers-reduced-motion: reduce)").matches)
    document.querySelectorAll("main *").forEach((el, i) => {
      if (!el.children.length && el.textContent && old[i] !== el.textContent && !el.closest("svg")) {
        el.animate([{ background: "#baf5cb", color: "#04502e" }, { background: "transparent" }], 1000);
      }
    });
  const main = document.querySelector("main");
  main.style.zoom = Math.min(innerWidth / (cards.length * 264), innerHeight / 360);
};
