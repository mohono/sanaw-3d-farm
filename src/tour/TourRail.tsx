import { useSyncExternalStore } from "react";
import { chapters, chapterStart } from "./chapters";
import { tour } from "./state";

const snapshot = () => `${tour.chapter}|${tour.playing}|${tour.fading}`;

/** The tour's controls: one button per chapter, play and pause, and the fade used when it jumps. */
export function TourRail() {
  useSyncExternalStore((l) => tour.subscribe(l), snapshot);
  const now = tour.chapter;
  return (
    <>
      <div className={`tour-fade${tour.fading ? " on" : ""}`} />
      <nav className="tour-rail" dir="ltr">
        <button className="tour-play" aria-label={tour.playing ? "Pause" : "Play"} onClick={() => tour.setPlaying(!tour.playing)}>
          {tour.playing ? "❚❚" : "▶"}
        </button>
        {chapters.map((c, i) => (
          <button key={c.id} className={i === now ? "on" : ""} onClick={() => tour.jump(chapterStart[i])}>
            {c.title}
          </button>
        ))}
      </nav>
    </>
  );
}
