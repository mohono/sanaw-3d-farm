import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { paintOffice } from "./officeScreen";
import { circuit } from "../smart/topology";
import { RTL, local } from "../story/lang";
import { demonstration } from "../story/now";
import { Icon } from "./Icon";
import { introAt, introScenes, source, target, threshold, type IntroFrame } from "./intro";
import { Widget } from "./LiveDemo";
import { NetworkDashboard } from "./NetworkDashboard";
import { SignalTrail } from "./SignalTrail";
import "./intro.css";

const tr = (fa: string, en: string) => (RTL ? fa : en);
const west = tr("غرب گلخانه", "West greenhouse");
const fan = tr("فن", "Fan");
const cloud = tr("ابر", "Cloud");
const dashboard = tr("داشبورد", "Dashboard");
const relay = tr("رله", "Relay");

function route(f: IntroFrame): [string[], number, string] {
  const { time, phase, manual, progress } = f;
  if (time < 29)
    return [
      ["DHT22", "EndDevice", "AccessPoint"],
      time < 15 ? 0 : time < 18 || (time >= 19 && time < 20) ? 1 : 2,
      time < 15
        ? tr("اندازه‌گیری", "Measuring")
        : time < 18
          ? tr("اتصال سیمی", "Wired probe")
          : time < 19
            ? tr("درخواست اکسس‌پوینت", "AccessPoint poll")
            : "RS485",
    ];
  if (time < 65)
    return [["AccessPoint", "HAT", "Fog PC"], time < 54 ? 0 : f.fog ? 2 : 1, f.fog ? "Ethernet · TCP" : "LoRa"];
  if (time < 72)
    return [["Fog PC", cloud, dashboard], time < 67 ? 0 : f.delivered ? 2 : 1, time < 67 ? "MQTT" : "Socket.IO"];
  const path = [dashboard, cloud, "Fog", "HAT", "AP", "ED", relay];
  const feedback = phase === "applied" || phase === "confirmed";
  const nodes = feedback ? path.reverse() : manual ? path : path.slice(2);
  const position = feedback ? progress - 1 : progress;
  return [
    nodes,
    Math.min(nodes.length - 1, Math.max(0, Math.floor(position * nodes.length))),
    feedback
      ? tr("پاسخ رله", "Relay reply")
      : manual
        ? tr("فرمان مدیر", "Operator command")
        : tr("قاعدهٔ فاگ", "Fog rule"),
  ];
}

function Operator({ frame: f }: { frame: IntroFrame }) {
  const click = f.time >= 84 && f.time < 84.4;
  const offset = (1 - f.cursor) * (RTL ? 150 : -150);
  return (
    <div className="operator">
      <strong>
        {tr("کمی بعد", "Later")} · {local(f.reading.stamp)}
      </strong>
      <div className="stop-fan" data-hover={f.cursor === 1 && f.time < 84.4} data-click={click}>
        {tr("خاموش کردن فن", "Stop fan")}
        {f.time < 84.7 && (
          <svg
            viewBox="0 0 24 28"
            aria-hidden="true"
            style={{ transform: "translate(" + offset + "px," + (1 - f.cursor) * -52 + "px)" }}
          >
            <path d="M2 2L21 15L13 16L18 24L13 26L9 18L3 24Z" fill="#112d32" stroke="white" strokeWidth="1.7" />
          </svg>
        )}
      </div>
    </div>
  );
}

function Control({ frame: f }: { frame: IntroFrame }) {
  const { phase, manual, dashboard: value, confirmedOn } = f;
  const changed = f.delivered && (f.time < 72 || phase === "confirmed" || (manual && phase === "ready"));
  const status =
    f.time < 72
      ? f.delivered
        ? tr("به‌روز شد", "Updated")
        : tr("آخرین داده", "Last reading")
      : phase === "ready"
        ? manual
          ? tr("خوانش جدید", "New reading")
          : tr("شرط برقرار است", "Rule matched")
        : phase === "sending"
          ? tr("در حال ارسال", "Sending")
          : phase === "applied"
            ? tr("اجرا شد", "Applied")
            : tr("تأیید شد", "Confirmed");
  return (
    <>
      <div className="arrival" key={value.stamp + phase} data-changed={changed} role="status">
        <strong>{west}</strong>
        <bdi dir="ltr">{local(value.temperature + " °C")}</bdi>
        <span>{status}</span>
      </div>
      <Widget
        design="relay"
        title={west}
        sample={[value.temperature + " °C  " + value.humidity + " %", confirmedOn ? "1" : "0"]}
        extra={{ target, label: fan, icon: "exhaust-fan-digital" }}
      />
      {manual ? (
        <Operator frame={f} />
      ) : (
        <div className="decision">
          <span data-lit={f.triggered}>{tr("قاعدهٔ فاگ", "Fog rule")}</span>
          <bdi dir="ltr" data-lit={f.triggered}>
            {local("> " + threshold + " °C")}
          </bdi>
          <span data-lit={f.on}>
            {fan} · {local("180 s")}
          </span>
          <span data-lit={confirmedOn}>
            {relay} · {confirmedOn ? "ON" : "OFF"}
          </span>
        </div>
      )}
      {(phase === "sending" || phase === "applied") && (
        <SignalTrail
          time={phase === "sending" ? 4.8 + 2.2 * f.progress : 7 + 2 * (f.progress - 1)}
          value={phase === "sending" ? tr("فرمان", "Command") : relay + (f.on ? " ON" : " OFF")}
        />
      )}
    </>
  );
}

