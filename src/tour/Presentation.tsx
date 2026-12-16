import { IntroStill } from "./NetworkDashboard";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEventHandler } from "react";
import { LANG, RTL, local, t } from "../story/lang";
import { stateAt } from "../story/cues";
import { demonstration } from "../story/now";
import { tourLink } from "./flag";
import { chooseFull } from "./lite";
import { introScenes } from "./intro";
import { Introduction } from "./Introduction";
import { LiveDemo } from "./LiveDemo";
import { demos } from "./telemetry";
import { shots, frameId } from "./shots";
import { engineering } from "./engineering";
import { clipsFor, type Clip } from "./media";
import { sections, steps, type Step } from "./scenario";
import registry from "./registry.json";
import { Example } from "./Examples";
import { Icon } from "./Icon";
import "./presentation.css";

const say = (fa: string, en: string) => (RTL ? fa : en);
const number = (n: number) => local(String(n).padStart(2, "0"));
const indexOf = (id: string | null) =>
  Math.max(
    0,
    steps.findIndex((s) => s.id === id),
  );
const units: Record<string, string> = {
  Cel: "°C",
  "1": "",
  "m3/h": "m³/h",
  "W/m2": "W/m²",
  "[degR]": "°",
  "[ppm]": "ppm",
};

function Farmland() {
  return (
    <svg
      className="farmland"
      viewBox="0 0 174 96"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.1"
      aria-hidden="true"
    >
      <circle cx="122" cy="33" r="13" fill="currentColor" fillOpacity=".14" />
      <path d="M12 69Q51 38 101 56Q140 67 178 59M58 48Q95 37 128 52Q148 42 179 40" />
      <path d="M2 91Q90 57 189 68M52 96Q96 71 185 72M90 97Q116 77 179 77M124 97Q140 83 180 82M155 97Q164 88 180 87" />
      <path d="M34 59Q57 55 95 69M21 65Q48 60 77 72M12 72Q33 67 59 76M5 80Q23 73 42 80" />
      <path d="M146 45v-8c0-16 7-16 7 0v7m4-1V30c0-20 8-20 8 0v12M80 34q5-1 8 3 2-5 7-6M68 26q3-1 6 2 1-3 5-4" />
    </svg>
  );
}

