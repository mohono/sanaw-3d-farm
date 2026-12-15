import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEventHandler } from "react";
import { RTL, local, t } from "../story/lang";
import { stateAt } from "../story/cues";
import { demonstration } from "../story/now";
import { tourLink } from "./flag";
import { chooseFull } from "./lite";
import { Architecture } from "./Illustration";
import { shots, frameId } from "./shots";
import { engineering } from "./engineering";
import { clipsFor, type Clip } from "./media";
import { sections, steps, type Step } from "./scenario";
import registry from "./registry.json";
import "./presentation.css";

const say = (fa: string, en: string) => RTL ? fa : en;
const number = (n: number) => local(String(n).padStart(2, "0"));
const indexOf = (id: string | null) => Math.max(0, steps.findIndex(s => s.id === id));
const units: Record<string,string> = { Cel:"°C", "1":"", "m3/h":"m³/h", "W/m2":"W/m²", "[degR]":"°", "[ppm]":"ppm" };

function Details({ step, pause }: { step: Step; pause: () => void }) {
  const calculations = engineering(step.id);
  if (!step.devices.length && !calculations.length) return null;
  return <details className="technical" onToggle={e => { if (e.currentTarget.open) pause(); }}>
    <summary>{say("جزئیات فنی", "Technical details")}</summary>
    {calculations.map(c => <section key={c.formula}><strong>{t(c)}</strong><code dir="ltr">{local(c.formula)}</code></section>)}
    {!!step.devices.length && <p>{say("نمونهٔ شبیه‌سازی‌شده از ساختار فرمان‌های ساناو", "Simulated examples from SANAW’s command registry")}</p>}
    {step.devices.map(id => {
      const device = registry.find(d => d.id === id)!;
      return <section key={id}>
        <strong>{id === 109 ? "DS18B20" : id === 87 ? say("توسعه‌دهنده", "Extender") : t(device.label)}</strong>
        <code dir="ltr">cmdStructure {id} · {device.command} ({device.cmdId})</code>
        <dl>{device.fields.map(field => <div key={field.name}>
          <dt title={field.name}>{t(field.label)}</dt>
          <dd dir="ltr">{field.value === null ? "—" : local(String(field.value))} {units[field.unit] ?? field.unit}</dd>
        </div>)}</dl>
      </section>;
    })}
  </details>;
}

function Player({ clip, pause, onResume, done }: { clip: Clip; pause: () => void; onResume: () => void; done: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const wasPaused = useRef(false);
  const [failed, setFailed] = useState(false);
  const [reading, setReading] = useState("");
  useLayoutEffect(() => {
    demonstration.state = stateAt(clip.rec.cues, 0);
    return () => {
      demonstration.state = undefined;
    };
  }, [clip.id,clip.rec]);
  const sync = () => {
    if (!ref.current || demonstration.clip !== clip.id) return;
    const state = stateAt(clip.rec.cues, ref.current.currentTime);
    demonstration.state = state;
    setReading(state.reading ?? "");
  };
  if (failed) return <p role="status">{say("ویدئو در دسترس نیست. نمایش مزرعه ادامه دارد.", "Clip unavailable. The farm tour continues.")}</p>;
  return <>
    <video ref={ref} lang={clip.lang} controls muted autoPlay playsInline src={clip.path+".mp4"} poster={clip.path+".webp"}
      aria-label={t(clip.title)} onTimeUpdate={sync} onSeeked={sync}
      onPause={e => { if (!e.currentTarget.ended && !e.currentTarget.error) { wasPaused.current = true; pause(); } }}
      onPlay={() => { if (wasPaused.current) { wasPaused.current = false; onResume(); } }}
      onEnded={done} onError={() => { demonstration.state = undefined; setFailed(true); done(); }} />
    {reading && <div className="sample">{say("خوانش ثبت‌شده", "Recorded reading")} <bdi dir="ltr">{local(reading)}</bdi></div>}
  </>;
}

function Contents({ index, go, dismiss }: { index: number; go: (n: number) => void; dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    node.querySelector("[aria-current]")?.scrollIntoView({block:"center"});
    return () => node.close();
  }, []);
  return <dialog className="contents" ref={dialog} onCancel={dismiss} aria-label={say("فهرست تور","Tour contents")}
    onClick={e => { if (e.target === e.currentTarget) dismiss(); }}>
    <div>
      <header><strong>{say("فهرست تور","Tour contents")}</strong><button onClick={dismiss}>{say("بستن","Close")} ×</button></header>
      {sections.map((section,i) => <section key={i}>
        <h3>{t(section)}</h3>
        {steps.map((s,n) => s.section === i && <button key={s.id} aria-current={index === n ? "step" : undefined} onClick={() => go(n)}>
          <i style={{ background:s.color }} />{number(n+1)}　{t(s.title)}
        </button>)}
      </section>)}
    </div>
  </dialog>;
}

