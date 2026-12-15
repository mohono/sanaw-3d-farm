import { useState } from "react";
import { Stage } from "./Stage";
import { RTL } from "./story/lang";
import { PondReadings } from "./farm/PondScreen";
import { Caption } from "./story/Caption";
import { Dock } from "./story/Dock";
import { Loader } from "./tour/Loader";
import { TOUR } from "./tour/flag";
import { TourRail } from "./tour/TourRail";

export function App() {
  const [loading, setLoading] = useState(!TOUR);
  return (
    <>
      <div className="stage">
        {/* Wait for the terrain draw, then let the browser finish the frame. */}
        <Stage onReady={loading ? () => requestAnimationFrame(() => setLoading(false)) : undefined} />
        {loading && (
          <div className="farm-loading" role="status" dir={RTL ? "rtl" : "ltr"}>
            {RTL ? "در حال بارگذاری مزرعه…" : "Loading the farm…"}
          </div>
        )}
      </div>
      <header className="topbar">
        <img src="/logo.svg" alt="" width={36} height={18} />
        <span className="brand">SANAW</span>
        <span className="product">Virtual Farm</span>
      </header>
      <PondReadings />
      {TOUR && <Dock />}
      {TOUR && <Caption />}
      {TOUR && <TourRail />}
      {TOUR && <Loader />}
    </>
  );
}
