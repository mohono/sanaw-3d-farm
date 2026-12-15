import { lazy, Suspense, useEffect, useState, type MouseEvent } from "react";
import { Stage } from "./Stage";
import { RTL } from "./story/lang";
import { PondReadings } from "./farm/PondScreen";
import { TOUR, tourLink } from "./tour/flag";

const Presentation = lazy(() => import("./tour/Presentation").then(m => ({ default: m.Presentation })));

export function App() {
  const [loading, setLoading] = useState(true);
  const [touring, setTouring] = useState(TOUR);
  useEffect(() => {
    const sync = () => setTouring(new URLSearchParams(location.search).get("tour") === "1");
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  // Keep the WebGL context, loaded models and simulation alive when the guide opens.
  function navigate(e: MouseEvent<HTMLAnchorElement>) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || new URLSearchParams(location.search).get("lite") === "1") return;
    e.preventDefault();
    history.pushState(null, "", e.currentTarget.href);
    setTouring(!touring);
  }

  return <main className={touring ? "presentation" : undefined}>
    <div className="stage">
      <Stage touring={touring} onReady={loading ? () => requestAnimationFrame(() => setLoading(false)) : undefined} />
      {loading && <div className="farm-loading" role="status">{RTL ? "در حال بارگذاری مزرعه…" : "Loading the farm…"}</div>}
    </div>
    {touring ? <Suspense fallback={null}><Presentation ready={!loading} onExit={navigate} /></Suspense> : <>
      <header className="topbar" dir="ltr">
        <img src={import.meta.env.BASE_URL + "logo.svg"} alt="" width={36} height={18} />
        <span className="brand">SANAW</span>
        <span className="product">Virtual Farm</span>
        <a className="start-tour" href={tourLink(true)} onClick={navigate}>{RTL ? "شروع تور" : "Start Tour"} <span aria-hidden>▶</span></a>
      </header>
      <PondReadings />
    </>}
  </main>;
}
