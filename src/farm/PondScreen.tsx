import { instruments } from "../tour/instruments";
import { useEffect, useState } from "react";
import { local, RTL } from "../story/lang";
import { pondTime } from "./pondClock";


const title = RTL ? "پرورش ماهی" : "Aquaculture";
const label = RTL ? "شبیه‌سازی" : "Simulation";
const focus = new URLSearchParams(location.search).get("focus") === "aquaculture";

function readings(t: number) {
  const [aerators,feeder,inlet] = instruments.inlet.read(t);
  const [oxygen,temperature,ph,level] = instruments.pond.read(t);
  return [
    [RTL ? "اکسیژن محلول" : "Dissolved oxygen", local(oxygen)],
    [RTL ? "دمای آب" : "Water temperature", local(temperature)],
    ["pH", local(ph)],
    [RTL ? "سطح آب" : "Water level", local(level)],
    [RTL ? "هواده‌های روشن" : "Aerators running", local(aerators)],
    [RTL ? "غذاده خودکار" : "Feeder", RTL ? (feeder === "FEED" ? "فعال" : "آماده") : (feeder === "FEED" ? "Feeding" : "Idle")],
    [RTL ? "شیر ورودی" : "Inlet valve", RTL ? (inlet === "OPEN" ? "باز" : "بسته") : (inlet === "OPEN" ? "Open" : "Closed")],
  ];
}

export function PondReadings() {
  const [time, setTime] = useState<number | null>(null);
  useEffect(() => {
    if (!focus) return;
    const update = () => {
      setTime(Math.floor(pondTime() * 2) / 2);
    };
    update();
    const timer = setInterval(update, 150);
    return () => clearInterval(timer);
  }, []);
  if (time === null) return null;
  return <aside className="pond-readings" dir={RTL ? "rtl" : "ltr"}>
    <details open>
      <summary><strong>{title}</strong> · {local("1.5 ha")}<small>{label}</small></summary>
      <dl>{readings(time).map(([name, value]) => <div key={name}><dt>{name}</dt><dd dir="ltr">{value}</dd></div>)}</dl>
    </details>
  </aside>;
}