function Details({ step, pause }: { step: Step; pause: () => void }) {
  const calculations = engineering(step.id);
  if (!step.devices.length && !calculations.length) return null;
  return (
    <details
      className="technical"
      onToggle={(e) => {
        if (e.currentTarget.open) pause();
      }}
    >
      <summary>
        <Icon name="controls" />
        {say("جزئیات فنی", "Technical details")}
        <Icon name="down" />
      </summary>
      {calculations.map((c) => (
        <section key={c.formula}>
          <strong>{t(c)}</strong>
          <code dir="ltr">{local(c.formula)}</code>
        </section>
      ))}
      {!!step.devices.length && (
        <p>
          {say("نمونهٔ شبیه‌سازی‌شده از ساختار فرمان‌های ساناو", "Simulated examples from SANAW’s command registry")}
        </p>
      )}
      {step.devices.map((id) => {
        const device = registry.find((d) => d.id === id)!;
        return (
          <section key={id}>
            <strong>{id === 109 ? "DS18B20" : t(device.label)}</strong>
            <code dir="ltr">
              cmdStructure {id} · {device.command} ({device.cmdId})
            </code>
            <dl>
              {device.fields.map((field) => (
                <div key={field.name}>
                  <dt title={field.name}>{t(field.label)}</dt>
                  <dd dir="ltr">
                    {field.value === null ? "—" : local(String(field.value))} {units[field.unit] ?? field.unit}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
    </details>
  );
}

function Player({
  clip,
  pause,
  onResume,
  done,
}: {
  clip: Clip;
  pause: () => void;
  onResume: () => void;
  done: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const wasPaused = useRef(false);
  const [failed, setFailed] = useState(false);
  const [reading, setReading] = useState("");
  useLayoutEffect(() => {
    demonstration.state = stateAt(clip.rec.cues, 0);
    const video = ref.current;
    if (video) {
      // Skip the shared menu navigation so the close-up opens on the selected screen.
      if (clip.id === "office-map") video.currentTime = 13;
      if (clip.id === "office-dashboards") video.currentTime = 22;
      demonstration.video = video;
    }
    return () => {
      demonstration.video = undefined;
      demonstration.state = undefined;
    };
  }, [clip.id, clip.rec]);
  const sync = () => {
    if (!ref.current || demonstration.clip !== clip.id) return;
    const state = stateAt(clip.rec.cues, ref.current.currentTime);
    demonstration.state = state;
    setReading(state.reading ?? "");
  };
  if (failed)
    return (
      <p role="status">
        {say("ویدئو در دسترس نیست. نمایش مزرعه ادامه دارد.", "Clip unavailable. The farm tour continues.")}
      </p>
    );
  return (
    <>
      <video
        ref={ref}
        lang={clip.lang}
        controls
        muted
        autoPlay
        playsInline
        src={clip.path + ".mp4"}
        poster={clip.path + ".webp"}
        aria-label={t(clip.title)}
        onTimeUpdate={sync}
        onSeeked={sync}
        onPause={(e) => {
          if (!e.currentTarget.ended && !e.currentTarget.error) {
            wasPaused.current = true;
            pause();
          }
        }}
        onPlay={() => {
          if (wasPaused.current) {
            wasPaused.current = false;
            onResume();
          }
        }}
        onEnded={done}
        onError={() => {
          demonstration.state = undefined;
          setFailed(true);
          done();
        }}
      />
      {reading && (
        <div className="sample">
          {say("خوانش ثبت‌شده", "Recorded reading")} <bdi dir="ltr">{local(reading)}</bdi>
        </div>
      )}
    </>
  );
}

function Contents({ index, go, dismiss }: { index: number; go: (n: number) => void; dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    node.querySelector("[aria-current]")?.scrollIntoView({ block: "center" });
    return () => node.close();
  }, []);
  return (
    <dialog
      className="contents"
      ref={dialog}
      onCancel={dismiss}
      aria-label={say("فهرست تور", "Tour contents")}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div>
        <header>
          <strong>{say("فهرست تور", "Tour contents")}</strong>
          <button onClick={dismiss}>{say("بستن", "Close")} ×</button>
        </header>
        {sections.map((section, i) => (
          <section key={i}>
            <h3>{t(section)}</h3>
            {steps.map(
              (s, n) =>
                s.section === i && (
                  <button key={s.id} aria-current={index === n ? "step" : undefined} onClick={() => go(n)}>
                    <i style={{ background: s.color }} />
                    {number(n + 1)}　{t(s.title)}
                  </button>
                ),
            )}
          </section>
        ))}
      </div>
    </dialog>
  );
}

// In the WebGL fallback keep the last picture visible until the next one decodes.
function Still({ id, title }: { id: string; title: string }) {
  const [previous, setPrevious] = useState(id);
  const folder = import.meta.env.BASE_URL + (RTL ? "tour/" : "tour/en/");
  return (
    <>
      {previous !== id && <img className="still-base" src={folder + previous + ".webp"} alt="" />}
      <img
        className="tour-still"
        key={id}
        src={folder + id + ".webp"}
        alt={title}
        onLoad={(e) => e.currentTarget.classList.add("decoded")}
        onAnimationEnd={() => setPrevious(id)}
      />
    </>
  );
}

type Props = { ready: boolean; illustrated?: boolean; onExit?: MouseEventHandler<HTMLAnchorElement> };
export function Presentation({ illustrated, ready, onExit }: Props) {
  const [index, setIndex] = useState(() => indexOf(new URLSearchParams(location.search).get("at")));
  const [menu, setMenu] = useState(false);
  const [automatic, setAutomatic] = useState(false);
  const [selected, setSelected] = useState(0);
  const [ended, setEnded] = useState(false);
  const [revision, setRevision] = useState(0);
  const [subject, setSubject] = useState(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("at") === "platform") return introScenes.findIndex((s) => s.view === "ethernet");
    const scene = Number(params.get("scene"));
    return index === 0 && Number.isInteger(scene) && scene >= 1 && scene <= shots.overview.length ? scene - 1 : 0;
  });
  const [updated, setUpdated] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [frozen, setFrozen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const step = steps[index],
    last = index === steps.length - 1;
  const intro = step.id === "overview";
  const clips = clipsFor(step, subject);
  const sequence = shots[step.id];
  const shot = sequence[subject];
  // The two fan captures show the stopped and running machine.
  const scene = intro ? introScenes[subject] : undefined;
  const still = scene?.view === "fan" ? introScenes.findIndex((s) => s.view === "fan") + Number(updated) : subject;
  const received = scene?.view === "dashboard" && updated;
  const flow = scene?.view === "dashboard" && scene.recording === "flow";
  const demo = demos[step.id + "/" + subject];
  const activeTopic = step.topics.findIndex((item) => item.number === shot.topic);
  const clip = clips.at(selected);
  const [arrived, setArrived] = useState(false);
  const showing = illustrated || (ready && arrived);
  const pause = () => {
    setAutomatic(false);
    setPlaying(false);
    setFrozen(true);
  };
  function chooseClip(n: number) {
    setFrozen(false);
    setAutomatic(false);
    setPlaying(false);
    setEnded(false);
    if (n === selected) {
      const video = panel.current?.querySelector("video");
      if (video) {
        video.currentTime = 0;
        void video.play().catch(() => setEnded(true));
      }
    } else setSelected(n);
  }

  function focus(n: number, run = false) {
    setFrozen(false);
    setPlaying(run || intro);
    if (!run) setAutomatic(false);
    setSubject(n);
    setSelected(0);
    setArrived(false);
    setEnded(false);
  }

  function go(n: number, auto = false, view = 0) {
    if (n < 0 || n >= steps.length) return;
    setMenu(false);
    setAutomatic(auto);
    focus(view, true);
    setIndex(n);
    setRevision((r) => r + 1);
  }

  useLayoutEffect(() => {
    demonstration.step = step.id;
    demonstration.subject = subject;
    demonstration.shot = shot;
    demonstration.clip = clip?.id ?? "";
    demonstration.arrive = illustrated ? undefined : () => setArrived(true);
    const url = new URL(location.href);
    url.searchParams.set("at", step.id);
    if (intro && subject) url.searchParams.set("scene", String(subject + 1));
    else url.searchParams.delete("scene");
    history.replaceState(null, "", url);
    return () => {
      demonstration.step = "";
      demonstration.shot = undefined;
      demonstration.clip = "";
      demonstration.arrive = undefined;
    };
  }, [step, subject, clip?.id, revision, illustrated]);
  useLayoutEffect(() => {
    demonstration.paused = frozen;
    return () => {
      demonstration.paused = false;
    };
  }, [frozen]);

  useEffect(() => {
    if (import.meta.env.DEV)
      Object.assign(window, {
        __tour: { go: (id: string, view = 0) => go(indexOf(id), false, view), hold: () => setPlaying(false), shots },
      });
    function key(e: KeyboardEvent) {
      if (
        menu ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target instanceof HTMLVideoElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      if (e.key === (RTL ? "ArrowLeft" : "ArrowRight") || e.key === "PageDown") go(index + 1);
      else if (e.key === (RTL ? "ArrowRight" : "ArrowLeft") || e.key === "PageUp") go(index - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(steps.length - 1);
      else if (e.key === "Escape") stop();
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [menu, index]);

  function advance() {
    if (subject + 1 < sequence.length) focus(subject + 1, true);
    else if (automatic && !last) go(index + 1, true);
    else {
      setPlaying(false);
      setAutomatic(false);
    }
  }

  // Play the subjects once in manual mode. Only autoplay crosses a step boundary.
  const elapsed = useRef(0);
  useLayoutEffect(() => {
    elapsed.current = 0;
  }, [revision, subject, selected]);
  useEffect(() => {
    if (intro || !showing || !playing) return;
    const topic = step.topics[activeTopic];
    const visits = sequence.filter((s) => s.topic === shot.topic).length;
    const read = t(topic.detail).split(/\s+/).length / 2.4 + 2;
    const duration = Math.max(shot.seconds ?? 7, automatic ? read / visits : 0);
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      elapsed.current += 0.25;
      if (clip && !ended && elapsed.current < clip.rec.duration + 2) return;
      if (demo && !ended) return;
      if (elapsed.current < duration) return;
      advance();
    }, 250);
    return () => clearInterval(timer);
  }, [
    playing,
    automatic,
    showing,
    index,
    step,
    clip?.id,
    ended,
    last,
    revision,
    activeTopic,
    sequence,
    shot,
    subject,
    selected,
  ]);

  useEffect(() => {
    if (!panel.current) return;
    panel.current.scrollTop = 0;
  }, [subject, activeTopic, index, revision]);

  function resume(auto: boolean) {
    setPlaying(true);
    setFrozen(false);
    setAutomatic(auto);
    const video = panel.current?.querySelector("video");
    if (video?.paused && !video.ended) void video.play().catch(() => setEnded(true));
  }
  function stop() {
    pause();
    panel.current?.querySelector("video")?.pause();
  }
  const finished = !playing && !frozen && (!demo || ended) && subject + 1 === sequence.length;
  const running = playing || (!frozen && !!demo && !ended);
  const control = running ? say("مکث", "Pause") : finished ? say("پخش دوباره", "Replay") : say("ادامه", "Resume");

  function topicCard(i: number) {
    const item = step.topics[i];
    const current = i === activeTopic;
    return (
      <article key={item.number} data-topic={i} className={current ? "speaking" : undefined}>
        <h2>
          <button
            className="topic-link"
            aria-current={current ? "true" : undefined}
            title={current ? say("تکرار این موضوع", "Replay this topic") : t(item.title)}
            onClick={() => {
              focus(sequence.findIndex((s) => s.topic === item.number));
              setRevision((r) => r + 1);
            }}
          >
            <span>{number(i + 1)}</span>
            {t(item.title)}
            <Icon name={current ? "replay" : "focus"} />
          </button>
        </h2>
        {current && <p>{local(t(item.detail))}</p>}
      </article>
    );
  }

  return (
    <>
      <div
        className="vista"
        data-step={step.id}
        data-subject={subject}
        data-moving={!showing}
        data-cable={illustrated && (scene?.view === "ethernet" || scene?.view === "stream")}
        data-cut={scene?.travel === 0 && shot.pose !== sequence[subject - 1]?.pose}
      >
        {illustrated && <Still id={frameId(step.id, still) + (received ? "-received" : "")} title={t(shot)} />}
        {illustrated && scene && scene.view !== "dashboard" && scene.view !== "fan" && <IntroStill shot={shot} />}
        {!illustrated && (
          <>
            <canvas className="annotation" hidden aria-hidden />
            <div className="device-pin" hidden />
          </>
        )}
        {received && (
          <div
            className={flow ? "climate-detail flow-detail" : "climate-detail"}
            aria-hidden="true"
            style={{
              backgroundImage:
                "url(" +
                import.meta.env.BASE_URL +
                "platform/rec/" +
                LANG +
                "/light/" +
                (flow ? "flow" : "monitor") +
                "-received.webp)",
            }}
          />
        )}
        <div className="signature" dir="ltr">
          <img src={import.meta.env.BASE_URL + "logo.svg"} alt="" width="34" height="17" /> SANAW
        </div>
        {illustrated && new URLSearchParams(location.search).get("lite") === "1" && (
          <button className="full-scene" onClick={chooseFull}>
            {say("نمای سه‌بعدی", "Open 3D")}
          </button>
        )}
        <div className="subjects">
          <button
            aria-label={control}
            title={control}
            onClick={() => (running ? stop() : finished ? go(index) : resume(false))}
          >
            {running ? "Ⅱ" : finished ? "↻" : "▶"}
          </button>
          <select
            aria-label={intro ? say("انتخاب صحنه", "Introduction scene") : say("نمای سه‌بعدی", "Camera subject")}
            value={subject}
            onChange={(e) => {
              focus(+e.target.value);
              setRevision((r) => r + 1);
            }}
          >
            {sequence.map((item, i) => (
              <option key={i} value={i}>
                {number(i + 1)}　{t(item)}
              </option>
            ))}
          </select>
          <span dir="ltr">
            {number(subject + 1)} / {number(sequence.length)}
          </span>
          {!finished && (
            <button aria-label={say("تکرار نماها", "Replay views")} onClick={() => go(index)}>
              ↻
            </button>
          )}
        </div>
      </div>
      <aside className="guide" style={{ "--accent": step.color } as CSSProperties}>
        <header className="guide-tools">
          <button
            onClick={() => {
              stop();
              setMenu(true);
            }}
          >
            <Icon name="menu" />
            {say("فهرست تور", "Contents")}
          </button>
          <span dir="ltr">
            <b>{number(index + 1)}</b> / {number(steps.length)}
          </span>
          <a href={tourLink(false)} onClick={onExit}>
            {say("خروج از تور", "Exit Tour")}
            <Icon name="close" />
          </a>
        </header>
        <progress value={index + 1} max={steps.length} aria-label={say("پیشرفت تور", "Tour progress")} />
        <div className={"guide-body" + (demo || intro ? " has-device" : "")} key={revision} ref={panel}>
          <section className="explanation" aria-labelledby="step-title">
            <div className="heading">
              <div className="section-name">
                <i />
                {t(sections[step.section])}
                {step.topics[activeTopic].integration && (
                  <small>{say("با تجهیزات تکمیلی", "Optional integration")}</small>
                )}
              </div>
              <h1 id="step-title" aria-live="polite">
                {t(step.title)}
              </h1>
              <Farmland />
            </div>
            {!demo && !intro && topicCard(activeTopic)}
          </section>
          {intro && (
            <Introduction
              setStill={setUpdated}
              key={subject}
              scene={subject}
              ready={ready || !!illustrated}
              arrived={!!showing}
              playing={playing && !frozen}
              done={advance}
            />
          )}
          {demo && (
            <LiveDemo
              key={step.id + subject}
              demo={demo}
              ready={!!showing}
              frozen={frozen}
              done={() => setEnded(true)}
              retry={() => {
                setPlaying(false);
                setAutomatic(false);
                setFrozen(false);
                setEnded(false);
              }}
            />
          )}
          {!intro && !clip && !demo && <Example step={step.id} topic={shot.topic} />}
          {clip && (
            <section className="demo" data-channel={clip.id}>
              <div className="demo-title">
                <strong>
                  <Icon name="grid" />
                  {say("داشبورد ساناو", "SANAW dashboard")}
                </strong>
                {clips.length === 1 ? (
                  <span>{t(clip.title)}</span>
                ) : (
                  <select
                    aria-label={say("انتخاب نمایش", "Choose demo")}
                    value={selected}
                    onChange={(e) => chooseClip(+e.target.value)}
                  >
                    {clips.map((item, i) => (
                      <option key={item.path} value={i}>
                        {t(item.title)}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  disabled={!showing}
                  aria-label={say("تمام صفحه", "Fullscreen")}
                  onClick={() => {
                    const video = panel.current?.querySelector("video");
                    if (video?.requestFullscreen) void video.requestFullscreen().catch(() => {});
                  }}
                >
                  <Icon name="expand" />
                </button>
              </div>
              {showing ? (
                <Player
                  key={subject + "-" + clip.path}
                  clip={clip}
                  done={() => setEnded(true)}
                  pause={pause}
                  onResume={() => {
                    if (frozen) {
                      setFrozen(false);
                      setPlaying(true);
                    }
                  }}
                />
              ) : (
                <img src={clip.path + ".webp"} alt={t(clip.title)} />
              )}
            </section>
          )}
          {(demo || intro) && topicCard(activeTopic)}
          {step.topics.length > 1 && (
            <div className="topic-stack">{step.topics.map((_, i) => i !== activeTopic && topicCard(i))}</div>
          )}

          <Details step={step} pause={stop} />
        </div>
        <footer>
          <div className="playback">
            <button aria-pressed={automatic} onClick={() => (automatic ? stop() : resume(true))}>
              <Icon name={automatic ? "pause" : "play"} />
              {automatic ? say("مکث", "Pause") : say("پخش خودکار", "Autoplay")}
            </button>
            <button onClick={() => go(0)}>
              <Icon name="replay" />
              {say("از ابتدا", "Restart")}
            </button>
          </div>
          <div className="directions">
            <button disabled={!index} onClick={() => go(index - 1)}>
              <Icon name={RTL ? "next" : "back"} />
              {say("قبلی", "Back")}
            </button>
            {last ? (
              <a href={tourLink(false)} onClick={onExit}>
                {say("پایان تور", "Finish Tour")}
              </a>
            ) : (
              <button onClick={() => go(index + 1)}>
                {say("بعدی", "Next")}
                <Icon name={RTL ? "back" : "next"} />
              </button>
            )}
          </div>
        </footer>
      </aside>
      {menu && <Contents index={index} go={go} dismiss={() => setMenu(false)} />}
    </>
  );
}
