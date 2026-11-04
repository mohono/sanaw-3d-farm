import { useEffect, useState, useSyncExternalStore } from "react";
import { RTL } from "../story/lang";
import { loading } from "./loading";

/** The screen over the farm while it loads and warms up; it fades away when the tour can start. */
export function Loader() {
  useSyncExternalStore((l) => loading.subscribe(l), () => `${loading.phase}|${loading.progress.toFixed(3)}`);
  const ready = loading.phase === "ready";
  // gone from the page once its fade has finished
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const id = setTimeout(() => setGone(true), 1200);
    return () => clearTimeout(id);
  }, [ready]);
  if (gone) return null;
  const pct = Math.round(loading.progress * 100);
  const label = loading.phase === "loading" ? (RTL ? "در حال بارگذاری مزرعه…" : "Loading the farm…") : RTL ? "آماده‌سازی تور…" : "Preparing the tour…";
  return (
    <div className={`tour-loader${ready ? " done" : ""}`} dir={RTL ? "rtl" : "ltr"}>
      <img src="/logo.svg" alt="" width={72} height={36} />
      <div className="tour-loader-name">SANAW · Virtual Farm</div>
      <div className="tour-loader-bar">
        <span style={{ transform: `scaleX(${loading.progress})` }} />
      </div>
      <div className="tour-loader-label">
        {label} {RTL ? pct.toLocaleString("fa-IR") : pct}%
      </div>
    </div>
  );
}
