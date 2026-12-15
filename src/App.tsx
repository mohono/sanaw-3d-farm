import { Stage } from "./Stage";
import { PondReadings } from "./farm/PondScreen";
import { Caption } from "./story/Caption";
import { Dock } from "./story/Dock";
import { Loader } from "./tour/Loader";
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
      <PondReadings />
      {TOUR && <Dock />}
      {TOUR && <Caption />}
      {TOUR && <TourRail />}
      {TOUR && <Loader />}
    </>
  );
}
