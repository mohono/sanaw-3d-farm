import { useEffect, useState } from "react";
import { captionSpans } from "../tour/chapters";
import { tour } from "../tour/state";
import { captionText, type CaptionId } from "./captions";
import { RTL } from "./lang";

/** The old way, in words: a card over the farm while a caption's keys play (fading in and out). */
export function Caption() {
  const [id, setId] = useState<CaptionId | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const t = tour.time;
      const span = tour.ready ? captionSpans.find((c) => t >= c.t0 - 0.3 && t < c.t1 + 0.3) : undefined;
      if (span) setId(span.id);
      setShown(!!span);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  if (!id) return null;
  const c = captionText(id);
  return (
    <div className={`tour-caption${shown ? " on" : ""}`} dir={RTL ? "rtl" : "ltr"}>
      <div className="tour-caption-eyebrow">{c.eyebrow}</div>
      <div className="tour-caption-title">{c.title}</div>
      <p>{c.text}</p>
    </div>
  );
}
