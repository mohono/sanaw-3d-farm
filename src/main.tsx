import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { REAL } from "./real/flag";
import { TOUR } from "./tour/flag";
import { wantsLite } from "./tour/lite";
import "./styles.css";

async function start() {
  // phones, tablets and integrated graphics get the filmed tour, before any model is downloaded
  if (TOUR && wantsLite()) {
    const { LiteTour } = await import("./tour/LiteTour");
    createRoot(document.getElementById("root")!).render(<LiteTour />);
    return;
  }
  // the realistic version's models are read before the scene mounts: its builders stay synchronous
  if (REAL) await (await import("./real/assets")).preloadReal();
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
start();
