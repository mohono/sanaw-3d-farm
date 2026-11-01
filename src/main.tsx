import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { REAL } from "./real/flag";
import "./styles.css";

async function start() {
  // the realistic version's models are read before the scene mounts: its builders stay synchronous
  if (REAL) await (await import("./real/assets")).preloadReal();
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
start();
