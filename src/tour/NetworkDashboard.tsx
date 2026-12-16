import { useEffect, useRef } from "react";
import { PerspectiveCamera } from "three";
import { cabinets } from "../smart/topology";
import { RTL, local, t } from "../story/lang";
import { demonstration } from "../story/now";
import { drawTransfer } from "./transfer";
import { drawNetwork, networkAt } from "./network";
import { Icon } from "./Icon";
import type { Shot } from "./shot";

export function NetworkDashboard({ time }: { time: number }) {
  const { readings, count } = networkAt(time);
  return (
    <section className="network-dashboard signal" aria-label={RTL ? "داشبورد مزرعه" : "Farm dashboard"}>
      <header>
        <strong>
          <Icon name="tower" /> {RTL ? "داشبورد فاگ" : "Fog dashboard"}
        </strong>
        <small>{RTL ? "شبیه‌سازی" : "Simulation"}</small>
      </header>
      <div className="network-stats">
        <span dir="ltr">{local(String(cabinets.length))} APs → HAT → Fog PC</span>
        <span>
          {RTL ? "دریافتی" : "Received"} <bdi data-count={count}>{local(String(count))}</bdi>
        </span>
      </div>
      <div className="network-values">
        {readings.map(({ id, value, version, ...channel }) => (
          <div key={id + version} data-channel={id} data-version={version} data-updated={version > 0}>
            <span>{t(channel)}</span>
            <bdi dir="ltr">{local(value)}</bdi>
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
