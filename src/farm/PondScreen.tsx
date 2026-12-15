import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { local, RTL } from "../story/lang";
import { TOUR } from "../tour/flag";
import { tour } from "../tour/state";
import { pondTime, touringPond } from "./pondClock";
import { pondAt } from "./pondSim";

const title = RTL ? "پرورش ماهی" : "Aquaculture";
const label = RTL ? "شبیه‌سازی" : "Simulation";
const focus = new URLSearchParams(location.search).get("focus") === "aquaculture";

function readings(t: number) {
  const s = pondAt(t);
  return [
    [RTL ? "اکسیژن محلول" : "Dissolved oxygen", local(s.oxygen.toFixed(2)) + " mg/L"],
    [RTL ? "دمای آب" : "Water temperature", local(s.temperature.toFixed(1)) + " °C"],
    ["pH", local(s.ph.toFixed(2))],
    [RTL ? "سطح آب" : "Water level", local(s.level.toFixed(1) + "%")],
    [RTL ? "هواده‌های روشن" : "Aerators running", local(s.resting ? "3 / 4" : "4 / 4")],
    [RTL ? "غذاده خودکار" : "Feeder", RTL ? (s.feeding ? "فعال" : "آماده") : (s.feeding ? "Feeding" : "Idle")],
    [RTL ? "شیر ورودی" : "Inlet valve", RTL ? (s.inlet ? "باز" : "بسته") : (s.inlet ? "Open" : "Closed")],
  ];
}

/** The waterproof display on the pier, readable even in the free camera. */
export function PondScreen({ position }: { position: [number, number, number] }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 512;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, []);
  const last = useRef(NaN);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(({camera}) => {
    const t = Math.floor(pondTime() * 2) / 2;
    if (t === last.current || Math.hypot(camera.position.x - position[0], camera.position.z - position[2]) > 60) return;
    last.current = t;
    const g = texture.image.getContext("2d")!;
    g.fillStyle = "#0a282c";
    g.fillRect(0, 0, 768, 512);
    g.fillStyle = "#116865";
    g.fillRect(0, 0, 768, 78);
    g.font = "bold 36px Vazirmatn, sans-serif";
    g.textAlign = "center";
    g.fillStyle = "white";
    g.fillText(title + "  ·  " + label, 384, 51);
    readings(t).forEach(([name, value], i) => {
      const y = 124 + i * 58;
      g.textAlign = RTL ? "right" : "left";
      g.fillStyle = "#ddf7f0";
      g.font = "32px Vazirmatn, sans-serif";
      g.fillText(name, RTL ? 724 : 44, y);
      g.textAlign = RTL ? "left" : "right";
      g.fillStyle = "#66eec8";
      g.font = "bold 35px Vazirmatn, sans-serif";
      g.fillText(value, RTL ? 44 : 724, y);
    });
    texture.needsUpdate = true;
  });
  return <mesh position={position} name="pond-screen">
    <planeGeometry args={[1.32, 0.88]} />
    <meshBasicMaterial map={texture} toneMapped={false} />
  </mesh>;
}

export function PondReadings() {
  const [time, setTime] = useState<number | null>(null);
  useEffect(() => {
    if (!focus && !TOUR) return;
    const update = () => {
      const active = TOUR ? tour.ready && touringPond() : focus;
      setTime(active ? Math.floor(pondTime() * 2) / 2 : null);
    };
    update();
    const timer = setInterval(update, 150);
    return () => clearInterval(timer);
  }, []);
  if (time === null) return null;
  const phase = time < 6 ? local("1.5 ha") : time < 12 ? (RTL ? "هوادهی" : "Aeration")
    : time < 19 ? (RTL ? "غذادهی" : "Feeding") : time < 26 ? (RTL ? "کیفیت آب" : "Water quality")
    : (RTL ? "آبیاری مستقل" : "Separate irrigation");
  return <aside className="pond-readings" dir={RTL ? "rtl" : "ltr"}>
    <details key={TOUR ? phase : "focus"} open={!TOUR}>
      <summary><strong>{title}</strong> · {TOUR ? phase : local("1.5 ha")}<small>{label}</small></summary>
      <dl>{readings(time).map(([name, value]) => <div key={name}><dt>{name}</dt><dd dir="ltr">{value}</dd></div>)}</dl>
    </details>
  </aside>;
}
