import { widgetReading } from "../story/now";
import { instruments } from "../tour/instruments";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { local, RTL } from "../story/lang";
import { pondTime } from "./pondClock";


const title = RTL ? "پرورش ماهی" : "Aquaculture";
const label = RTL ? "شبیه‌سازی" : "Simulation";
const focus = new URLSearchParams(location.search).get("focus") === "aquaculture";

function readings(t: number) {
  const [aerators,feeder,inlet] = widgetReading("inlet") ?? instruments.inlet.read(t);
  const [oxygen,temperature,ph,level] = widgetReading("pond") ?? instruments.pond.read(t);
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
  const last = useRef<number | string[]>(NaN);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(({camera}) => {
    const t = Math.floor(pondTime() * 2) / 2;
    const tick = widgetReading("pond") ?? t;
    if (tick === last.current || Math.hypot(camera.position.x - position[0], camera.position.z - position[2]) > 60) return;
    last.current = tick;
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