// In the WebGL fallback keep the last picture visible until the next one decodes.
function Still({ id, title }: { id: string; title: string }) {
  const [previous, setPrevious] = useState(id);
  const folder = RTL ? "/tour/" : "/tour/en/";
  return <>
    {previous !== id && <img className="still-base" src={folder+previous+".webp"} alt="" />}
    <img className="tour-still" key={id} src={folder+id+".webp"} alt={title}
      onLoad={e => e.currentTarget.classList.add("decoded")} onAnimationEnd={() => setPrevious(id)} />
  </>;
}

type Props = { ready: boolean; illustrated?: boolean; onExit?: MouseEventHandler<HTMLAnchorElement> };
export function Presentation({ illustrated, ready, onExit }: Props) {
  const [index, setIndex] = useState(() => indexOf(new URLSearchParams(location.search).get("at")));
  const [menu, setMenu] = useState(false);
  const [automatic, setAutomatic] = useState(false);
  const [selected, setSelected] = useState(0);
  const [ended, setEnded] = useState(false);
  const [revision, setRevision] = useState(0);
  const [subject, setSubject] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [frozen, setFrozen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const step = steps[index], last = index === steps.length - 1;
  const clips = clipsFor(step);
  const sequence = shots[step.id];
  const shot = sequence[subject];
  const activeTopic = step.topics.findIndex(item => item.number === shot.topic);
  const clip = clips[selected];
  const [arrived, setArrived] = useState(false);
  const showing = illustrated || (ready && arrived);
  const pause = () => { setAutomatic(false); setPlaying(false); setFrozen(true); };
  function focus(n: number, run = false, demo = n === 0 ? 0 : -1) {
    setFrozen(false);
    setPlaying(run);
    if (!run) setAutomatic(false);
    setSubject(n);
    setSelected(demo);
    setArrived(false);
    setEnded(false);
  }

  function go(n: number, auto = false, view = 0) {
    if (n < 0 || n >= steps.length) return;
    setMenu(false);
    setAutomatic(auto);
    focus(view,true);
    setIndex(n);
    setRevision(r => r+1);
  }

  useLayoutEffect(() => {
    demonstration.step = step.id;
    demonstration.subject = subject;
    demonstration.shot = shot;
    demonstration.clip = clip?.id ?? "";
    demonstration.arrive = illustrated ? undefined : () => setArrived(true);
    const url = new URL(location.href);
    url.searchParams.set("at", step.id);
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
    return () => { demonstration.paused = false; };
  },[frozen]);

  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __tour: { go: (id: string, view = 0) => go(indexOf(id),false,view), hold: () => setPlaying(false), shots } });
    function key(e: KeyboardEvent) {
      if (menu || e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLVideoElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === (RTL ? "ArrowLeft" : "ArrowRight") || e.key === "PageDown") go(index+1);
      else if (e.key === (RTL ? "ArrowRight" : "ArrowLeft") || e.key === "PageUp") go(index-1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(steps.length-1);
      else if (e.key === "Escape") stop();
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown",key);
    return () => window.removeEventListener("keydown",key);
  }, [menu,index]);

  // Play the subjects once in manual mode. Only autoplay crosses a step boundary.
  const elapsed = useRef(0);
  useLayoutEffect(() => { elapsed.current = 0; }, [revision,subject,selected]);
  useEffect(() => {
    if (!showing || !playing) return;
    const topic = step.topics[activeTopic];
    const visits = sequence.filter(s => s.topic === shot.topic).length;
    const read = t(topic.detail).split(/\s+/).length / 2.4 + 2;
    const duration = Math.max(shot.seconds ?? 7, automatic ? read / visits : 0);
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      elapsed.current += .25;
      if (elapsed.current < duration || (clip && !ended && elapsed.current < clip.rec.duration + 8)) return;
      if (subject+1 < sequence.length) focus(subject+1,true);
      else if (automatic && !last) go(index+1,true);
      else { setPlaying(false); setAutomatic(false); }
    },250);
    return () => clearInterval(timer);
  }, [playing, automatic, showing, index, step, clip?.id, ended, last, revision, activeTopic, sequence, shot, subject]);

  useEffect(() => {
    if (!panel.current) return;
    if (subject === 0 || clip) panel.current.scrollTop = 0;
    else panel.current.querySelectorAll("article")[activeTopic]?.scrollIntoView({ block:"nearest" });
  }, [subject, activeTopic, index, clip?.id, revision]);

  function resume(auto: boolean) {
    setPlaying(true); setFrozen(false); setAutomatic(auto);
    const video = panel.current?.querySelector("video");
    if (video?.paused && !video.ended) void video.play().catch(() => setEnded(true));
  }
  function stop() {
    pause();
    panel.current?.querySelector("video")?.pause();
  }
  const finished = !playing && !frozen && subject+1 === sequence.length;
  const control = playing ? say("مکث","Pause") : finished ? say("پخش دوباره","Replay") : say("ادامه","Resume");

  return <>
    <div className="vista" data-step={step.id} data-subject={subject} data-moving={!showing}>
      {illustrated && <Still id={frameId(step.id,subject)} title={t(shot)} />}
      {!illustrated && <><canvas className="annotation" hidden aria-hidden /><div className="device-pin" hidden /></>}
      <div className="signature" dir="ltr"><img src="/logo.svg" alt="" width="34" height="17" /> SANAW</div>
      {illustrated && new URLSearchParams(location.search).get("lite") === "1" &&
        <button className="full-scene" onClick={chooseFull}>{say("نمای سه‌بعدی","Open 3D")}</button>}
      <div className="subjects">
        <button aria-label={control} title={control} onClick={() => playing ? stop() : finished ? go(index) : resume(false)}>{playing ? "Ⅱ" : finished ? "↻" : "▶"}</button>
        <select aria-label={say("نمای سه‌بعدی","Camera subject")} value={subject}
          onChange={e => { focus(+e.target.value); setRevision(r => r+1); }}>
          {sequence.map((item,i) => <option key={i} value={i}>{number(i+1)}　{t(item)}</option>)}
        </select>
        <span dir="ltr">{number(subject+1)} / {number(sequence.length)}</span>
        {!finished && <button aria-label={say("تکرار نماها","Replay views")} onClick={() => go(index)}>↻</button>}
      </div>
    </div>
    <aside className="guide" style={{"--accent":step.color} as CSSProperties}>
      <header className="guide-tools">
        <button onClick={() => { stop(); setMenu(true); }}><span aria-hidden>☰</span> {say("فهرست تور","Contents")}</button>
        <span>{number(index+1)} / {number(steps.length)}</span>
        <a href={tourLink(false)} onClick={onExit}>{say("خروج از تور","Exit Tour")} ×</a>
      </header>
      <progress value={index+1} max={steps.length} aria-label={say("پیشرفت تور","Tour progress")} />
      <div className="guide-body" key={revision} ref={panel}>
        <div className="section-name"><i />{t(sections[step.section])}</div>
        <h1 aria-live="polite">{t(step.title)}</h1>
        {clips.length > 0 && <section className="demo">
          <div className="demo-title"><strong>{say("نمایش ساناو","SANAW demo")}</strong>
            {clips.length > 1 || !clip ? <select aria-label={say("انتخاب نمایش","Choose demo")} value={clip ? selected : ""} onChange={e => {
              const demo = +e.target.value;
              const view = sequence.findIndex(item => item.demo === clips[demo].id);
              focus(Math.max(0,view),true,demo); setRevision(r => r+1);
            }}>{!clip && <option disabled value="">{say("انتخاب ویدئو","Choose clip")}</option>}{clips.map((item,i) => <option key={item.id} value={i}>{t(item.title)}</option>)}</select> : t(clip.title)}
          </div>
          {clip && (showing ? <Player key={clip.id} clip={clip} done={() => setEnded(true)} pause={pause}
            onResume={() => { if (frozen) { setFrozen(false); setPlaying(true); } }} /> :
            <img src={clip.path+".webp"} alt={t(clip.title)} />)}
        </section>}
        {step.id === "hardware" && <Architecture />}
        {step.topics.map((item,i) => <article key={item.number} className={activeTopic === i ? "speaking" : undefined}>
          <h2><button className="topic-link" onClick={() => { focus(sequence.findIndex(s=>s.topic===item.number)); setRevision(r=>r+1); }}>{t(item.title)} ↗</button> {item.integration && <small>{say("با تجهیزات تکمیلی","Integration")}</small>}</h2>
          <p>{local(t(item.detail))}</p>
        </article>)}
        <Details step={step} pause={stop} />
      </div>
      <footer>
        <div className="playback">
          <button aria-pressed={automatic} onClick={() => automatic ? stop() : resume(true)}>{automatic ? say("Ⅱ مکث","Ⅱ Pause") : say("▶ پخش خودکار","▶ Autoplay")}</button>
          <button onClick={() => go(0)}>↻ {say("از ابتدا","Restart")}</button>
        </div>
        <div className="directions">
          <button disabled={!index} onClick={() => go(index-1)}>{say("→ قبلی","← Back")}</button>
          {last ? <a href={tourLink(false)} onClick={onExit}>{say("پایان تور","Finish Tour")}</a> :
            <button onClick={() => go(index+1)}>{say("بعدی ←","Next →")}</button>}
        </div>
      </footer>
    </aside>
    {menu && <Contents index={index} go={go} dismiss={() => setMenu(false)} />}
  </>;
}
