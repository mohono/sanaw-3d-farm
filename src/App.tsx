import { Stage } from "./Stage";
import { Dock } from "./story/Dock";
import { TOUR } from "./tour/flag";
import { TourRail } from "./tour/TourRail";

export function App() {
  return (
    <>
      <div className="stage">
        <Stage />
      </div>
      <header className="topbar">
        <img src="/logo.svg" alt="" width={36} height={18} />
        <span className="brand">SANAW</span>
        <span className="product">Virtual Farm</span>
      </header>
      {TOUR && <Dock />}
      {TOUR && <TourRail />}
    </>
  );
}
