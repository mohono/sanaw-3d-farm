import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { REAL } from "./real/flag";
import { TOUR } from "./tour/flag";
import { wantsLite } from "./tour/lite";
import { LANG, RTL } from "./story/lang";
import "./styles.css";

async function start() {
  document.documentElement.lang = LANG;
  document.documentElement.dir = RTL ? "rtl" : "ltr";
  const root = createRoot(document.getElementById("root")!);
  // Don't pull in WebGL, the terrain or model assets for the illustrated route.
  if (TOUR && wantsLite()) {
    const { Presentation } = await import("./tour/Presentation");
    root.render(<main className="presentation"><Presentation ready illustrated /></main>);
    return;
  }
  const { App } = await import("./App");
  if (REAL) await (await import("./real/assets")).preloadReal();
  root.render(<StrictMode><App /></StrictMode>);
}
start();