export function OfficeStill({ delivered }: { delivered: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const display = document.createElement("canvas");
    display.width = 960;
    display.height = 600;
    paintOffice(display, introAt(delivered ? 69 : 65));
    canvas.getContext("2d")!.drawImage(display, 160, 139, 839, 524);
  }, [delivered]);
  return <canvas className="office-still" ref={ref} width={1152} height={810} aria-hidden />;
}

type Props = {
  setStill: (updated: boolean) => void;
  scene: number;
  ready: boolean;
  arrived: boolean;
  playing: boolean;
  done: () => void;
};
export function Introduction({ setStill, scene, ready, arrived, playing, done }: Props) {
  const { start, seconds, travel } = introScenes[scene];
  const [elapsed, setElapsed] = useState(0);
  const clock = useRef(0);
  const complete = useRef(done);
  complete.current = done;
  useEffect(() => {
    if (!ready || !playing) return;
    let last = performance.now(),
      id: number;
    function tick(now: number) {
      if (!document.hidden) {
        clock.current = Math.min(arrived ? seconds : travel, clock.current + Math.min(0.2, (now - last) / 1000));
        setElapsed(clock.current);
        if (arrived && clock.current >= seconds) {
          complete.current();
          return;
        }
      }
      last = now;
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, ready, arrived, seconds, travel]);

  const f = introAt(start + elapsed);
  const networkTime = Math.max(0, elapsed - travel);
  const [nodes, active, link] = route(f);
  const updated = scene === 5 ? f.delivered : f.speed > 0;
  useLayoutEffect(() => setStill(updated), [updated, setStill]);
  useLayoutEffect(() => {
    demonstration.intro = f;
    demonstration.state = { on: { [target]: f.on }, since: {}, level: {} };
    demonstration.walkthroughSlot = scene === 1 && active === 1 ? circuit(source).slot : 0;
    if (scene === 3) demonstration.networkTime = networkTime;
  });
  useLayoutEffect(
    () => () => {
      demonstration.intro = demonstration.state = demonstration.networkTime = demonstration.walkthroughSlot = undefined;
    },
    [],
  );
  const { temperature, humidity, stamp } = f.reading;
  return (
    <section className="intro" data-scene={scene} data-stage={f.phase} data-relay={f.on} data-reported={f.confirmedOn}>
      <div className="telemetry" data-channel={source}>
        <div className="signal">
          <header>
            <strong>{link}</strong>
            <small>
              {tr("شبیه‌سازی", "Simulation")} · {local(Math.floor(f.time) + " / 90 s")}
            </small>
          </header>
          <div dir="ltr" className="hops">
            {nodes.map((name, i) => (
              <span key={name} data-active={active === i} data-past={i < active}>
                {name === "Fog PC" && <Icon name="tower" />}
                {name}
              </span>
            ))}
          </div>
        </div>
        {scene < 6 && (
          <div className="trace-sample" data-arrived={f.measured}>
            <div>
              <strong>DHT22</strong> · {west}
              <small dir="ltr">{f.measured ? local(stamp) : "—"}</small>
            </div>
            <bdi dir="ltr">{f.measured ? local(temperature + " °C · " + humidity + " %") : "— °C · — %"}</bdi>
          </div>
        )}
        {scene >= 5 && <Control frame={f} />}
        {scene === 4 && f.fog && (
          <div className="local-rule">
            {tr("ارزیابی قاعده در فاگ", "Evaluating on Fog")}{" "}
            <bdi dir="ltr">{local(temperature + " °C > " + threshold + " °C")}</bdi>
          </div>
        )}
        <div className="scene-progress" style={{ width: (100 * elapsed) / seconds + "%" }} />
      </div>
      {scene === 3 && <NetworkDashboard time={networkTime} />}
    </section>
  );
}
