import { useEffect, useRef, useState } from "react";
import { chapters } from "../tour/chapters";
import { tour } from "../tour/state";
import { dock, dockShows, media, momentNear } from "./clock";
import { local, RTL } from "./lang";
import { MOMENTS, type MomentId } from "./moments";

/**
 * The platform's screen, docked on the right during a moment: the real recording in a monitor, a
 * bar for its progress, and what is happening in the field. It holds the next moment's video
 * before it is needed, so the recording is ready when the camera arrives.
 */
export function Dock() {
  const box = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const [id, setId] = useState<MomentId | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    media.video = video.current;
    let frame = 0;
    const tick = () => {
      const m = momentNear(tour.time);
      setId(m?.id ?? null);
      const show = dockShows(tour.time, m);
      setOpen(show);
      dock.open = show;
      if (box.current) dock.cover = Math.max(0, (innerWidth - box.current.getBoundingClientRect().left) / innerWidth);
      if (bar.current && m) bar.current.style.transform = `scaleX(${Math.min(Math.max((tour.time - m.t0) / (m.t1 - m.t0), 0), 1)})`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      media.video = null;
      dock.open = false;
    };
  }, []);

  const m = id ? MOMENTS[id] : null;
  const chapter = id ? chapters.findIndex((c) => c.keys.some((k) => k.moment === id)) : -1;
  return (
    <aside ref={box} className={`story-dock${open ? " on" : ""}${m?.kind === "automate" ? " wide" : ""}`} aria-hidden={!open} dir={RTL ? "rtl" : "ltr"}>
      <div className="monitor">
        <div className="monitor-screen">
          <video ref={video} data-moment={id ?? ""} src={m?.video} poster={m?.poster} muted playsInline preload="auto" />
        </div>
        <div className="monitor-neck" />
        <div className="monitor-foot" />
      </div>
      {m && (
        <div className="story-text">
          <div className="story-progress">
            <span ref={bar} />
          </div>
          <div className="story-eyebrow">
            {local(String(chapter + 1).padStart(2, "0"))} · {m.place} · {RTL ? "در سکو" : "In the platform"}
          </div>
          <h2>{m.title}</h2>
          <p>{m.desc}</p>
          <ul>
            {m.fields.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
      {/* the farm's SANAW architecture, live (story/Tree.tsx puts itself here) */}
      <div className="story-arch-slot" />
    </aside>
  );
}
