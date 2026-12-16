import { Icon } from "./Icon";
import { SignalTrail } from "./SignalTrail";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LANG, local, RTL, t } from "../story/lang";
import { demonstration } from "../story/now";
import { circuit } from "../smart/topology";
import { duration, evaluate, type demos } from "./telemetry";

const tr = (fa: string, en: string) => (RTL ? fa : en);
const stages = [
  tr("اندازه‌گیری", "Measuring"),
  tr("خواندن داده", "Reading"),
  tr("ارسال", "Sending"),
  tr("دریافت", "Receiving"),
  tr("به‌روز شد", "Updated"),
  tr("ارسال فرمان", "Sending command"),
  tr("بازخورد", "Returning state"),
  tr("تأیید شد", "Confirmed"),
  tr("بدون فرمان", "No command"),
];
function Route({
  source,
  phase,
  time = 0,
  optional = false,
  reading,
}: {
  source: string;
  phase: number;
  time?: number;
  optional?: boolean;
  reading?: string;
}) {
  const { cab, structure } = circuit(source);
  const reverse = phase === 5;
  let index = phase;
  if (phase === 1 && time > 1.5) index = 2;
  if (phase === 2) index = 3;
  if (phase >= 3) index = 4;
  if (reverse) index = 4 - Math.floor(((time - 4.8) * 5) / 2.2);
  if (phase === 6) index = Math.floor((time - 7) * 2.5);
  return (
    <div className="signal" data-reverse={reverse}>
      <header>
        <strong>{t(cab)}</strong>
        {reading && <bdi dir="ltr">{local(reading)}</bdi>}
        <small>{optional ? tr("تجهیزات تکمیلی", "Optional integration") : tr("شبیه‌سازی", "Simulation")}</small>
      </header>
      <div dir="ltr" className="wire">
        {[tr("تجهیز", "Field"), structure === null ? "I/O" : "ED " + structure, "AP", "HAT", "Fog PC"].map(
          (item, i) => (
            <span key={i} data-active={index === i} data-past={reverse ? index < i : index > i}>
              {i > 0 && (
                <small>
                  {["", "", "RS485", "LoRa", "LAN"][i]}
                  {reverse ? " ‹" : " ›"}
                </small>
              )}
              {i === 4 && <Icon name="tower" />}
              {item}
            </span>
          ),
        )}
      </div>
    </div>
  );
}
type Props = { demo: (typeof demos)[string]; ready: boolean; frozen: boolean; done: () => void; retry: () => void };
type Frame = Window & {
  renderWidget?: (id: string, values: string[], title: string, lang: string, extra: unknown) => void;
};
export function Widget({
  design,
  sample,
  title,
  extra,
  onReady,
}: {
  design: string;
  sample: string[];
  title: string;
  extra: unknown;
  onReady?: (ready: boolean) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, load] = useState(false),
    [error, fail] = useState(false);
  useEffect(() => onReady?.(loaded || error), [loaded, error, onReady]);
  const values = JSON.stringify([sample, extra]);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!loaded || !el) return;
    const display = () => {
      const renderer = (el.contentWindow as Frame)?.renderWidget;
      if (!renderer) {
        fail(true);
        return;
      }
      renderer(design, sample, title, LANG, extra);
    };
    display();
    const obs = new ResizeObserver(display);
    obs.observe(el);
    return () => obs.disconnect();
  }, [loaded, design, title, values, error]);
  return (
    <>
      {!error ? (
        <iframe
          className="live-widget"
          title={title}
          ref={frame}
          src={import.meta.env.BASE_URL + "platform/renderer/index.html"}
          onLoad={() => load(true)}
          onError={() => fail(true)}
        />
      ) : (
        <p>{local(sample.join(" · "))}</p>
      )}
    </>
  );
}
export function LiveDemo({ demo: d, ready, frozen, done, retry }: Props) {
  const [loaded, load] = useState(false);
  const [ticks, tick] = useState(0),
    [alternate, change] = useState(false);
  const time = ticks / 10;
  const result = evaluate(d, time, alternate);
  const { event, state, reading, design, extra, sample, received, reported, fault, pass, cooled } = result;
  const { phase, active } = event;
  const r = d.rule;
  const finished = time >= duration(d);
  const hasFlow = result.irrigating && time >= 11;
  const complete = useRef(done);
  complete.current = done;
  useLayoutEffect(() => {
    demonstration.event = event;
    demonstration.state = state;
    return () => {
      demonstration.event = undefined;
      demonstration.state = undefined;
    };
  }, [d, time, alternate]);
  useEffect(() => {
    if (!ready || frozen || !loaded) return;
    if (finished) {
      complete.current();
      return;
    }
    const timer = setInterval(() => {
      if (!document.hidden) tick((n) => n + 1);
    }, 100);
    return () => clearInterval(timer);
  }, [ready, frozen, finished, loaded]);
  function replay(other: boolean) {
    retry();
    change(other);
    tick(0);
  }
  const status = hasFlow
    ? tr("جریان برقرار شد", "Flow detected")
    : fault
      ? tr("بدون بازخورد", "No motor feedback")
      : cooled
        ? tr("خوانش بعدی", "Next reading")
        : received && d.alert && parseFloat(reading) > d.alert
          ? tr("هشدار", "Alert")
          : stages[phase];
  const changed = hasFlow ? "flow" : cooled ? "next" : reported ? "feedback" : received ? "received" : "initial";
  return (
    <section className="telemetry" data-channel={d.source} data-phase={phase} data-fault={fault}>
      {ready && ((time >= 0.8 && time < 3.5) || phase === 5 || phase === 6) && (
        <SignalTrail
          key={phase === 5 ? "command" : phase === 6 ? "feedback" : "measurement"}
          time={time}
          value={event.value}
        />
      )}
      <Route source={active} phase={phase} time={time} optional={d.optional} />
      <div className="arrival" key={changed} data-changed={received} role="status">
        <strong>{d.title}</strong>
        <bdi dir="ltr">{local(reading)}</bdi>
        <span>{status}</span>
      </div>
      <Widget design={design} title={d.title} sample={sample} extra={extra} onReady={load} />
      {r && (
        <div className="decision" aria-live="polite">
          <span data-lit={received}>{tr("داده", "Reading")}</span>
          <bdi dir="ltr" data-lit={phase >= 5}>
            {local((r.below ? "< " : "> ") + r.threshold + " " + d.unit)}
          </bdi>
          <span data-lit={!!pass && phase >= 5}>{phase === 8 ? stages[8] : r.label}</span>
          <span data-lit={reported}>
            {fault
              ? tr("خطا", "Fault")
              : reported
                ? stages[7]
                : phase === 8
                  ? tr("پایان", "End")
                  : tr("بازخورد", "Feedback")}
          </span>
        </div>
      )}
      <div className="try">
        {r && (
          <button disabled={!ready} onClick={() => replay(!alternate)}>
            {tr("آزمایش با", "Try")} <bdi dir="ltr">{local((alternate ? d.sample : d.initial) + " " + d.unit)}</bdi>
          </button>
        )}
        <button disabled={!ready} onClick={() => replay(false)}>
          ↻ {tr("تکرار", "Replay")}
        </button>
      </div>
    </section>
  );
}
