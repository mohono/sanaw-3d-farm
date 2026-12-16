import { useEffect, useRef } from "react";
import { PerspectiveCamera } from "three";
import { cabinets } from "../smart/topology";
import { RTL, local, t } from "../story/lang";
import { demonstration } from "../story/now";
import { drawTransfer } from "./transfer";
import { cloudSeconds, drawNetwork, ethernetSeconds, networkAt, packetCount } from "./network";
import type { Shot } from "./shot";

// Show receipt at HAT first. Dashboard widgets trail each packet by both
// the Ethernet transfer and the upload, even across the cut into the office.
export function HatTraffic({ time, stream }: { time: number; stream: boolean }) {
  const { readings, count } = networkAt(time - ethernetSeconds - cloudSeconds);
  const hat = packetCount(time);
  const fog = packetCount(time - ethernetSeconds);
  return (
    <section className="hat-traffic signal">
      <header>
        <strong>{stream ? "HAT → Ethernet → Fog PC" : local(cabinets.length + " APs → HAT")}</strong>
        <small>{RTL ? "شبیه‌سازی" : "Simulation"}</small>
      </header>
      <div className="traffic-counts" dir="ltr">
        <span>
          HAT <bdi data-count={hat}>{local(String(hat))}</bdi>
        </span>
        <span>
          Fog PC <bdi data-fog={fog}>{local(String(fog))}</bdi>
        </span>
        <span>
          {RTL ? "داشبورد" : "Dashboard"} <bdi data-delivered={count}>{local(String(count))}</bdi>
        </span>
      </div>
      <div className="packets">
        {readings.map(({ id, value, version, ...channel }) => (
          <div key={id + version} data-channel={id} data-version={version}>
            <span>{t(channel)}</span>
            <bdi dir="ltr">{version ? local(value) : "—"}</bdi>
          </div>
        ))}
      </div>
    </section>
  );
}

// Use the capture lens and aspect so the live links align with the still
// when WebGL is unavailable. The map is drawn with the same clock as 3D.
export function IntroStill({ shot }: { shot: Shot }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const p = shot.pose;
    const camera = new PerspectiveCamera(p[6], 1152 / 810, 0.04, 3000);
    camera.position.fromArray(p);
    camera.lookAt(p[3], p[4], p[5]);
    camera.updateMatrixWorld();
    const map = shot.overlay === "network";
    const current = () => (map ? demonstration.networkTime : demonstration.intro?.time) ?? 0;
    let time = -1;
    function draw() {
      time = current();
      if (map) drawNetwork(canvas, camera, time, true);
      else drawTransfer(canvas, camera, time, true);
    }
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    const timer = setInterval(() => {
      if (time !== current()) draw();
    }, 40);
    return () => {
      clearInterval(timer);
      observer.disconnect();
    };
  }, [shot]);
  return (
    <canvas aria-hidden ref={ref} className={shot.overlay === "network" ? "annotation network-still" : "annotation"} />
  );
}
