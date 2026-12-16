import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { circuit } from "../smart/topology";
import { RTL, local } from "../story/lang";
import { demonstration } from "../story/now";
import { introAt, introScenes, target, threshold, type IntroFrame } from "./intro";
import { Widget } from "./LiveDemo";
import { HatTraffic } from "./NetworkDashboard";
import { SignalTrail } from "./SignalTrail";
import "./intro.css";

const tr = (fa: string, en: string) => (RTL ? fa : en);
const west = tr("گلخانهٔ الف · غرب", "Greenhouse A · West");
const fan = tr("فن مرحلهٔ ۳", "Fan stage 3");
const cloud = tr("ابر", "Cloud");
const dashboard = tr("داشبورد", "Dashboard");
const relay = tr("رله", "Relay");

const water = tr("خط اصلی آب", "Main water line");
const meter = tr("دبی‌سنج", "Flow meter");
const pump = tr("ایستگاه پمپاژ", "Pumping station");
// Allocate space for the longer board names and move the dot from centre to centre.
const widths = [13, 18, 19, 10, 12, 12, 16];
const centres = widths.map((w, i) => widths.slice(0, i).reduce((sum, n) => sum + n, 0) + w / 2);
function route(f: IntroFrame): [string[], number, string] {
  const { phase, manual, progress } = f;
  if (f.view !== "fan") {
    const labels = {
      sensor: !f.measured
        ? f.flow
          ? tr("اندازه‌گیری دبی آب", "Measuring water flow")
          : tr("اندازه‌گیری دما و رطوبت", "Measuring air temperature and humidity")
        : f.transit
          ? tr("ارسال با کابل به برد", "Cable to EndDevice")
          : tr("خوانش حسگر", "Sensor reading"),
      endDevice: f.transit
        ? "EndDevice → RS485 → AccessPoint"
        : tr("دریافت در برد EndDevice", "EndDevice received the reading"),
      accessPoint: f.transit
        ? "AccessPoint → LoRa → HAT"
        : tr("دریافت در اکسس‌پوینت", "AccessPoint received the reading"),
      hat: f.transit ? "HAT → Ethernet → Fog PC" : tr("دریافت در هت", "Received by HAT"),
      fog: f.transit ? "Fog PC → MQTT → " + cloud : tr("ثبت داده در فاگ", "Recorded by Fog PC"),
      cloud: tr("دریافت در ابر ساناو", "SANAW cloud received the reading"),
      dashboard: tr("به‌روزرسانی داشبورد ساناو", "SANAW dashboard updated"),
    };
    return [
      [f.flow ? tr("دبی‌سنج", "Flow") : "DHT22", "EndDevice", "AccessPoint", "HAT", "Fog PC", cloud, dashboard],
      f.index,
      labels[f.hop],
    ];
  }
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
  const { phase, manual, confirmedOn } = f;
  const changed = f.view !== "fan" || phase === "confirmed" || (manual && phase === "ready");
  const status =
    f.view !== "fan"
      ? tr("به‌روز شد", "Updated")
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
      <div className="arrival" key={f.stamp + phase} data-changed={changed} role="status">
        <strong>{f.flow ? water : west}</strong>
        <bdi dir="ltr">{local(f.value)}</bdi>
        <span>{status}</span>
      </div>
      {f.view !== "fan" ? (
        <div className="trace-sample">
          <strong>{tr("زمان اندازه‌گیری حسگر", "Sample time")}</strong>
          <time dir="ltr">{local(f.stamp)}</time>
        </div>
      ) : (
        <Widget
          design="relay"
          title={west}
          sample={[f.reading.temperature + " °C  " + f.reading.humidity + " %", confirmedOn ? "1" : "0"]}
          extra={{ target, label: fan, icon: "exhaust-fan-digital" }}
        />
      )}
      {f.view === "fan" &&
        (manual ? (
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
        ))}
      {(phase === "sending" || phase === "applied") && (
        <SignalTrail
          time={phase === "sending" ? 4.8 + 2.2 * f.progress : 7 + 2 * (f.progress - 1)}
          value={phase === "sending" ? tr("فرمان", "Command") : relay + (f.on ? " ON" : " OFF")}
        />
      )}
    </>
  );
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
        clock.current = Math.min(
          arrived ? seconds : travel,
          clock.current + Math.max(0, Math.min(0.2, (now - last) / 1000)),
        );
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
  const [nodes, active, link] = route(f);
  const updated = f.view === "dashboard" ? f.delivered : f.speed > 0;
  useLayoutEffect(() => setStill(updated), [updated, setStill]);
  useLayoutEffect(() => {
    demonstration.intro = f;
    demonstration.state = { on: { "ghA.fan1": true, "ghA.fan2": true, [target]: f.on }, since: {}, level: {} };
    demonstration.walkthroughSlot = f.hop === "accessPoint" ? 0 : circuit(f.channel).slot;
    demonstration.networkTime = f.network ? f.networkTime : undefined;
  });
  useLayoutEffect(
    () => () => {
      demonstration.intro = demonstration.state = demonstration.networkTime = demonstration.walkthroughSlot = undefined;
    },
    [],
  );
  const centre = centres[f.index];
  const position = centre + f.transit * ((centres[f.index + 1] ?? centre) - centre);
  const tracking = !f.network && f.view !== "fan";
  return (
    <section
      className="intro"
      data-hop={tracking ? f.hop : undefined}
      data-view={f.view}
      data-scene={scene}
      data-stage={f.phase}
      data-relay={f.on}
      data-reported={f.confirmedOn}
    >
      <div className="telemetry" data-channel={f.network ? "farm" : f.channel}>
        {f.network ? (
          <HatTraffic time={f.networkTime} stream={f.view === "stream"} />
        ) : (
          <>
            <div className="signal">
              <header>
                <strong dir="auto">{link}</strong>
                <small>
                  {tr("شبیه‌سازی", "Simulation")} · {local(Math.floor(f.time) + " / 90 s")}
                </small>
              </header>
              <div dir="ltr" className={tracking ? "hops sample-route" : "hops"}>
                {nodes.map((name, i) => (
                  <span
                    key={name}
                    style={tracking ? { flex: widths[i] } : undefined}
                    data-active={active === i}
                    data-past={i < active}
                  >
                    {name}
                  </span>
                ))}
              </div>
              {tracking && (
                <div
                  dir="ltr"
                  className="sample-track"
                  aria-hidden
                  style={{ marginLeft: centres[0] + "%", marginRight: 100 - centres[6] + "%" }}
                >
                  <i style={{ width: (100 * (position - centres[0])) / (centres[6] - centres[0]) + "%" }} />
                </div>
              )}
            </div>
            {!f.delivered && (
              <div className="trace-sample" data-arrived={f.measured}>
                <div>
                  <strong>{f.flow ? meter : "DHT22"}</strong> · {f.flow ? pump : west}
                  <small dir="ltr">{f.measured ? local(f.stamp) : "—"}</small>
                </div>
                <bdi dir="ltr">{f.measured ? local(f.value) : f.flow ? "— m³/h" : "— °C · — %"}</bdi>
              </div>
            )}
            {f.delivered && <Control frame={f} />}
          </>
        )}
        <div className="scene-progress" style={{ width: (100 * elapsed) / seconds + "%" }} />
      </div>
    </section>
  );
}
