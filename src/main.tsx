import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./fonts.css";
import "./styles.css";
import { canHost, setupInstall } from "./lib/install";
import { mapsSource } from "./lib/api";

setupInstall();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Wake the plan maker while the person reads the first screen: on Vercel it sleeps after a quiet spell,
// and the first plan would otherwise wait for it to start. One small request, answered from the server's memory.
if (canHost()) setTimeout(() => void mapsSource(), 800);
