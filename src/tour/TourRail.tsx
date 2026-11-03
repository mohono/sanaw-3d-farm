import { useEffect, useState, useSyncExternalStore } from "react";
import { momentNear } from "../story/clock";
import { MOMENTS, type MomentId } from "../story/moments";
import { chapters, chapterStart } from "./chapters";
import { tour } from "./state";

const snapshot = () => `${tour.chapter}|${tour.playing}|${tour.fading}`;

/** Each chapter's platform moments, in order. */
const momentsOf = chapters.map((c) => [...new Set(c.keys.flatMap((k) => (k.moment ? [k.moment] : [])))]);

/** The tour's controls: one button per chapter with its platform moment under it, play and pause, and the fade used when it jumps. */
export function TourRail() {
  useSyncExternalStore((l) => tour.subscribe(l), snapshot);
  const now = tour.chapter;
  // which of the chapter's moments is showing (the office has several)
  const [current, setCurrent] = useState<MomentId | null>(null);
  useEffect(() => {
    const id = setInterval(() => setCurrent(momentNear(tour.time)?.id ?? null), 250);
    return () => clearInterval(id);
  }, []);
  return (
    <>
      <div className={`tour-fade${tour.fading ? " on" : ""}`} />
      <nav className="tour-rail" dir="ltr">
        <button className="tour-play" aria-label={tour.playing ? "Pause" : "Play"} onClick={() => tour.setPlaying(!tour.playing)}>
          {tour.playing ? "❚❚" : "▶"}
        </button>
        {chapters.map((c, i) => {
          const ms = momentsOf[i];
          const shown = i === now && current && ms.includes(current) ? current : ms[0];
          return (
            <button key={c.id} className={i === now ? "on" : ""} onClick={() => tour.jump(chapterStart[i])}>
              {c.title}
              {shown && <small>{MOMENTS[shown].title}</small>}
            </button>
          );
        })}
      </nav>
    </>
  );
}
