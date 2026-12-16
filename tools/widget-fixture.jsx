// Render the pinned SANAW components with simulated readings. Tour-only
// designs are tracked in the device registry for recording checks.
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
    inputVoltage: { name: t("ولتاژ ورودی", "Voltage") },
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
  irradiance: (
    <>
      <circle cx="60" cy="33" r="13" fill="#ffdd91" stroke="#d49129" />
      <path d="M60 10V4M37 33H30M90 33H83M44 17L39 12M76 17L81 12M44 49L39 54M76 49L81 54M60 54V60" />
      <path d="M34 79a26 16 0 0 1 52 0M22 79h76v9H22z" />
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

function devices(id, frame) {
  const meter = window.channels[id];
  const title = meter[document.documentElement.lang];
  const values = meter.frames[frame];
  const [a, b, c, d] = values;
  const on = t("روشن", "On"),
    off = t("خاموش", "Off");
  const temperature = t("دما", "Temperature");
  const valve = t("شیر ورودی", "Inlet valve");
  const open = t("باز", "Open"),
    closed = t("بسته", "Closed");
  switch (id) {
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
            depths.map(([cm, , kpa], i) => [
              "depthTension" + (i + 1) + "Props",
              field(cm + " cm", kpa, "kPa"),
            ]),
          ),
        ),
      ];
    }
    case "climate":
      return [climate(title, a + " " + b), co2(t("دی‌اکسید کربن", "Carbon dioxide"), parseFloat(c))];
    case "hiveAir":
      return [climate(t("داخل کندو", "Inside hive"), a), climate(t("بیرون کندو", "Outside hive"), b)];
    case "brooder":
      return [
        climate(title, a),
        lux(t("نور در ارتفاع جوجه‌ها", "Chick-level light"), b.split(/\s{2,}/)[0]),
      ];
    case "lights": {
      const [inside, outside] = a.split(" / ");
      return [
        lux(t("نور داخل", "Indoor light"), inside + " klx"),
        lux(t("نور بیرون", "Outdoor light"), outside),
      ];
    }
    case "relay":
      return [
        climate(t("دما و رطوبت", "Temperature & humidity"), a),
        actuator(t("رلهٔ فن", "Fan relay"), "exhaust-fan-digital", b.endsWith("1")),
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
    case "demand":
      return [
        concept(t("تابش‌سنج", "Pyranometer"), illustration("irradiance"), a, []),
        concept(t("حسگر رطوبت بستر", "Substrate moisture"), illustration("moisture"), b.slice(4), [
          [t("کمیت", "Measurement"), t("رطوبت حجمی", "VWC")],
        ]),
      ];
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
    case "inlet":
      return [
        concept(t("هواده‌های فعال", "Active aerators"), illustration("aerator"), a, []),
        actuator(valve, "electric-valve-digital", c === "OPEN"),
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
    case "fan": {
      const stopped = b.startsWith("ALARM");
      return [
        concept(
          t("بازخورد فن شمارهٔ ۱", "Fan 1 feedback"),
          icon("exhaust-fan-digital", stopped ? 0 : 100),
          b.split(/\s{2,}/)[1],
          [
            [t("فرمان", "Command"), a.endsWith("ON") ? on : off],
            [t("وضعیت", "Status"), stopped ? t("توقف فن", "Stalled") : t("در حال کار", "Running")],
          ],
          stopped,
        ),
      ];
    }
    case "motor": {
      const running = c.endsWith("1");
      return [
        concept(
          t("بازخورد پمپ", "Pump feedback"),
          icon("water-pump-digital", running ? 100 : 0),
          running ? t("در حال کار", "Running") : t("بدون بازخورد", "No feedback"),
          [
            [t("فرمان رله", "Relay command"), c.startsWith("R1 1") ? on : off],
            [t("ولتاژ باتری", "Battery"), b],
          ],
          !running,
        ),
      ];
    }
    case "drinker":
      return [
        concept(t("دبی آبخوری", "Drinker flow"), icon("flowmeter-analog", parseFloat(a)), a, [
          [valve, b.endsWith("ON") ? open : closed],
        ]),
      ];
    case "silo":
      return [
        concept(t("حسگر سطح دان", "Feed silo level"), illustration("silo"), b.split(/\s+/)[1], [
          [t("فاصله تا سطح دان", "Distance"), a],
        ]),
      ];
    case "hive":
      return [concept(title, illustration("hive"), a, [[t("تغییر وزن", "Weight change"), b]])];
    case "heater": {
      const heating = a.startsWith("ON");
      return [
        concept(
          t("گرم‌کن کندو", "Hive heater"),
          icon("stand-heater-digital", heating ? 100 : 0),
          heating ? on : off,
          [[temperature, a.split(/\s+/).slice(1).join(" ")]],
        ),
      ];
    }
    case "cold": {
      const active = b.split(/\s+/)[1] === "1";
      return [
        climate(title, a),
        concept(
          t("وضعیت در و کمپرسور", "Door & compressor"),
          illustration(c.endsWith("1") ? "door" : "closedDoor"),
          c.endsWith("1") ? t("در باز است", "Door open") : t("در بسته است", "Door closed"),
          [
            [t("کمپرسور", "Compressor"), active ? on : off],
            [t("بازهٔ بررسی", "Interval"), b.split(/\s+/)[2] + " s"],
          ],
        ),
      ];
    }
    default:
      throw Error("No dedicated device design for " + id);
  }
}
window.renderWidget = (id, frame, lang) => {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
  const cards = devices(id, frame);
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
          <SortableContainer className="flex flex-wrap gap-4" items={cards.map((_, i) => (i ? "b" : "a"))}>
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
